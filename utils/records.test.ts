import { describe, expect, it } from 'vitest';
import { Match, Player } from '../types';
import { dayLabel, groupByDay, monthKey, rankPlayers, winRate } from './records';
import { buildResultText, buildStatusText } from './shareText';

const player = (id: string): Player => ({ id, name: id.toUpperCase(), active: true, stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 } });
const players = ['a', 'b', 'c', 'd', 'e'].map(player);
const at = (month: number, day: number, hour = 10) => new Date(2026, month - 1, day, hour).getTime();
const match = (id: string, timestamp: number, teams: string, scoreA: number, scoreB: number, more: Partial<Match> = {}): Match => ({
    id, timestamp, scoreA, scoreB, isFinished: true, courtNumber: 1,
    teamA: { player1Id: teams[0], player2Id: teams[1] }, teamB: { player1Id: teams[2], player2Id: teams[3] }, ...more,
});

describe('records', () => {
    it('ranks only players who played, from the given matches', () => {
        const ranked = rankPlayers(players, [match('1', at(9, 2), 'abcd', 6, 2)]);
        expect(ranked.map(p => p.id).sort()).toEqual(['a', 'b', 'c', 'd']);
        expect(ranked[0].stats).toMatchObject({ wins: 1, gamesWon: 6 });
    });

    it('win-rate ranking needs 3 matches and ignores draws', () => {
        const ms = [match('1', 1, 'abcd', 6, 2), match('2', 2, 'abcd', 6, 2), match('3', 3, 'abce', 5, 5)];
        const ranked = rankPlayers(players, ms, 'WIN_RATE');
        expect(ranked.map(p => [p.id, winRate(p)])).toEqual([['a', 100], ['b', 100], ['c', 0]]);
        expect(winRate(player('x'))).toBeNull();
    });

    it('joins sessions of the same day, newest day first, and shortens addresses', () => {
        const days = groupByDay([
            match('2', at(9, 2, 12), 'abcd', 6, 2, { location: '표준원' }),
            match('1', at(9, 2, 11), 'abcd', 6, 2, { location: '표준원' }),
            match('3', at(10, 1), 'abcd', 6, 2, { location: '명수약국, 미금로, 분당구' }),
            match('0', at(8, 1), 'abcd', 6, 2, { location: 'Unknown Location' }),
        ]);
        expect(days.map(d => [d.key, d.locations, d.matches.map(m => m.id)])).toEqual([
            ['2026-10-01', ['명수약국'], ['3']], ['2026-09-02', ['표준원'], ['1', '2']], ['2026-08-01', [], ['0']],
        ]);
        expect(dayLabel(at(9, 2))).toBe('2026년 9월 2일 (수)');
        expect(monthKey(at(9, 30, 23))).toBe('2026-09');
    });
});

describe('share text', () => {
    const matches = [match('1', at(9, 2), 'abcd', 6, 2), match('2', at(9, 2), 'acbz', 4, 4)];
    const input = { when: '2026년 9월 2일', place: '표준원', ranked: rankPlayers(players, matches), players, matches };

    it('writes ranking and matches line by line', () => {
        expect(buildResultText({ ...input, content: 'ALL' })).toBe([
            '🎾 테니스 경기 결과', '2026년 9월 2일 · 표준원', '',
            '🏆 순위', '1. A 1승 1무 0패 (득실 +4)', '2. B 1승 1무 0패 (득실 +4)', '3. C 0승 1무 1패 (득실 -4)', '4. D 0승 1패 (득실 -4)', '',
            '📋 경기 결과 (2경기)', '1. A·B 6:2 C·D', '2. A·C 4:4 B·알 수 없음',
        ].join('\n'));
    });

    it('can send only one part', () => {
        expect(buildResultText({ ...input, content: 'RANKING' })).not.toContain('경기 결과 (');
        expect(buildResultText({ ...input, content: 'MATCHES' })).not.toContain('순위');
    });

    it('describes the match in progress and the next ones', () => {
        const live = [match('1', 1, 'abcd', 3, 2, { isFinished: false }), match('2', 2, 'aebc', 0, 0, { isFinished: false, courtNumber: 0 })];
        expect(buildStatusText(players, live)).toBe('🎾 테니스 경기 현황\n\n▶ 진행 중\nA·B 3:2 C·D\n\n다음 경기\n1. A·E : B·C');
        expect(buildStatusText(players, [])).toContain('진행 중인 경기가 없습니다');
    });

    it('lists both courts, without repeating them under the next matches', () => {
        const live = [
            match('1', 1, 'abcd', 3, 2, { isFinished: false, courtNumber: 1 }),
            match('2', 2, 'zzzz', 1, 0, { isFinished: false, courtNumber: 2 }),
            match('3', 3, 'acbd', 0, 0, { isFinished: false, courtNumber: 0 }),
        ];
        const text = buildStatusText(players, live);
        expect(text).toContain('1번 코트: A·B 3:2 C·D\n2번 코트: ');
        expect(text.split('다음 경기')[1]).toBe('\n1. A·C : B·D');
    });
});
