import { v4 as uuidv4 } from 'uuid';
import { AppState, Match, Player } from '../types';
import { APP_STORAGE_KEY } from '../constants';
import { getMatchesOnCourt } from './courts';
import { archiveMeeting, GUEST_PAST_KEY, readPast } from './guestRecords';
import { recalculatePlayerStats } from './statsUtils';

// 링크가 길어지지 않도록 선수는 순번으로 참조하고, 통계와 소식은 뺍니다(통계는 다시 계산).
type SharedPlayer = [name: string, active: 0 | 1];
type SharedMatch = [timestamp: number, endTime: number, a1: number, a2: number, b1: number, b2: number, scoreA: number, scoreB: number, finished: 0 | 1];

const REMOVED_PLAYER = '(삭제된 선수)';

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

export const buildShareLink = (players: Player[], matches: Match[], baseUrl: string, location = '', date = '', courts = 1): string => {
    // 명단에서 지운 선수도 경기 기록에는 남아 있을 수 있어 이름만 채워 함께 보냅니다.
    const ids = players.map(p => p.id);
    const p: SharedPlayer[] = players.map(x => [x.name, x.active ? 1 : 0]);
    const indexOf = (id: string) => {
        if (!ids.includes(id)) {
            ids.push(id);
            p.push([REMOVED_PLAYER, 0]);
        }
        return ids.indexOf(id);
    };
    const m: SharedMatch[] = matches.map(x => [
        x.timestamp, x.endTime || 0,
        indexOf(x.teamA.player1Id), indexOf(x.teamA.player2Id), indexOf(x.teamB.player1Id), indexOf(x.teamB.player2Id),
        x.scoreA, x.scoreB, x.isFinished ? 1 : 0
    ]);
    // 코트마다 지금 하는 경기의 순번 (빈 코트는 -1)
    const onCourt = getMatchesOnCourt(matches);
    const c = Array.from({ length: courts }, (_, i) => matches.findIndex(x => x === onCourt.find(o => o.courtNumber === i + 1)));
    // '#' 뒤는 서버로 전송되지 않아 선수 이름이 접속 로그에 남지 않습니다.
    return `${baseUrl}#data=${toBase64Url(JSON.stringify({ v: 2, p, m, l: location, d: date, c }))}`;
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
    // 코트 정보가 없는 예전 링크는 한 코트에서 맨 앞 경기를 하는 것으로 본다
    const c: number[] = Array.isArray(raw.c) && raw.c.length === 2 ? raw.c : [Array.isArray(raw.c) ? raw.c[0] : -1];
    const matches: Match[] = m.map((row, i) => {
        const [timestamp, endTime, a1, a2, b1, b2, scoreA, scoreB, finished] = row;
        if (row.length !== 9 || !row.every(Number.isFinite) || ![a1, a2, b1, b2].every(i => players[i])) {
            throw new Error('Invalid match');
        }
        return {
            id: uuidv4(), timestamp, endTime: endTime || undefined,
            teamA: { player1Id: players[a1].id, player2Id: players[a2].id },
            teamB: { player1Id: players[b1].id, player2Id: players[b2].id },
            scoreA, scoreB, isFinished: Boolean(finished), courtNumber: finished ? 1 : c.indexOf(i) + 1
        };
    });
    const text = (value: unknown) => typeof value === 'string' ? value : '';
    return { players: recalculatePlayerStats(players, matches), matches, feed: [], location: text(raw.l), date: text(raw.d), courts: c.length };
};

/** 링크에는 이름만 있다. 이 폰에 같은 이름이 있으면 그 선수로 이어야 순위에서 둘로 나뉘지 않는다. */
const reuseLocalPlayers = (state: AppState, known: Player[]): AppState => {
    const used = new Set<string>();
    const ids = new Map(state.players.map(p => {
        const local = p.name !== REMOVED_PLAYER && known.find(k => k.name === p.name && !used.has(k.id));
        if (local) used.add(local.id);
        return [p.id, local ? local.id : p.id];
    }));
    const team = (t: Match['teamA']) => ({ player1Id: ids.get(t.player1Id)!, player2Id: ids.get(t.player2Id)! });
    return {
        ...state,
        players: state.players.map(p => ({ ...p, id: ids.get(p.id)! })),
        matches: state.matches.map(m => ({ ...m, teamA: team(m.teamA), teamB: team(m.teamB) }))
    };
};

