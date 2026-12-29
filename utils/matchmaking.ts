import { Player, Match } from '../types';
import { PLAYERS_FOR_TWO_COURTS } from './courts';

type Pairing = { teamA: string[]; teamB: string[] };
type ScheduledMatch = Pairing & { restingPlayerName?: string };

/**
 * Generates a single next match based on history.
 * busyIds: players on the other court, who cannot be picked now.
 */
export const generateNextMatch = (
  allPlayers: Player[],
  matchHistory: Match[],
  busyIds: string[] = []
): ScheduledMatch | null => {
  if (allPlayers.filter(p => !busyIds.includes(p.id)).length < 4) return null;
  return selectNextMatch(allPlayers, matchHistory.map(toPairing), busyIds);
};

/**
 * Generates a full schedule for a session.
 * A fresh session with 4-8 players uses a preset rotation; anything else is picked match by match.
 * With 2 courts, every two matches in a row share nobody, so they can be played side by side.
 * (The preset for 8 players is already built that way.)
 */
export const generateSessionSchedule = (
  allPlayers: Player[],
  existingMatches: Match[],
  count: number,
  courts = 1
): ScheduledMatch[] => {

  const activePlayers = allPlayers;
  const totalActive = activePlayers.length;

  if (totalActive < 4) return [];

  const schedule: ScheduledMatch[] = [];
  
  // Use indices relative to the activePlayers array
  // 1-factorization based presets for optimal partner rotation
  const PRESETS: Record<number, number[][][]> = {
    // 4명: 3게임, 모든 파트너 조합 1회씩
    4: [
      [[0,1], [2,3]], // 1&2 vs 3&4
      [[0,2], [1,3]], // 1&3 vs 2&4
      [[0,3], [1,2]]  // 1&4 vs 2&3
    ],
    // 5명: 5게임, 각 1명씩 휴식
    5: [
      [[0,1], [2,3]], // 1&2 vs 3&4, BYE: 5
      [[0,2], [1,4]], // 1&3 vs 2&5, BYE: 4
      [[0,4], [1,3]], // 1&5 vs 2&4, BYE: 3
      [[0,3], [4,2]], // 1&4 vs 5&3, BYE: 2
      [[1,2], [3,4]]  // 2&3 vs 4&5, BYE: 1
    ],
    // 6명: 9게임, 각 2명씩 휴식
    6: [
      [[0,1], [2,3]], // 1&2 vs 3&4, BYE: 5,6
      [[0,2], [1,4]], // 1&3 vs 2&5, BYE: 4,6
      [[0,3], [4,5]], // 1&4 vs 5&6, BYE: 2,3
      [[1,2], [3,4]], // 2&3 vs 4&5, BYE: 1,6
      [[0,5], [1,3]], // 1&6 vs 2&4, BYE: 3,5
      [[2,4], [3,5]], // 3&5 vs 4&6, BYE: 1,2
      [[0,4], [2,5]], // 1&5 vs 3&6, BYE: 2,4
      [[1,5], [2,3]], // 2&6 vs 3&4, BYE: 1,5
      [[0,1], [4,5]]  // 1&2 vs 5&6, BYE: 3,4
    ],
    // 7명: 7게임, 각 4게임씩, 파트너 중복 없음, 연속 휴식 없음 (첫 행을 한 칸씩 순환)
    7: [
      [[0,1], [3,5]], // 1&2 vs 4&6, BYE: 3,5,7
      [[1,2], [4,6]], // 2&3 vs 5&7, BYE: 1,4,6
      [[2,3], [5,0]], // 3&4 vs 6&1, BYE: 2,5,7
      [[3,4], [6,1]], // 4&5 vs 7&2, BYE: 1,3,6
      [[4,5], [0,2]], // 5&6 vs 1&3, BYE: 2,4,7
      [[5,6], [1,3]], // 6&7 vs 2&4, BYE: 1,3,5
      [[6,0], [2,4]]  // 7&1 vs 3&5, BYE: 2,4,6
    ],
    // 8명: 7라운드 x 2코트 = 14게임, 1-factorization 기반
    8: [
      // Round 1
      [[0,7], [1,6]], // R1 Court1: (1,8) vs (2,7)
      [[2,5], [3,4]], // R1 Court2: (3,6) vs (4,5)
      // Round 2
      [[0,6], [7,5]], // R2 Court1: (1,7) vs (8,6)
      [[1,4], [2,3]], // R2 Court2: (2,5) vs (3,4)
      // Round 3
      [[0,5], [6,4]], // R3 Court1: (1,6) vs (7,5)
      [[7,3], [1,2]], // R3 Court2: (8,4) vs (2,3)
      // Round 4
      [[0,4], [5,3]], // R4 Court1: (1,5) vs (6,4)
      [[6,2], [7,1]], // R4 Court2: (7,3) vs (8,2)
      // Round 5
      [[0,3], [4,2]], // R5 Court1: (1,4) vs (5,3)
      [[5,1], [6,7]], // R5 Court2: (6,2) vs (7,8)
      // Round 6
      [[0,2], [3,1]], // R6 Court1: (1,3) vs (4,2)
      [[4,7], [5,6]], // R6 Court2: (5,8) vs (6,7)
      // Round 7
      [[0,1], [2,7]], // R7 Court1: (1,2) vs (3,8)
      [[3,6], [4,5]]  // R7 Court2: (4,7) vs (5,6)
    ]
  };

  // Presets assume everyone starts level, so they only apply to a fresh session
  const preset = existingMatches.length === 0 ? PRESETS[totalActive] : undefined;
  const history = existingMatches.map(toPairing);

  for (let i = 0; i < count; i++) {
    if (preset) {
      const [teamA, teamB] = preset[i % preset.length].map(team => team.map(idx => activePlayers[idx].id));
      schedule.push({ teamA, teamB, restingPlayerName: getRestingNames(activePlayers, [...teamA, ...teamB]) });
    } else {
      const besides = courts === 2 && i % 2 === 1 && totalActive >= PLAYERS_FOR_TWO_COURTS ? schedule[i - 1] : null;
      const next = selectNextMatch(activePlayers, history, besides ? [...besides.teamA, ...besides.teamB] : []);
      schedule.push(next);
      history.push(next);
    }
  }

  return schedule;
};

