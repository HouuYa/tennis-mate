import { AppState, Player, Match, FeedMessage } from '../types';
import { DataService } from './DataService';
import { recalculatePlayerStats } from '../utils/statsUtils';

const STORAGE_KEY_WEB_APP_URL = 'tennis-mate-google-sheets-url';
const SHEET_MATCH_PREFIX = 'gs-match-';
const CACHE_MS = 60000;
/** The setup script used to answer with this many rows at most */
const OLD_SCRIPT_LIMIT = 100;

/** Players in the sheet have no id of their own: the name is the identity */
export const sheetPlayerId = (name: string) => `gs-${name.trim().toLowerCase().replace(/\s+/g, '-')}`;

const cellText = (value: unknown) => String(value ?? '').trim();
// Safari does not parse "2026-12-25 16:00"
const cellTime = (value: unknown) => new Date(cellText(value).replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, '$1T')).getTime();

/** True for a past match read from the sheet, as opposed to one played in the current session */
export const isSheetMatch = (match: Match) => match.id.startsWith(SHEET_MATCH_PREFIX);

/** What can be changed in a saved match. names: first team, then second team */
export interface SheetEdit { names: string[]; scoreA: number; scoreB: number; day: string; location: string }

// Rows are 11 cells wide. Sheets started with the first setup script have 9: no split scores, place in column I
const locationIndex = (cells: unknown[]) => cells.length > 9 ? 10 : 8;
const localDateTime = (timestamp: number) => new Date(timestamp).toLocaleString('sv').substring(0, 16);

export const toSheetEdit = (match: Match): SheetEdit => {
    const cells = match.sheet!.cells;
    return {
        names: cells.slice(3, 7).map(cellText),
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        day: localDateTime(match.timestamp).slice(0, 10),
        location: cellText(cells[locationIndex(cells)])
    };
};

/** The winning team goes first in a row */
const winnerFirst = (names: string[], scoreA: number, scoreB: number) =>
    scoreB > scoreA
        ? { names: [...names.slice(2), ...names.slice(0, 2)], winnerScore: scoreB, loserScore: scoreA }
        : { names, winnerScore: scoreA, loserScore: scoreB };

/** Only the cells that differ, so the sheet's own formatting of the others stays. Columns count from 1 */
export const sheetChanges = (match: Match, edit: SheetEdit): { column: number; value: string | number }[] => {
    const { cells } = match.sheet!;
    const { names, winnerScore, loserScore } = winnerFirst(edit.names.map(n => n.trim()), edit.scoreA, edit.scoreB);
    const changes: { column: number; value: string | number }[] = [];

    const [day, time] = localDateTime(match.timestamp).split(' ');
    if (edit.day !== day) changes.push({ column: 2, value: `${edit.day} ${time}` });
    names.forEach((name, i) => { if (name !== cellText(cells[3 + i])) changes.push({ column: 4 + i, value: name }); });
    if (winnerScore !== match.scoreA || loserScore !== match.scoreB) {
        changes.push({ column: 8, value: `${winnerScore}-${loserScore}` });
        if (cells.length > 9) changes.push({ column: 9, value: winnerScore }, { column: 10, value: loserScore });
    }
    const place = locationIndex(cells);
    if (edit.location.trim() !== cellText(cells[place])) changes.push({ column: place + 1, value: edit.location.trim() });
    return changes;
};

/**
 * GoogleSheetsDataService
 *
 * Uses Google Apps Script Web App as a backend.
 * User deploys a Google Apps Script with doGet/doPost endpoints.
 *
 * Data Flow:
 * - doGet: Fetch recent 100 matches from Google Sheets
 * - doPost: Save match results to Google Sheets
 *
 * All analytics/stats are calculated client-side.
 */
export class GoogleSheetsDataService implements DataService {
    type: 'GOOGLE_SHEETS' = 'GOOGLE_SHEETS';
    private webAppUrl: string | null = null;
    private cache: { at: number; rows: Promise<any[]> } | null = null;

    constructor() {
        // Try to restore saved URL from localStorage
        try {
            const saved = localStorage.getItem(STORAGE_KEY_WEB_APP_URL);
            if (saved) {
                this.webAppUrl = saved;
            }
        } catch (e) {
            console.warn('Failed to load saved Google Sheets URL:', e);
        }
    }

