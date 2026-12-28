import { describe, expect, it } from 'vitest';
import { Match, Player } from '../types';
import { generateNextMatch, generateSessionSchedule } from './matchmaking';

type Pairing = { teamA: string[]; teamB: string[] };

const makePlayers = (n: number): Player[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    active: true,
    stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 },
  }));

const toMatches = (pairings: Pairing[], isFinished = true): Match[] =>
  pairings.map((p, i) => ({
    id: `m${i}`,
    timestamp: i,
    teamA: { player1Id: p.teamA[0], player2Id: p.teamA[1] },
    teamB: { player1Id: p.teamB[0], player2Id: p.teamB[1] },
    scoreA: 0,
    scoreB: 0,
    isFinished,
    courtNumber: 1,
  }));

const idsOf = (p: Pairing) => [...p.teamA, ...p.teamB];
const gamesPerPlayer = (players: Player[], pairings: Pairing[]) =>
  players.map(pl => pairings.filter(p => idsOf(p).includes(pl.id)).length);
const spread = (games: number[]) => Math.max(...games) - Math.min(...games);

const maxPartnerRepeat = (pairings: Pairing[]) => {
  const counts: Record<string, number> = {};
  pairings.flatMap(p => [p.teamA, p.teamB]).forEach(team => {
    const key = [...team].sort().join('-');
    counts[key] = (counts[key] ?? 0) + 1;
  });
  return Math.max(...Object.values(counts));
};

// Plays `count` more matches one at a time, the way createNextMatch does.
const playOn = (players: Player[], history: Pairing[], count: number): Pairing[] => {
  const all = [...history];
  for (let i = 0; i < count; i++) all.push(generateNextMatch(players, toMatches(all))!);
  return all.slice(history.length);
};

const longestStreak = (id: string, pairings: Pairing[]) => {
  let longest = 0;
  let current = 0;
  pairings.forEach(p => {
    current = idsOf(p).includes(id) ? current + 1 : 0;
    longest = Math.max(longest, current);
  });
  return longest;
};

const APP_COUNTS: Record<number, number> = { 4: 3, 5: 5, 6: 9, 7: 7, 8: 14 };
const SIZES = Array.from({ length: 13 }, (_, i) => i + 4);

describe('generateSessionSchedule', () => {
  it.each(SIZES)('%i players: valid matches, games within 1', n => {
    const players = makePlayers(n);
    const count = APP_COUNTS[n] ?? n;
    const schedule = generateSessionSchedule(players, [], count);

    expect(schedule).toHaveLength(count);
    schedule.forEach(m => {
      expect(new Set(idsOf(m)).size).toBe(4);
      idsOf(m).forEach(id => expect(players.map(p => p.id)).toContain(id));
    });
    expect(spread(gamesPerPlayer(players, schedule))).toBeLessThanOrEqual(1);
  });

  it('7 players: 4 games each, no repeated partner, nobody rests twice in a row', () => {
    const players = makePlayers(7);
    const schedule = generateSessionSchedule(players, [], 7);
    expect(gamesPerPlayer(players, schedule)).toEqual(Array(7).fill(4));
    expect(maxPartnerRepeat(schedule)).toBe(1);

    const twoCycles = generateSessionSchedule(players, [], 14);
    for (let i = 1; i < twoCycles.length; i++) {
      const playing = [...idsOf(twoCycles[i - 1]), ...idsOf(twoCycles[i])];
      expect(new Set(playing).size).toBe(7);
    }
  });

  it.each(SIZES.filter(n => n >= 9))('%i players: no pair partners more than twice', n => {
    expect(maxPartnerRepeat(generateSessionSchedule(makePlayers(n), [], n))).toBeLessThanOrEqual(2);
  });

  it('cycles the preset when count exceeds its length', () => {
    const schedule = generateSessionSchedule(makePlayers(5), [], 10);
    expect(schedule.slice(5)).toEqual(schedule.slice(0, 5));
  });

  it.each(SIZES)('%i players: stays balanced after any number of existing matches', n => {
    const players = makePlayers(n);
    const count = APP_COUNTS[n] ?? n;
    const full = generateSessionSchedule(players, [], count);
    for (let done = 1; done <= count; done++) {
      const played = full.slice(0, done);
      // Alternate finished/unfinished: both must count
      const existing = toMatches(played).map((m, i) => ({ ...m, isFinished: i % 2 === 0 }));
      const more = generateSessionSchedule(players, existing, n);
      expect(more).toHaveLength(n);
      expect(spread(gamesPerPlayer(players, [...played, ...more]))).toBeLessThanOrEqual(1);
    }
  });

  it.each([9, 10, 11, 12, 13, 14, 15, 16])('%i players: everyone meets more than one fixed foursome', n => {
    const players = makePlayers(n);
    const schedule = generateSessionSchedule(players, [], n);
    players.forEach(p => {
      const met = new Set(schedule.map(idsOf).filter(ids => ids.includes(p.id)).flat());
      expect(met.size - 1).toBeGreaterThanOrEqual(7);
      expect(longestStreak(p.id, schedule)).toBeLessThanOrEqual(2);
    });
  });

  it('is deterministic', () => {
    const players = makePlayers(11);
    const existing = toMatches(generateSessionSchedule(players, [], 3));
    expect(generateSessionSchedule(players, existing, 11)).toEqual(generateSessionSchedule(players, existing, 11));
  });

  it('names every resting player', () => {
    expect(generateSessionSchedule(makePlayers(6), [], 1)[0].restingPlayerName).toBe('P5, P6');
    expect(generateSessionSchedule(makePlayers(9), [], 1)[0].restingPlayerName).toBe('P5, P6, P7, P8, P9');
    expect(generateSessionSchedule(makePlayers(4), [], 1)[0].restingPlayerName).toBeUndefined();
  });

  it('returns [] with fewer than 4 players', () => {
    expect(generateSessionSchedule(makePlayers(3), [], 5)).toEqual([]);
  });
});

