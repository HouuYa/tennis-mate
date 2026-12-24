import { v4 as uuidv4 } from 'uuid';
import { AppState, Match, Player } from '../types';
import { APP_STORAGE_KEY } from '../constants';
import { recalculatePlayerStats } from './statsUtils';

// 링크가 길어지지 않도록 선수는 순번으로 참조하고, 통계와 소식은 뺍니다(통계는 다시 계산).
type SharedPlayer = [name: string, active: 0 | 1];
type SharedMatch = [timestamp: number, endTime: number, a1: number, a2: number, b1: number, b2: number, scoreA: number, scoreB: number, finished: 0 | 1];

const toBase64Url = (text: string) => {
    let binary = '';
    new TextEncoder().encode(text).forEach(b => { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (encoded: string) => {
    // 예전 ?data= 링크에서는 '+'가 공백으로 바뀌어 올 수 있습니다.
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/').replace(/ /g, '+'));
    return new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
};

export const buildShareLink = (players: Player[], matches: Match[], baseUrl: string): string => {
    // 명단에서 지운 선수도 경기 기록에는 남아 있을 수 있어 이름만 채워 함께 보냅니다.
    const ids = players.map(p => p.id);
    const p: SharedPlayer[] = players.map(x => [x.name, x.active ? 1 : 0]);
    const indexOf = (id: string) => {
        if (!ids.includes(id)) {
            ids.push(id);
            p.push(['(삭제된 선수)', 0]);
        }
        return ids.indexOf(id);
    };
    const m: SharedMatch[] = matches.map(x => [
        x.timestamp, x.endTime || 0,
        indexOf(x.teamA.player1Id), indexOf(x.teamA.player2Id), indexOf(x.teamB.player1Id), indexOf(x.teamB.player2Id),
        x.scoreA, x.scoreB, x.isFinished ? 1 : 0
    ]);
    // '#' 뒤는 서버로 전송되지 않아 선수 이름이 접속 로그에 남지 않습니다.
    return `${baseUrl}#data=${toBase64Url(JSON.stringify({ v: 2, p, m }))}`;
};

export const parseShareData = (encoded: string): AppState => {
    const raw = JSON.parse(fromBase64Url(encoded));
    // 예전 링크: { players, matches } 를 그대로 담은 형식
    const oldIds: string[] = raw.v === 2 ? [] : raw.players.map((x: Player) => x.id);
    const p: SharedPlayer[] = raw.v === 2 ? raw.p : raw.players.map((x: Player) => [x.name, x.active ? 1 : 0]);
    const m: SharedMatch[] = raw.v === 2 ? raw.m : raw.matches.map((x: Match) => [
        x.timestamp, x.endTime || 0,
        ...[x.teamA.player1Id, x.teamA.player2Id, x.teamB.player1Id, x.teamB.player2Id].map(id => oldIds.indexOf(id)),
        x.scoreA, x.scoreB, x.isFinished ? 1 : 0
    ]);

    const players: Player[] = p.map(([name, active]) => {
        if (typeof name !== 'string') throw new Error('Invalid player');
        return {
            id: uuidv4(), name, active: Boolean(active),
            stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }
        };
    });
    const matches: Match[] = m.map(row => {
        const [timestamp, endTime, a1, a2, b1, b2, scoreA, scoreB, finished] = row;
        if (row.length !== 9 || !row.every(Number.isFinite) || ![a1, a2, b1, b2].every(i => players[i])) {
            throw new Error('Invalid match');
        }
        return {
            id: uuidv4(), timestamp, endTime: endTime || undefined,
            teamA: { player1Id: players[a1].id, player2Id: players[a2].id },
            teamB: { player1Id: players[b1].id, player2Id: players[b2].id },
            scoreA, scoreB, isFinished: Boolean(finished), courtNumber: 1
        };
    });
    return { players: recalculatePlayerStats(players, matches), matches, feed: [] };
};

/** 공유 링크로 열렸으면 앱이 뜨기 전에 게스트 기록으로 저장합니다. */
export const importSharedLink = () => {
    const url = new URL(window.location.href);
    const encoded = new URLSearchParams(url.hash.slice(1)).get('data') || url.searchParams.get('data');
    if (!encoded) return;

    try {
        const state = parseShareData(encoded);
        let existing = 0;
        try {
            existing = JSON.parse(localStorage.getItem(APP_STORAGE_KEY) || '{}').matches?.length || 0;
        } catch { /* 깨진 기록은 덮어써도 됩니다 */ }

        if (!existing || window.confirm(`이 폰의 게스트 기록(경기 ${existing}건)이 공유받은 기록으로 바뀝니다. 계속할까요?`)) {
            localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(state));
            localStorage.setItem('tennis-mate-mode', 'LOCAL');
            localStorage.setItem('tennis-mate-guest-session-ready', 'true');
        }
    } catch (e) {
        console.error('Failed to open shared link', e);
        window.alert('공유 링크를 열 수 없습니다. 링크가 잘렸을 수 있으니 다시 받아 주세요.');
    }
    window.history.replaceState({}, document.title, url.pathname);
};
