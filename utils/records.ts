import { Match, Player } from '../types';
import { recalculatePlayerStats } from './statsUtils';
import { sortPlayers } from './playerUtils';

export type RankBy = 'POINTS' | 'WIN_RATE';

/** 승률 순위에 들어가려면 필요한 최소 경기 수 */
export const MIN_MATCHES_FOR_RATE = 3;

/** 무승부를 뺀 승률(%). 승패가 없으면 null */
export const winRate = (p: Player): number | null => {
    const decided = p.stats.wins + p.stats.losses;
    return decided ? Math.round((p.stats.wins / decided) * 100) : null;
};

const pad = (n: number) => String(n).padStart(2, '0');
export const monthKey = (timestamp: number) => {
    const d = new Date(timestamp);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const dayKey = (timestamp: number) => `${monthKey(timestamp)}-${pad(new Date(timestamp).getDate())}`;

export const monthLabel = (key: string) => `${Number(key.slice(0, 4))}년 ${Number(key.slice(5))}월`;
export const dayLabel = (timestamp: number) => {
    const d = new Date(timestamp);
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`;
};

/** 경기에 나온 선수만, 주어진 경기로 다시 계산한 순위 */
export const rankPlayers = (players: Player[], matches: Match[], by: RankBy = 'POINTS'): Player[] => {
    const ranked = sortPlayers(recalculatePlayerStats(players, matches).filter(p => p.stats.matchesPlayed > 0));
    if (by === 'POINTS') return ranked;
    return ranked
        .filter(p => p.stats.matchesPlayed >= MIN_MATCHES_FOR_RATE)
        .sort((a, b) => (winRate(b) ?? -1) - (winRate(a) ?? -1)); // 같으면 승점순 유지
};

export interface DayRecord {
    key: string;
    timestamp: number;
    locations: string[];
    matches: Match[];
}

/** 같은 날 경기를 한데 묶는다 (모임이 여러 개로 나뉘어 있어도). 최근 날짜부터 */
export const groupByDay = (matches: Match[]): DayRecord[] => {
    const days = new Map<string, DayRecord>();
    [...matches]
        .sort((a, b) => a.timestamp - b.timestamp || (a.endTime ?? 0) - (b.endTime ?? 0))
        .forEach(m => {
            const key = dayKey(m.timestamp);
            const day = days.get(key) ?? { key, timestamp: m.timestamp, locations: [], matches: [] };
            const place = shortPlace(m.location);
            if (place && !day.locations.includes(place)) day.locations.push(place);
            day.matches.push(m);
            days.set(key, day);
        });
    return [...days.values()].reverse();
};

/** 지도에서 가져온 긴 주소는 첫 부분만 쓴다 */
export const shortPlace = (location?: string) =>
    !location || location === 'Unknown Location' ? '' : location.split(',')[0].trim();