describe('two courts', () => {
  it.each(SIZES.filter(n => n >= 8))('%i players: pairs of matches share nobody, games within 1, partners vary', n => {
    const players = makePlayers(n);
    const count = APP_COUNTS[n] ?? n;
    const schedule = generateSessionSchedule(players, [], count, 2);
    for (let i = 0; i + 1 < count; i += 2) {
      expect(new Set([...idsOf(schedule[i]), ...idsOf(schedule[i + 1])]).size).toBe(8);
    }
    expect(spread(gamesPerPlayer(players, schedule))).toBeLessThanOrEqual(1);
    expect(maxPartnerRepeat(schedule)).toBeLessThanOrEqual(2);
  });

  it.each([8, 9, 10, 12])('%i players: still fair when planned again in the middle', n => {
    const players = makePlayers(n);
    const played = generateSessionSchedule(players, [], 3);
    const more = generateSessionSchedule(players, toMatches(played), n, 2);
    expect(new Set([...idsOf(more[0]), ...idsOf(more[1])]).size).toBe(8);
    expect(spread(gamesPerPlayer(players, [...played, ...more]))).toBeLessThanOrEqual(1);
  });

  it('fewer than 8 players: the same schedule as on one court', () => {
    const players = makePlayers(7);
    expect(generateSessionSchedule(players, [], 7, 2)).toEqual(generateSessionSchedule(players, [], 7));
  });

  it('does not pick someone who is on the other court', () => {
    const next = generateNextMatch(makePlayers(9), [], ['p1', 'p2', 'p3', 'p4'])!;
    expect(idsOf(next).some(id => ['p1', 'p2', 'p3', 'p4'].includes(id))).toBe(false);
    expect(generateNextMatch(makePlayers(7), [], ['p1', 'p2', 'p3', 'p4'])).toBeNull();
  });
});

describe('generateNextMatch', () => {
  it('10 players: called repeatedly, stays within 1 game at every step', () => {
    const players = makePlayers(10);
    const played = playOn(players, [], 30);
    for (let i = 1; i <= played.length; i++) {
      expect(spread(gamesPerPlayer(players, played.slice(0, i)))).toBeLessThanOrEqual(1);
    }
  });

  it('returns null with fewer than 4 players', () => {
    expect(generateNextMatch(makePlayers(3), [])).toBeNull();
  });
});

describe('late joiners', () => {
  it.each([
    [6, 1],
    [7, 1],
    [7, 2],
    [10, 1],
    [10, 2],
  ])('%i players + %i newcomer(s): play soon, then rotate normally', (n, joining) => {
    const history = generateSessionSchedule(makePlayers(n), [], n * 2);
    const players = makePlayers(n + joining);
    const newcomers = players.slice(n).map(p => p.id);
    const after = playOn(players, history, (n + joining) * 2);

    newcomers.forEach(id => {
      expect(after.slice(0, 2).some(m => idsOf(m).includes(id))).toBe(true);
      expect(longestStreak(id, after)).toBeLessThanOrEqual(2);
    });
    expect(spread(gamesPerPlayer(players, after))).toBeLessThanOrEqual(2);
  });
});