    /**
     * Set the Google Apps Script Web App URL
     */
    setWebAppUrl(url: string): void {
        this.webAppUrl = url;
        this.cache = null;
        try {
            localStorage.setItem(STORAGE_KEY_WEB_APP_URL, url);
        } catch (e) {
            console.warn('Failed to save Google Sheets URL:', e);
        }
    }

    /**
     * Get the currently configured Web App URL
     */
    getWebAppUrl(): string | null {
        return this.webAppUrl;
    }

    /**
     * Test a web app address without replacing the one in use
     */
    async testConnection(url: string): Promise<boolean> {
        try {
            const response = await fetch(url, {
                method: 'GET',
                redirect: 'follow'
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            // Try to parse JSON response
            const data = await response.json();

            // Expect an array (even if empty)
            if (!Array.isArray(data)) {
                throw new Error('Invalid response format');
            }

            return true;
        } catch (error) {
            console.error('Connection test failed:', error);
            throw error;
        }
    }

    /**
     * Load session from Google Sheets
     * Fetches the matches in the sheet and reconstructs app state
     */
    async loadSession(): Promise<AppState | null> {
        if (!this.webAppUrl) {
            return null;
        }

        try {
            const rows = await this.fetchRows();

            // Parse rows into matches and extract players
            const { players, matches } = this.parseRowsToAppState(rows);

            return {
                players,
                matches,
                feed: []
            };
        } catch (error) {
            console.error('Failed to load from Google Sheets:', error);
            throw error;
        }
    }

    /** True when the sheet may hold more matches than the old setup script returns */
    async isTruncated(): Promise<boolean> {
        return (await this.fetchRows()).length === OLD_SCRIPT_LIMIT;
    }

    /** True when the sheet runs a setup script that cannot change saved matches */
    async hasOldScript(): Promise<boolean> {
        return (await this.fetchRows()).some(row => !this.splitRow(row).row);
    }

    // The setup script adds {row: n} to the end of each row. Older scripts return only the cells
    private splitRow(row: any[]): { cells: any[]; row?: number } {
        const last = row[row.length - 1];
        return typeof last?.row === 'number' ? { cells: row.slice(0, -1), row: last.row } : { cells: row };
    }

    /** Read the sheet again next time, for example after it got a new script */
    forgetRows(): void {
        this.cache = null;
    }

    /**
     * Change one saved match. Throws ROW_CHANGED when the row is no longer what the app read.
     * An older script would add a new row instead, so only matches it marked as editable are accepted.
     */
    async updateMatch(match: Match, edit: SheetEdit): Promise<void> {
        if (!this.webAppUrl || !match.sheet) throw new Error('This match cannot be edited');
        const changes = sheetChanges(match, edit);
        if (!changes.length) return;
        try {
            await this.postRow({ action: 'update', row: match.sheet.row, before: match.sheet.cells, changes });
        } finally {
            this.cache = null;
        }
    }

    // Places, players and records all need the same rows, so one download serves them all
    private fetchRows(): Promise<any[]> {
        if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.rows;
        const rows = (async () => {
            const response = await fetch(this.webAppUrl!, { method: 'GET', redirect: 'follow' });
            if (!response.ok) throw new Error(`Failed to fetch data: HTTP ${response.status}`);
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error('Invalid data format from Google Sheets');
            return data;
        })();
        const entry = { at: Date.now(), rows };
        this.cache = entry;
        rows.catch(() => { if (this.cache === entry) this.cache = null; });
        return rows;
    }

    /**
     * Parse Google Sheets rows into AppState
     * Row format: [timestamp, date, duration, winner1, winner2, loser1, loser2, score, location]
     */
    private parseRowsToAppState(rows: any[]): { players: Player[], matches: Match[] } {
        const playerMap = new Map<string, Player>();
        const matches: Match[] = [];

        rows.forEach((sheetRow, index) => {
            try {
                const { cells: row, row: rowNumber } = this.splitRow(sheetRow);
                // Row structure from PRD:
                // A: timestamp, B: date, C: duration, D: winner1, E: winner2, F: loser1, G: loser2, H: score, I: winner_score, J: loser_score, K: location
                // Flexible parsing:
                const winner1 = cellText(row[3]);
                const winner2 = cellText(row[4]);
                const loser1 = cellText(row[5]);
                const loser2 = cellText(row[6]);
                const score = cellText(row[7]);
                if (![winner1, winner2, loser1, loser2].every(Boolean)) return; // blank or incomplete row

                // Handle versioning:
                // Old format: Row length ~9 (Index 8 is location)
                // New format: Row length ~11 (Index 8 is win_score, 9 is lose_score, 10 is location)
                let location = '';
                let winnerScoreVal = 0;
                let loserScoreVal = 0;

                if (row.length > 9) {
                    // New format
                    const winnerScoreStr = row[8];
                    const loserScoreStr = row[9];
                    location = cellText(row[10]);
                    winnerScoreVal = parseInt(winnerScoreStr) || 0;
                    loserScoreVal = parseInt(loserScoreStr) || 0;
                } else {
                    // Old format
                    location = cellText(row[8]); // location was at index 8
                }

                // Add players to map if not exists
                [winner1, winner2, loser1, loser2].forEach(name => {
                    const id = sheetPlayerId(name);
                    if (!playerMap.has(id)) {
                        playerMap.set(id, {
                            id,
                            name: name,
                            active: true,
                            stats: {
                                matchesPlayed: 0,
                                wins: 0,
                                losses: 0,
                                draws: 0,
                                gamesWon: 0,
                                gamesLost: 0,
                                restCount: 0
                            }
                        });
                    }
                });

                // Parse score (format: "6-4")
                // Note: scores in sheet are always stored as winner-loser (max-min)
                // If we have explicit split scores (new format), use them. Otherwise parse string.
                let scoreA = 0;
                let scoreB = 0;

                if (winnerScoreVal > 0 || loserScoreVal > 0) {
                    // Map back to A/B based on who is who?
                    // Actually, match.scoreA corresponds to teamA (winner1/winner2)
                    // and match.scoreB corresponds to teamB (loser1/loser2)
                    // Since we force teamA = winner in this parsing logic below (lines 182-189),
                    // scoreA should be winnerScore.
                    scoreA = winnerScoreVal;
                    scoreB = loserScoreVal;
                } else {
                    const [score1Str, score2Str] = (score || '0-0').split('-');
                    const score1 = parseInt(score1Str) || 0;
                    const score2 = parseInt(score2Str) || 0;
                    scoreA = Math.max(score1, score2);
                    scoreB = Math.min(score1, score2);
                }

                // Column A is when the row was saved, column B is when the match was played
                const savedAt = cellTime(row[0]);
                const playedAt = cellTime(row[1]);
                const timestamp = [playedAt, savedAt].find(t => !Number.isNaN(t)) ?? Date.now() - index * 60000;

                const teamA = { player1Id: sheetPlayerId(winner1), player2Id: sheetPlayerId(winner2) };
                const teamB = { player1Id: sheetPlayerId(loser1), player2Id: sheetPlayerId(loser2) };

                // Create match object
                const match: Match = {
                    id: `${SHEET_MATCH_PREFIX}${timestamp}-${index}`,
                    timestamp,
                    teamA,
                    teamB,
                    scoreA, // Winner Score
                    scoreB, // Loser Score
                    isFinished: true,
                    courtNumber: 1,
                    endTime: Number.isNaN(savedAt) ? timestamp : savedAt,
                    location: location || undefined,
                    ...(rowNumber && { sheet: { row: rowNumber, cells: row } })
                };

                matches.push(match);
            } catch (e) {
                console.warn(`Failed to parse row ${index}:`, e);
            }
        });

        const players = Array.from(playerMap.values());

        // Recalculate stats from matches
        const playersWithStats = recalculatePlayerStats(players, matches);

        return { players: playersWithStats, matches };
    }

    /**
     * Save state - not used in Google Sheets mode
     * Individual match saving is handled via saveMatch
     */
    async saveState(state: AppState): Promise<void> {
        // No-op: Google Sheets mode uses granular saveMatch instead
    }

    /**
     * Save a single match to Google Sheets
     *
     * NOTE: This method is not intended for direct use with GoogleSheetsDataService,
     * as it requires player names, not just IDs. Use saveMatchWithNames from AppContext instead.
     */
    async saveMatch(match: Match): Promise<void> {
        throw new Error('saveMatch is not supported for GoogleSheetsDataService. Use saveMatchWithNames instead, which is called from AppContext with player information.');
    }

    /**
     * Save match with player names (helper method)
     */
    /**
     * Save match with player names (helper method)
     */
    async saveMatchWithNames(match: Match, players: Player[], location?: string, sessionDate?: string): Promise<void> {
        const [result] = await this.saveBatchWithNames([match], players, location, sessionDate);
        if (result.status === 'rejected') throw result.reason;
    }

    /**
     * Save multiple matches to Google Sheets in one operation (optional batch logic)
     * Note: Current script might only handle one, but we send as an array if needed.
     * Or we loop here for now.
     * Returns one settled result per match, in order, so the caller knows which rows were written.
     */
    async saveBatchWithNames(matches: Match[], players: Player[], location?: string, sessionDate?: string): Promise<PromiseSettledResult<void>[]> {
        if (!this.webAppUrl) {
            throw new Error('Web App URL not configured');
        }

        const getPlayerName = (id: string) => {
            return players.find(p => p.id === id)?.name || id;
        };

        // Prepare all payloads
        const payloads = matches.map(match => {
            const teamA1 = getPlayerName(match.teamA.player1Id);
            const teamA2 = getPlayerName(match.teamA.player2Id);
            const teamB1 = getPlayerName(match.teamB.player1Id);
            const teamB2 = getPlayerName(match.teamB.player2Id);

            const isTeamAWinner = match.scoreA > match.scoreB;
            const isDraw = match.scoreA === match.scoreB;

            const winnerScore = isDraw ? match.scoreA : Math.max(match.scoreA, match.scoreB);
            const loserScore = isDraw ? match.scoreB : Math.min(match.scoreA, match.scoreB);

            return {
                date: sessionDate || new Date(match.timestamp).toLocaleString('sv').substring(0, 16).replace('T', ' '),
                duration: match.endTime ? Math.round((match.endTime - match.timestamp) / 60000) : 0,
                winner1: isDraw ? teamA1 : (isTeamAWinner ? teamA1 : teamB1),
                winner2: isDraw ? teamA2 : (isTeamAWinner ? teamA2 : teamB2),
                loser1: isDraw ? teamB1 : (isTeamAWinner ? teamB1 : teamA1),
                loser2: isDraw ? teamB2 : (isTeamAWinner ? teamB2 : teamA2),
                score: isDraw ? `${match.scoreA}-${match.scoreB}` : `${winnerScore}-${loserScore}`,
                winner_score: winnerScore,
                loser_score: loserScore,
                location: location || match.location || ''
            };
        });

        // Loop for now to ensure compatibility with standard "appendRow" scripts, 
        // unless the script is updated to handle batch.
        // But user said "all at once", so I'll send the whole array if there are many.
        // Actually, many scripts expect one object.
        // I'll send them one by one but in parallel to be "all at once" from UI perspective.

        const results = await Promise.allSettled(payloads.map(payload => this.postRow(payload)));
        this.cache = null;
        return results;
    }

    private async postRow(payload: object): Promise<void> {
        // text/plain keeps this a "simple" request: Apps Script cannot answer a CORS preflight.
        // Its response is readable, so a failed save is no longer mistaken for a success.
        const response = await fetch(this.webAppUrl!, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        // Apps Script reports script errors with HTTP 200, as {status: 'error'} or as an HTML page
        const text = await response.text();
        if (text.trimStart().startsWith('<')) throw new Error('Google Apps Script returned an error page');
        let body: any = null;
        try { body = JSON.parse(text); } catch { /* custom scripts may answer with plain text */ }
        if (body?.status === 'error' || body?.result === 'error') {
            throw new Error(body.message || body.error || 'Google Apps Script error');
        }
    }

    async getAllPlayers(): Promise<Player[]> {
        const session = await this.loadSession();
        return session ? session.players : [];
    }

    async getRecentLocations(): Promise<string[]> {
        const session = await this.loadSession();
        if (!session) return [];

        const locations = session.matches
            .map(m => m.location)
            .filter((loc): loc is string => !!loc && loc.trim().length > 0);

        // Return unique locations, most recent first
        // The setup script answers newest first.
        return Array.from(new Set(locations)).slice(0, 20); // Limit to top 20 suggestions
    }
}
