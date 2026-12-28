import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Match, Player } from '../types';
import { GoogleSheetsDataService } from './GoogleSheetsDataService';

const players = ['가', '나', '다', '라'].map(name => ({ id: name, name })) as unknown as Player[];
const matches = [4, 3, 2].map((scoreB, i): Match => ({
    id: `m${i}`, timestamp: 1000, endTime: 61000, courtNumber: 1, scoreA: 6, scoreB, isFinished: true,
    teamA: { player1Id: '가', player2Id: '나' }, teamB: { player1Id: '다', player2Id: '라' }
}));

beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => 'https://sheet.test/exec', setItem: () => {} });
});

const save = async (answers: (() => Promise<Response>)[]) => {
    const fetchMock = vi.fn();
    answers.forEach(a => fetchMock.mockImplementationOnce(a));
    vi.stubGlobal('fetch', fetchMock);
    const results = await new GoogleSheetsDataService().saveBatchWithNames(matches.slice(0, answers.length), players, '코트');
    return { fetchMock, statuses: results.map(r => r.status) };
};
const reply = (body: string, status = 200) => async () => new Response(body, { status });

describe('saving to Google Sheets', () => {
    it('accepts both success formats from the setup guides, without a CORS preflight', async () => {
        const { fetchMock, statuses } = await save([reply('{"result":"success"}'), reply('{"status":"success"}'), reply('OK')]);
        expect(statuses).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
        const init = fetchMock.mock.calls[0][1];
        expect(init.mode).toBeUndefined();
        expect(init.headers['Content-Type']).toMatch(/^text\/plain/);
        expect(JSON.parse(init.body)).toMatchObject({ winner1: '가', loser2: '라', score: '6-4', location: '코트' });
    });

    it('reports which matches failed', async () => {
        expect((await save([
            reply('{"status":"error","message":"busy"}'), reply('{"status":"success"}'), async () => { throw new TypeError('offline'); }
        ])).statuses).toEqual(['rejected', 'fulfilled', 'rejected']);
        expect((await save([reply('<!DOCTYPE html><p>Error'), reply('', 500)])).statuses).toEqual(['rejected', 'rejected']);
    });
});

describe('reading from Google Sheets', () => {
    const rows = [
        ['2026-12-25T09:00:00.000Z', '2026-12-20 10:00', 30, '가', '나 ', '다', '라', '6-4', 6, 4, '코트'],
        ['2026-12-01T09:00:00.000Z', '', 30, '가', '다', '나', '라', '2026-06-04', 5, 5, 3],
        ['', '', '', '', '', '', '', '', '', '', '']
    ];

    it('dates a match by the day it was played and skips blank rows', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(rows))));
        const state = await new GoogleSheetsDataService().loadSession();
        expect(state!.matches.map(m => m.timestamp)).toEqual([new Date('2026-12-20T10:00').getTime(), Date.parse(rows[1][0] as string)]);
        expect(state!.matches[1]).toMatchObject({ scoreA: 5, scoreB: 5, location: '3' });
        expect(state!.players.map(p => p.name)).toEqual(['가', '나', '다', '라']);
    });

    it('downloads the sheet once, and again after saving', async () => {
        const fetchMock = vi.fn(async () => new Response('[]'));
        vi.stubGlobal('fetch', fetchMock);
        const service = new GoogleSheetsDataService();
        await Promise.all([service.getRecentLocations(), service.getAllPlayers()]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await service.saveBatchWithNames(matches.slice(0, 1), players);
        await service.loadSession();
        expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('does not remember a failed download', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(new Response('[]')));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const service = new GoogleSheetsDataService();
        await expect(service.loadSession()).rejects.toThrow('offline');
        expect((await service.loadSession())!.matches).toEqual([]);
    });
});