const readCurrent = (): AppState => {
    try {
        const saved = JSON.parse(localStorage.getItem(APP_STORAGE_KEY) || '{}');
        return { ...saved, players: saved.players || [], matches: saved.matches || [] };
    } catch {
        return { players: [], matches: [], feed: [] }; // 깨진 기록은 덮어써도 됩니다
    }
};

/** 하던 모임을 받은 모임으로 바꾼다. 다른 모임이었다면 끝난 경기를 지난 기록으로 옮긴다. */
const replaceMeeting = (current: AppState, received: AppState, sameMeeting: boolean) => {
    const pastBefore = localStorage.getItem(GUEST_PAST_KEY);
    try {
        if (!sameMeeting) archiveMeeting(current);
        // 이미 지난 기록에 있는 경기가 다시 오면 한 번만 센다. 보관할 때 timestamp는 바뀌지만 endTime은 그대로다.
        const past = readPast();
        const arrived = new Set(received.matches.filter(m => m.isFinished).map(m => m.endTime ?? m.timestamp));
        const rest = past.matches.filter(m => !arrived.has(m.endTime ?? m.timestamp));
        if (rest.length < past.matches.length) localStorage.setItem(GUEST_PAST_KEY, JSON.stringify({ ...past, matches: rest }));

        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(received));
        localStorage.setItem('tennis-mate-mode', 'LOCAL');
        localStorage.setItem('tennis-mate-guest-session-ready', 'true');
    } catch (e) {
        console.error('Failed to store shared meeting', e);
        if (pastBefore === null) localStorage.removeItem(GUEST_PAST_KEY);
        else localStorage.setItem(GUEST_PAST_KEY, pastBefore);
        window.alert('이 폰의 저장 공간이 부족해 모임을 받지 못했습니다. 지금 기록은 그대로 있습니다.');
    }
};

/** 공유 링크로 열렸으면 앱이 뜨기 전에 게스트 기록으로 저장합니다. */
export const importSharedLink = () => {
    const url = new URL(window.location.href);
    const encoded = new URLSearchParams(url.hash.slice(1)).get('data') || url.searchParams.get('data');
    if (!encoded) return;

    // 카카오톡 안에서 연 화면은 저장 공간이 따로라, 나중에 다른 브라우저로 열면 기록이 보이지 않는다.
    // 취소하면 주소를 그대로 둔다. 그래야 "다른 브라우저로 열기"를 눌렀을 때 링크 내용도 넘어간다.
    if (/KAKAOTALK/i.test(navigator.userAgent) && !window.confirm(
        "카카오톡 안에서 이어 하면 기록이 카카오톡 안에만 남습니다. '취소'를 누른 뒤 카카오톡 메뉴에서 다른 브라우저로 여는 편이 좋습니다. 그래도 여기서 이어 할까요?"
    )) return;

    try {
        const current = readCurrent();
        const received = reuseLocalPlayers(parseShareData(encoded), [...current.players, ...readPast().players]);
        const startTimes = new Set(received.matches.map(m => m.timestamp));
        const sameMeeting = current.matches.some(m => startTimes.has(m.timestamp));
        const finishedHere = current.matches.filter(m => m.isFinished).length;
        const finishedThere = received.matches.filter(m => m.isFinished).length;
        const waiting = current.matches.length - finishedHere;
        const question = sameMeeting
            ? `이 폰의 모임 기록(끝난 경기 ${finishedHere}건)이 받은 기록(끝난 경기 ${finishedThere}건)으로 바뀝니다.${finishedHere > finishedThere ? ' 이 폰에 끝난 경기가 더 많습니다.' : ''} 계속할까요?`
            : `받은 모임을 이 폰에서 이어 할까요? 이 폰에서 하던 모임의 끝난 경기 ${finishedHere}건은 지난 기록에 남습니다.${waiting > 0 ? ` 남은 경기 ${waiting}건은 지워집니다.` : ''}`;

        if (current.matches.length === 0 || window.confirm(question)) replaceMeeting(current, received, sameMeeting);
    } catch (e) {
        console.error('Failed to open shared link', e);
        window.alert('공유 링크를 열 수 없습니다. 링크가 잘렸을 수 있으니 다시 받아 주세요.');
    }
    window.history.replaceState({}, document.title, url.pathname);
};
