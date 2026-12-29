/**
 * The script a user pastes into their own Google Sheet. Both GOOGLE_SHEETS_SETUP_GUIDE files hold the same text
 * (a test compares them). Deployed copies do not update themselves, so the app must keep working with older ones.
 */
export const APPS_SCRIPT_CODE = `// Tennis Mate - Google Sheets Backend
// Copy this entire code to your Google Apps Script editor

const HEADER = ['timestamp', 'date', 'duration', 'winner1', 'winner2', 'loser1', 'loser2', 'score', 'winner_score', 'loser_score', 'location'];

function getOrCreateMatchesSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName('Matches');
  if (!sheet) {
    sheet = spreadsheet.insertSheet('Matches');
    sheet.appendRow(HEADER);
  }
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Returns all matches, newest first. The last item of each row tells the app where it is in the sheet.
function doGet() {
  try {
    const rows = getOrCreateMatchesSheet().getDataRange().getValues().slice(1);
    return reply(rows.map((cells, i) => cells.slice(0, HEADER.length).concat({ row: i + 2 })).reverse());
  } catch (error) {
    return reply({ status: 'error', message: String(error) });
  }
}

// Adds a match, or changes one that is already in the sheet
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const sheet = getOrCreateMatchesSheet();
    const params = JSON.parse(e.postData.contents);
    if (params.action === 'update') {
      updateMatch(sheet, params);
    } else {
      sheet.appendRow([new Date()].concat(HEADER.slice(1).map(name => params[name])));
    }
    SpreadsheetApp.flush();
    return reply({ status: 'success' });
  } catch (error) {
    return reply({ status: 'error', message: error.message || String(error) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

// Changes nothing when the row was edited, moved or deleted after the app read it
function updateMatch(sheet, params) {
  const found = params.row >= 2 && params.row <= sheet.getLastRow();
  const now = found && sheet.getRange(params.row, 1, 1, params.before.length).getValues()[0];
  if (JSON.stringify(now) !== JSON.stringify(params.before)) throw new Error('ROW_CHANGED');
  params.changes.forEach(change => sheet.getRange(params.row, change.column).setValue(change.value));
}`;
