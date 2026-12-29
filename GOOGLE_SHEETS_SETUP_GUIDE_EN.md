# 🎾 Tennis Mate - Google Sheets Setup Guide

> **Perfect guide for beginners**: No coding knowledge required!
> **Estimated time**: 5-10 minutes

---

## 📌 Table of Contents

1. [Why connect to Google Sheets?](#1-why-connect-to-google-sheets)
2. [How it works (Simple Explanation)](#2-how-it-works-simple-explanation)
3. [Step-by-Step Setup Guide](#3-step-by-step-setup-guide)
4. [Testing Connection & Getting Started](#4-testing-connection--getting-started)
5. [Troubleshooting (FAQ)](#5-troubleshooting-faq)

---

## 1. Why connect to Google Sheets?

### 💾 The Importance of Data Persistence

By default, Tennis Mate saves data in your web browser. However:

- ❌ Clearing browser cache will **erase all your match history**.
- ❌ You cannot view your records on **other devices**.
- ❌ If data is accidentally deleted, **recovery is impossible**.

### ✅ Advantages of Google Sheets Connection

| Advantage | Description |
|-----|------|
| 🔒 **Permanent Storage** | Automatically saved to Google's secure servers. |
| 📊 **Data Utilization** | Edit and analyze statistics just like an Excel file. |
| 🌍 **Access Anywhere** | Check from your smartphone, tablet, or PC. |
| 💾 **Free & Unlimited** | Utilize 15GB of Google Drive storage for free. |
| 📥 **Easy Export** | Download as Excel/CSV at any time. |
| 🔐 **Full Ownership** | Saved only to your Google account (No external servers). |

---

## 2. How it works (Simple Explanation)

### 🏤 The "Digital Post Office" System

For security reasons, the Tennis Mate app cannot directly access your Google Drive.
To solve this, we use **Google Apps Script** as a "Middleman" (Bridge).

```
┌─────────────────┐         ┌──────────────────┐         ┌─────────────────┐
│  Tennis Mate    │ ──1──>  │ Google Apps      │ ──2──>  │ Google Sheets   │
│  (App)          │         │ Script           │         │ (My Sheet)      │
│                 │         │ (Digital Post)   │         │                 │
│ Writes a letter │         │ Fills it for you │         │ Record is saved │
└─────────────────┘ <──4──  └──────────────────┘ <──3──  └─────────────────┘
```

### 🔑 Key Concepts

- **Tennis Mate App**: The "Sender" of match records.
- **Apps Script**: The "Post Office" that fills the sheet on your behalf.
- **Web App URL**: The "Private PO Box Address" for this post office.
- **Google Sheets**: The "Ledger" where actual match records are stored.

💡 **In short**: When Tennis Mate sends data to the Post Office (Apps Script), it writes it into your sheet for you!

---

## 3. Step-by-Step Setup Guide

### Preparation ✅

- [ ] Google Account (Gmail)
- [ ] PC or Laptop (Mobile is not recommended for setup)
- [ ] About 5-10 minutes

---

### 🗂️ **Step 1: Prepare Google Sheets**

#### 1-1. Create a New Sheet

1. Go to [Google Sheets](https://sheets.google.com).
2. Click **+ Blank spreadsheet** in the top left.
3. Rename the sheet to something like "Tennis Mate Records".

#### 1-2. Open Apps Script Editor

1. Click **Extensions** in the top menu.
2. Click **Apps Script** from the dropdown.

![Apps Script Menu Location](./files/google%20sheets%20mode%20setting%201.png)

✅ **Success Confirmation**: The Apps Script editor will open in a new tab.

---

### 💻 **Step 2: Copy & Paste Code**

#### 2-1. Delete Existing Code

In the Apps Script editor, you will see a sample code like this:

```javascript
function myFunction() {

}
```

**Select all and delete it.** (Ctrl+A → Delete)

#### 2-2. Paste Tennis Mate Code

**Copy the entire block below** and paste it:

```javascript
// Tennis Mate - Google Sheets Backend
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
}
```

#### 2-3. Save Code

1. Click the 💾 **Save** icon or press **Ctrl+S**.
2. When prompted for a project name, enter "Tennis Mate Backend".
3. Click **OK**.

![Save Code Confirmation](./files/google%20sheets%20mode%20setting%202.png)

> 💡 **You don't need to understand the code!**
> This code simply acts as a bridge. Just copy and paste it exactly.

---

### 🚀 **Step 3: Deploy as Web App** (Most Important!)

This is the **most critical** step. Please follow closely!

#### 3-1. Open Deploy Menu

1. Click the **Deploy** button in the top right.
2. Select **New deployment**.

![Deploy Menu](./files/google%20sheets%20mode%20setting%203%20배포.png)

#### 3-2. Select Type

1. Click the **⚙️ Gear icon** ("Select type") in the top left.
2. Select **Web app**.

![Select Web App](./files/google%20sheets%20mode%20setting%204%20배포.png)

#### 3-3. Critical Settings

Enter the following in the setup screen:

| Field | Value | Description |
|-----|--------|------|
| **Description** | "Tennis Mate v1" | (Optional) |
| **Execute as** | **Me (your@email.com)** | Keep default |
| **Who has access** | ⚠️ **Anyone** | **CRITICAL! Must change to Anyone** |

![Deployment Settings](./files/google%20sheets%20mode%20setting%205%20배포.png)

> ⚠️ **Warning!**
> You **MUST** set "Who has access" to **"Anyone"**.
> If set to "Only me", the Tennis Mate app won't be able to save your data.

#### 3-4. Authorize Access

1. Click **Deploy**.
2. Click **Authorize access** when the prompt appears.
3. Select your Google Account.
4. If you see "Google hasn't verified this app":
   - Click **Advanced**.
   - Click **Go to Tennis Mate Backend (unsafe)**.
   - Click **Allow**.

![Authorization Process](./files/google%20sheets%20mode%20setting%205%20배포.png)

#### 3-5. Copy Web App URL

Once authorized:

1. A "New deployment" message will appear.
2. You will see a **Web App URL** like this:
   `https://script.google.com/macros/s/AKfycbz.../exec`
3. Click the **📋 Copy** button.

![Copy Web App URL](./files/google%20sheets%20mode%20setting%206%20배포.png)

> 💡 **URL Examples**
> - ✅ **Correct**: `https://script.google.com/macros/s/AKfycb.../exec`
> - ❌ **Incorrect**: `https://docs.google.com/spreadsheets/d/...` (That's the sheet address, not the API!)

---

## 4. Testing Connection & Getting Started

### 🔗 **Step 4: Register URL in Tennis Mate**

1. Return to the Tennis Mate app.
2. Tap **내 구글 시트에 저장** (Save to my Google Sheet) on the first screen.
3. Paste your URL into the **웹 앱 주소(URL)** field.
4. Tap **연결하기** (Connect).

### ✅ **Step 5: Start Using!**

- **If successful**: the screen for starting a meetup appears. If not, the reason is shown under the field.
- **First time use**: the player list is empty. Start a meetup, then add your players.
- Tap **모임 마치기** (Finish meetup) at the end to save the matches to your sheet.

---

## 5. Troubleshooting (FAQ)

### 🔧 Common Issues

#### ❌ Q1. "Invalid response format" error
**Cause**: You edited code but didn't perform a **New deployment**.
**Fix**: Go to **Deploy → New deployment** and use the *new* URL.

#### ❌ Q2. "Connection Failed" / "403 Forbidden"
**Cause**: "Who has access" is set to "Only me".
**Fix**: Update deployment settings to **"Anyone"**.

#### ❌ Q3. Only the latest 100 matches appear in the app
**Cause**: The code in this guide before December 2026 returned at most 100 matches. Your sheet still has all of them.
**Fix**: Replace the code with the one in [step 2-2](#2-2-paste-tennis-mate-code), then go to **Deploy → Manage deployments → Edit**, choose **New version** and deploy. The URL stays the same.

#### ❓ Q4. How do I correct a saved match?
In the app, open the past records (지난 기록), tap a date and pick the match under **경기 고치기**. You can change the score, names, date and place. If you do not see it, your sheet still runs the old code: replace it as described in Q3. To delete a match, delete its row in the `Matches` tab.

> ⚠️ Anyone who has the web app URL can read and change your matches. Do not post it publicly. To undo an unwanted change, use **File → Version history** in Google Sheets.

---

**Made with ❤️ & 🎾 by Tennis Mate Team**
