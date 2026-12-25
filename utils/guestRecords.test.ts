import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Match, Player } from '../types';
import { archiveMeeting, GUEST_PAST_KEY, mergeRecords, parseBackup, readPast, stampMatches } from './guestRecords';

const player = (id: string, name = id): Player => ({
    id, name, active: true, stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
});
const match = (id: string, over: Partial<Match> = {}): Match => ({
    id, timestamp: 1000, endTime: 2000, courtNumber: 1, scoreA: 6, scoreB: 4, isFinished: true,
    teamA: { player1Id: 'a', player2Id: 'b' }, teamB: { player1Id: 'c', player2Id: 'd' }, ...over
});
let store: Record<string, string>;

beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
        getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; }
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('guest records', () => {
    it('dates finished matches by the meeting, and by the match when the meeting has no date', () => {
        const all = [match('1'), match('2', { isFinished: false })];
        expect(stampMatches(all, '올림픽공원', '2026-12-20T10:00')).toMatchObject([{ id: '1', timestamp: new Date('2026-12-20T10:00').getTime(), endTime: 2000, location: '올림픽공원' }]);
        expect(stampMatches(all)[0].timestamp).toBe(1000);
    });

    it('keeps earlier meetings when another one is archived, without doubling a match', () => {
        archiveMeeting({ players: [player('a')], matches: [match('1')], feed: [], date: '2026-12-01T10:00' });
        archiveMeeting({ players: [player('a', '새 이름'), player('b')], matches: [match('1'), match('2')], feed: [], date: '2026-12-08T10:00' });
        expect(readPast().matches.map(m => m.id)).toEqual(['1', '2']);
        expect(readPast().players.map(p => p.name)).toEqual(['새 이름', 'b']);
    });

    it('archives nothing when no match was finished', () => {
        archiveMeeting({ players: [player('a')], matches: [match('1', { isFinished: false })], feed: [] });
        expect(store[GUEST_PAST_KEY]).toBeUndefined();
    });

    it('survives damaged storage', () => {
        store[GUEST_PAST_KEY] = '{oops';
        expect(readPast()).toEqual({ players: [], matches: [] });
    });

    it('accepts old and new backups and refuses anything else', () => {
        const old = { players: [player('a')], matches: [match('1')], feed: [] };
        expect(parseBackup(JSON.stringify(old))?.matches).toHaveLength(1);
        expect(parseBackup(JSON.stringify({ ...old, past: mergeRecords(old, old) }))?.past?.matches).toHaveLength(1);
        for (const bad of ['', '{"players":[]', '{"players":[1],"matches":[]}', '{"players":[],"matches":[{}]}', JSON.stringify({ ...old, past: {} })]) {
            expect(parseBackup(bad)).toBeNull();
        }
    });
});
