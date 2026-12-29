import { describe, expect, it } from 'vitest';
import { Match, Player } from '../types';
import { assignCourts, getMatchesOnCourt, playerIdsOf } from './courts';
import { generateSessionSchedule } from './matchmaking';

const match = (id: string, players: string, courtNumber = 0, extra: Partial<Match> = {}): Match => ({
    id, timestamp: 1, scoreA: 0, scoreB: 0, isFinished: false, courtNumber,
    teamA: { player1Id: players[0], player2Id: players[1] }, teamB: { player1Id: players[2], player2Id: players[3] }, ...extra
});
const onCourt = (ms: Match[]) => getMatchesOnCourt(ms).map(m => `${m.courtNumber}:${m.id}`).join(' ');
const finish = (ms: Match[], id: string) => ms.map(m => m.id === id ? { ...m, isFinished: true, endTime: 2 } : m);

describe('assignCourts', () => {
    it('one court: the first waiting match plays, also for records made before two courts existed', () => {
        expect(onCourt(assignCourts([match('a', 'ABCD'), match('b', 'EFGH')], 1))).toBe('1:a');
        expect(onCourt(assignCourts([match('a', 'ABCD', 1), match('b', 'EFGH', 1)], 1))).toBe('1:a');
    });

    it('two courts: starts two matches that share nobody', () => {
        expect(onCourt(assignCourts([match('a', 'ABCD'), match('b', 'EFGH'), match('c', 'ACEG')], 2))).toBe('1:a 2:b');
        expect(onCourt(assignCourts([match('a', 'ABCD'), match('b', 'AFGH'), match('c', 'EFGH')], 2))).toBe('1:a 2:c');
    });

    it('a match in play stays on its court when the other court ends', () => {
        const start = assignCourts([match('a', 'ABCD'), match('b', 'EFGH'), match('c', 'ABEF'), match('d', 'ABCD')], 2);
        const next = assignCourts(finish(start, 'a'), 2);
        expect(onCourt(next)).toBe('1:d 2:b'); // c needs two people who are still playing
        expect(onCourt(assignCourts(finish(next, 'd'), 2))).toBe('2:b');
        expect(onCourt(assignCourts(finish(finish(next, 'd'), 'b'), 2))).toBe('1:c');
    });

    it('never looks further ahead than the next two matches', () => {
        const ms = [match('b', 'EFGH', 2), match('c', 'ABEF'), match('d', 'CDGH'), match('e', 'ABCD')];
        expect(onCourt(assignCourts(ms, 2))).toBe('2:b');
    });

    it('back to one court: the second match waits and keeps its score', () => {
        const ms = assignCourts([match('a', 'ABCD', 1), match('b', 'EFGH', 2, { scoreA: 3 })], 1);
        expect(onCourt(ms)).toBe('1:a');
        expect(ms[1]).toMatchObject({ courtNumber: 0, scoreA: 3 });
    });

    it('finished matches keep their court, and nothing to change returns the same list', () => {
        const ms = [match('a', 'ABCD', 2, { isFinished: true }), match('b', 'EFGH', 1)];
        expect(assignCourts(ms, 1)).toBe(ms);
    });
});

describe('a whole meeting on two courts', () => {
    const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({
        id: `p${i}`, name: `P${i}`, active: true,
        stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
    }));

    it.each([8, 9, 10, 11, 12, 16])('%i players: nobody is on both courts and every match gets played', n => {
        const count = n === 8 ? 14 : n;
        let ms = generateSessionSchedule(players(n), [], count, 2).map((s, i): Match => ({
            id: `m${i}`, timestamp: i, scoreA: 0, scoreB: 0, isFinished: false, courtNumber: 0,
            teamA: { player1Id: s.teamA[0], player2Id: s.teamA[1] }, teamB: { player1Id: s.teamB[0], player2Id: s.teamB[1] }
        }));
        for (let step = 0; step < count; step++) {
            ms = assignCourts(ms, 2);
            const playing = getMatchesOnCourt(ms);
            expect(playing.length).toBeGreaterThan(0);
            expect(new Set(playing.flatMap(playerIdsOf)).size).toBe(playing.length * 4);
            // The courts do not end at the same time or in turns
            ms = finish(ms, playing[[0, 1, 1, 0, 0][step % 5] % playing.length].id);
        }
        expect(ms.every(m => m.isFinished)).toBe(true);
    });
});
