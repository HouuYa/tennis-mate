import { AppState, Match, Player } from '../types';
import { APP_STORAGE_KEY } from '../constants';

/** "이 폰에 저장" 방식에서 끝난 모임들을 보관하는 곳. 진행 중인 모임은 APP_STORAGE_KEY에 따로 있다. */
export const GUEST_PAST_KEY = 'tennis-mate-guest-past-v1';

export interface Records { players: Player[]; matches: Match[] }

/** 끝난 경기에 모임의 날짜와 장소를 붙인다. 순서는 endTime으로 유지된다. */
export const stampMatches = (matches: Match[], location = '', date = ''): Match[] => {
    const playedAt = new Date(date).getTime();
    return matches.filter(m => m.isFinished).map(m => ({
        ...m,
        timestamp: Number.isNaN(playedAt) ? m.timestamp : playedAt,
        endTime: m.endTime ?? m.timestamp,
        location: m.location || location || undefined
    }));
};

/** 같은 선수와 경기는 나중 것(지금 모임)을 쓴다 */
export const mergeRecords = (past: Records, current: Records): Records => {
    const byId = <T extends { id: string }>(a: T[], b: T[]) => [...new Map([...a, ...b].map(x => [x.id, x])).values()];
    return { players: byId(past.players, current.players), matches: byId(past.matches, current.matches) };
};

export const readPast = (): Records => {
    try {
        const past = JSON.parse(localStorage.getItem(GUEST_PAST_KEY) || 'null');
        if (past && isRecords(past)) return { players: past.players, matches: past.matches };
    } catch (e) {
        console.error('Failed to read past guest records', e);
    }
    return { players: [], matches: [] };
};

/** 저장 공간이 부족하면 오류를 던진다. 호출한 쪽은 그때 지금 모임을 지우면 안 된다. */
export const archiveMeeting = (state: AppState) => {
    const matches = stampMatches(state.matches, state.location, state.date);
    if (matches.length === 0) return;
    localStorage.setItem(GUEST_PAST_KEY, JSON.stringify(mergeRecords(readPast(), { players: state.players, matches })));
};

const isTeam = (t: any) => typeof t?.player1Id === 'string' && typeof t?.player2Id === 'string';
const isRecords = (x: any): x is Records =>
    Array.isArray(x?.players) && Array.isArray(x?.matches)
    && x.players.every((p: any) => typeof p?.id === 'string' && typeof p?.name === 'string')
    && x.matches.every((m: any) => typeof m?.id === 'string' && isTeam(m.teamA) && isTeam(m.teamB)
        && [m.timestamp, m.scoreA, m.scoreB].every(Number.isFinite) && typeof m.isFinished === 'boolean');

export interface Backup extends AppState { past?: Records }

/** 백업 글을 읽는다. 형식이 맞지 않으면 null */
export const parseBackup = (text: string): Backup | null => {
    try {
        const data = JSON.parse(text);
        if (!isRecords(data) || (data as Backup).past && !isRecords((data as Backup).past)) return null;
        return data as Backup;
    } catch {
        return null;
    }
};

export const clearGuestRecords = () => {
    localStorage.removeItem(APP_STORAGE_KEY);
    localStorage.removeItem(GUEST_PAST_KEY);
};