const toPairing = (m: Match): Pairing => ({
  teamA: [m.teamA.player1Id, m.teamA.player2Id],
  teamB: [m.teamB.player1Id, m.teamB.player2Id]
});

const getRestingNames = (players: Player[], playingIds: string[]): string | undefined =>
  players.filter(p => !playingIds.includes(p.id)).map(p => p.name).join(', ') || undefined;

// Picks the 4 players with the fewest games (ties: least met so far with 9+ players, then longest rest, then list order) and pairs them up
const selectNextMatch = (players: Player[], history: Pairing[], busyIds: string[] = []): ScheduledMatch => {
  const games = new Map<string, number>();
  const lastPlayed = new Map<string, number>();

  // A late joiner starts at the lowest count of those who have already played, so they rotate
  // like everyone else instead of playing non-stop to catch up. While that lowest count is still
  // 1, a player without games is just waiting for their first turn and stays at 0.
  const startingCount = () => {
    const lowest = games.size ? Math.min(...games.values()) : 0;
    return lowest > 1 ? lowest : 0;
  };

  history.forEach((match, index) => {
    const start = startingCount();
    [...match.teamA, ...match.teamB]
      .filter(id => players.some(p => p.id === id))
      .forEach(id => {
        games.set(id, (games.get(id) ?? start) + 1);
        lastPlayed.set(id, index);
      });
  });

  const start = startingCount();
  const gamesOf = (id: string) => games.get(id) ?? start;
  const lastPlayedOf = (id: string) => lastPlayed.get(id) ?? -1;

  // Chosen one by one: resting time alone would keep the same foursomes together with 12 or 16 players.
  // Up to 8 players mix anyway, and there it would only cause long unbroken streaks.
  const mixGroups = players.length > 8;
  const playingIds: string[] = [];
  const metCount = (id: string) =>
    history.reduce((sum, m) => {
      const ids = [...m.teamA, ...m.teamB];
      return ids.includes(id) ? sum + playingIds.filter(other => ids.includes(other)).length : sum;
    }, 0);

  while (playingIds.length < 4) {
    const [next] = players
      .filter(p => !playingIds.includes(p.id) && !busyIds.includes(p.id))
      .map(p => ({ id: p.id, met: mixGroups ? metCount(p.id) : 0 }))
      .sort((a, b) => gamesOf(a.id) - gamesOf(b.id) || a.met - b.met || lastPlayedOf(a.id) - lastPlayedOf(b.id));
    playingIds.push(next.id);
  }

  return { ...optimizePairings(playingIds, history), restingPlayerName: getRestingNames(players, playingIds) };
};

// Of the 3 possible pairings, picks the fewest repeated partners, then the fewest repeated opponents
const optimizePairings = ([a, b, c, d]: string[], history: Pairing[]): Pairing => {
  const partnerCount = (x: string, y: string) =>
    history.filter(m => [m.teamA, m.teamB].some(team => team.includes(x) && team.includes(y))).length;
  const opponentCount = (x: string, y: string) =>
    history.filter(m =>
      (m.teamA.includes(x) && m.teamB.includes(y)) || (m.teamA.includes(y) && m.teamB.includes(x))
    ).length;

  const scored = [
    { teamA: [a, b], teamB: [c, d] },
    { teamA: [a, c], teamB: [b, d] },
    { teamA: [a, d], teamB: [b, c] }
  ].map(({ teamA, teamB }) => ({
    teamA,
    teamB,
    partners: partnerCount(teamA[0], teamA[1]) + partnerCount(teamB[0], teamB[1]),
    opponents: teamA.flatMap(x => teamB.map(y => opponentCount(x, y))).reduce((sum, n) => sum + n, 0)
  }));

  scored.sort((x, y) => x.partners - y.partners || x.opponents - y.opponents);
  return { teamA: scored[0].teamA, teamB: scored[0].teamB };
};
