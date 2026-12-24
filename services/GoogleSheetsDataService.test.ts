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
