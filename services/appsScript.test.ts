import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Match, Player } from '../types';
import { APPS_SCRIPT_CODE } from './appsScript';
import { GoogleSheetsDataService, toSheetEdit } from './GoogleSheetsDataService';

/** Runs the real setup script against a sheet kept in memory. Row 1 is the header */
const connect = (sheet: any[][]) => {
    const page = {
        getDataRange: () => ({ getValues: () => sheet.map(r => [...r]) }),
        getLastRow: () => sheet.length,
        appendRow: (cells: any[]) => { sheet.push(cells); },
        getRange: (row: number, column: number, _rows = 1, width = 1) => ({
            getValues: () => [sheet[row - 1].slice(column - 1, column - 1 + width)],
            setValue: (value: any) => { sheet[row - 1][column - 1] = value; }
        })
    };
    const script: any = runInNewContext(`${APPS_SCRIPT_CODE}\n({ doGet, doPost })`, {
        SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => page }), flush: () => {} },
        LockService: { getScriptLock: () => ({ waitLock: () => {}, hasLock: () => true, releaseLock: () => {} }) },
        ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text: string) => ({ setMimeType: () => text }) }
    });
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: any) =>
        new Response(init.method === 'POST' ? script.doPost({ postData: { contents: init.body } }) : script.doGet())));
};

const header = ['timestamp', 'date', 'duration', 'winner1', 'winner2', 'loser1', 'loser2', 'score', 'winner_score', 'loser_score', 'location'];
const savedAt = new Date('2026-12-20T12:00:00Z');
let sheet: any[][];

beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => 'https://sheet.test/exec', setItem: () => {} });
    sheet = [
        header,
        [savedAt, '2026-12-20 10:00', 30, '가', '나', '다', '라', '6-4', 6, 4, '코트'],
        [savedAt, '2026-12-20 10:00', 30, '가', '다', '나', '라', '6-2', 6, 2, '코트']
    ];
    connect(sheet);
});

const load = async () => {
    const service = new GoogleSheetsDataService();
    const { matches } = (await service.loadSession())!;
    return { service, matches };
};

describe('setup script', () => {
    it.each(['KO', 'EN'])('is the same in the %s guide', lang => {
        const guide = readFileSync(new URL(`../GOOGLE_SHEETS_SETUP_GUIDE_${lang}.md`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
        expect(guide).toContain(`\`\`\`javascript\n${APPS_SCRIPT_CODE.replace(/\r\n/g, '\n')}\n\`\`\``);
    });

    it('saves a match as a new row', async () => {
        const { service } = await load();
        const players = ['가', '나', '다', '라'].map(name => ({ id: name, name })) as unknown as Player[];
        const match = { id: 'm', timestamp: 0, endTime: 600000, scoreA: 3, scoreB: 6, teamA: { player1Id: '가', player2Id: '나' }, teamB: { player1Id: '다', player2Id: '라' } } as Match;
        await service.saveMatchWithNames(match, players, '새 코트', '2026-12-21 09:00');
        expect(sheet).toHaveLength(4);
        expect(sheet[3].slice(1)).toEqual(['2026-12-21 09:00', 10, '다', '라', '가', '나', '6-3', 6, 3, '새 코트']);
    });
});

describe('changing a saved match', () => {
    it('writes only the changed cells of that row, even when rows were saved at the same moment', async () => {
        const { service, matches } = await load();
        expect(await service.hasOldScript()).toBe(false);
        const other = [...sheet[2]];
        const match = matches[1]; // newest first, so this is row 2
        await service.updateMatch(match, { ...toSheetEdit(match), day: '2026-12-19', location: '잠실 ' });
        expect(sheet[1]).toEqual([savedAt, '2026-12-19 10:00', 30, '가', '나', '다', '라', '6-4', 6, 4, '잠실']);
        expect(sheet[2]).toEqual(other);
        expect(sheet).toHaveLength(3);
        expect((await service.loadSession())!.matches[1].location).toBe('잠실');
    });

    it('puts the new winner first when the score turns around', async () => {
        const { service, matches } = await load();
        await service.updateMatch(matches[1], { ...toSheetEdit(matches[1]), names: ['가', '새사람', '다', '라'], scoreA: 4, scoreB: 6 });
        expect(sheet[1].slice(3, 10)).toEqual(['다', '라', '가', '새사람', '6-4', 6, 4]);
    });

    it('sends nothing when nothing changed', async () => {
        const { service, matches } = await load();
        await service.updateMatch(matches[0], toSheetEdit(matches[0]));
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['edited', () => { sheet[1][10] = '다른 곳'; }],
        ['moved', () => { sheet.splice(1, 1); }],
        ['deleted', () => { sheet.length = 1; }]
    ])('refuses when the row was %s in the meantime', async (_name, change) => {
        const { service, matches } = await load();
        change();
        const before = JSON.stringify(sheet);
        await expect(service.updateMatch(matches[1], { ...toSheetEdit(matches[1]), scoreA: 7 })).rejects.toThrow('ROW_CHANGED');
        expect(JSON.stringify(sheet)).toBe(before);
    });

    it('keeps the columns of a sheet from the first setup script', async () => {
        sheet = [header.slice(0, 8).concat('location'), [savedAt, '2026-12-20 10:00', 30, '가', '나', '다', '라', '6-4', '코트']];
        connect(sheet);
        const { service, matches } = await load();
        expect(matches[0]).toMatchObject({ scoreA: 6, scoreB: 4, location: '코트' });
        await service.updateMatch(matches[0], { ...toSheetEdit(matches[0]), scoreB: 5, location: '잠실' });
        expect(sheet[1].slice(7)).toEqual(['6-5', '잠실']);
    });

    it('never sends a change to an older script, which would add a row', async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify([sheet[1]])));
        vi.stubGlobal('fetch', fetchMock);
        const { service, matches } = await load();
        expect(await service.hasOldScript()).toBe(true);
        expect(matches[0].sheet).toBeUndefined();
        const edit = { names: ['가', '나', '다', '라'], scoreA: 1, scoreB: 0, day: '2026-12-20', location: '' };
        await expect(service.updateMatch(matches[0], edit)).rejects.toThrow('cannot be edited');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
