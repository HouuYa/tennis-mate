import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_STORAGE_KEY } from '../constants';
import { GUEST_PAST_KEY } from './guestRecords';
import { Match, Player } from '../types';
import { buildShareLink, importSharedLink, parseShareData } from './shareLink';

const stats = { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 };
const players: Player[] = ['김민준', '이서연🎾', 'Nadal', '박', '최'].map((name, i) => ({ id: `id${i}`, name, active: i !== 4, stats }));
const match = (over: Partial<Match> = {}): Match => ({
    id: 'm', timestamp: 1000, endTime: 2000, courtNumber: 1, scoreA: 6, scoreB: 4, isFinished: true,
    teamA: { player1Id: 'id0', player2Id: 'id1' }, teamB: { player1Id: 'id2', player2Id: 'id3' }, ...over
});
const dataOf = (link: string) => link.split('#data=')[1];

const open = (href: string, confirmResult = true) => {
    const win = { location: { href }, confirm: vi.fn(() => confirmResult), alert: vi.fn(), history: { replaceState: vi.fn() } };
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', { title: '' });
    importSharedLink();
    return win;
};
const guest = () => JSON.parse(localStorage.getItem(APP_STORAGE_KEY)!);
const past = () => JSON.parse(localStorage.getItem(GUEST_PAST_KEY)!);

beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v); },
        removeItem: (k: string) => { store.delete(k); }
    });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0' }); // Node 20, used by Netlify, has none
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('share link', () => {
    it('keeps Korean names, scores and unfinished matches, and recalculates stats', () => {
        const link = buildShareLink(players, [match(), match({ scoreA: 0, scoreB: 0, isFinished: false, endTime: undefined })], 'https://x.test/');
        const state = parseShareData(dataOf(link));
        expect(state.players.map(p => [p.name, p.active])).toEqual(players.map(p => [p.name, p.active]));
        expect(state.matches.map(m => [m.scoreA, m.scoreB, m.isFinished])).toEqual([[6, 4, true], [0, 0, false]]);
        expect(state.matches[0].teamB.player1Id).toBe(state.players[2].id);
        expect(state.players[0].stats).toMatchObject({ matchesPlayed: 1, wins: 1, gamesWon: 6 });
    });

    it('survives a player who was removed from the roster', () => {
        const state = parseShareData(dataOf(buildShareLink(players.slice(1), [match()], '')));
        expect(state.players.at(-1)).toMatchObject({ name: '(삭제된 선수)', active: false });
        expect(state.matches[0].teamA.player1Id).toBe(state.players.at(-1)!.id);
    });

    it('stays short enough for a messenger with 8 players and 30 matches', () => {
        const eight = Array.from({ length: 8 }, (_, i) => ({ ...players[0], id: `id${i}`, name: '김민준이' }));
        const many = Array.from({ length: 30 }, () => match({ timestamp: 1766480000000, endTime: 1766481000000 }));
        expect(buildShareLink(eight, many, 'https://x.test/').length).toBeLessThan(2500);
    });

    it('keeps which match is on which court; links from before two courts mean one court', () => {
        const waiting = { scoreA: 0, scoreB: 0, isFinished: false, endTime: undefined };
        const all = [match(), match({ ...waiting, courtNumber: 0 }), match({ ...waiting, courtNumber: 2 }), match({ ...waiting, courtNumber: 1 })];
        const link = buildShareLink(players, all, '', '', '', 2);
        const state = parseShareData(dataOf(link));
        expect(state.courts).toBe(2);
        expect(state.matches.map(m => m.courtNumber)).toEqual([1, 0, 2, 1]);

        const { c, ...old } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(dataOf(link).replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));
        expect(c).toEqual([3, 2]);
        const before = parseShareData(btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(old)))));
        expect([before.courts, ...before.matches.slice(1).map(m => m.courtNumber)]).toEqual([1, 0, 0, 0]);
    });

    it('opens a new link as guest records', () => {
        const win = open(buildShareLink(players, [match()], 'https://x.test/'));
        expect(guest().matches).toHaveLength(1);
        expect(localStorage.getItem('tennis-mate-mode')).toBe('LOCAL');
        expect(win.confirm).not.toHaveBeenCalled();
        expect(win.history.replaceState).toHaveBeenCalledWith({}, '', '/');
    });

    it('still opens old ?data= links', () => {
        const english = players.map((p, i) => ({ ...p, name: `P${i}` }));
        open('https://x.test/?data=' + encodeURIComponent(btoa(JSON.stringify({ players: english, matches: [match()], feed: [] }))));
        expect(guest().players[0].name).toBe('P0');
        expect(guest().matches[0].scoreA).toBe(6);
    });

    it('does not replace existing guest records without consent', () => {
        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ players, matches: [match({ scoreA: 1 })], feed: [] }));
        const link = buildShareLink(players, [match()], 'https://x.test/');
        expect(open(link, false).confirm).toHaveBeenCalledOnce();
        expect(guest().matches[0].scoreA).toBe(1);
        open(link, true);
        expect(guest().matches[0].scoreA).toBe(6);
    });

    it('reports a truncated or malformed link and keeps existing records', () => {
        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ players, matches: [match()], feed: [] }));
        const before = localStorage.getItem(APP_STORAGE_KEY);
        const link = buildShareLink(players, [match()], 'https://x.test/');
        const badIndex = btoa(JSON.stringify({ v: 2, p: [['a', 1]], m: [[1, 1, 0, 0, 0, 9, 6, 4, 1]] }));
        for (const url of [link.slice(0, -12), 'https://x.test/#data=%%%', `https://x.test/#data=${badIndex}`]) {
            expect(open(url).alert).toHaveBeenCalledOnce();
        }
        expect(localStorage.getItem(APP_STORAGE_KEY)).toBe(before);
    });

    it('carries the place and date of the meeting', () => {
        open(buildShareLink(players, [match()], 'https://x.test/', '올림픽공원', '2026-12-26T10:00'));
        expect(guest()).toMatchObject({ location: '올림픽공원', date: '2026-12-26T10:00' });
    });

    it('moves the finished matches of another meeting to the past records', () => {
        const mine = [match({ id: 'mine', timestamp: 5, endTime: 6 }), match({ id: 'waiting', timestamp: 7, isFinished: false })];
        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ players, matches: mine, feed: [], location: '잠실' }));
        open(buildShareLink(players, [match()], 'https://x.test/'));
        expect(past().matches.map((m: Match) => [m.id, m.location])).toEqual([['mine', '잠실']]);
        expect(guest().matches).toHaveLength(1);
    });

    it('comes back to the first phone without splitting players or doubling matches', () => {
        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ players, matches: [match()], feed: [] }));
        // The other phone gave everyone new ids and finished one more match
        const other = parseShareData(dataOf(buildShareLink(players, [match(), match({ timestamp: 3000, endTime: 4000 })], '')));
        open(buildShareLink(other.players, other.matches, 'https://x.test/'));
        expect(guest().players.map((p: Player) => p.id)).toEqual(players.map(p => p.id));
        expect(guest().matches[1].teamA).toEqual(match().teamA);
        expect(guest().matches).toHaveLength(2);
        expect(past()).toBeNull();
    });

    it('does not count a match twice when it is already in the past records', () => {
        const archived = [match({ id: 'a', timestamp: 77 }), match({ id: 'b', timestamp: 88, endTime: 9000 })];
        localStorage.setItem(GUEST_PAST_KEY, JSON.stringify({ players, matches: archived }));
        open(buildShareLink(players, [match()], 'https://x.test/'));
        expect(past().matches.map((m: Match) => m.id)).toEqual(['b']);
    });

    it('keeps two people with the same name apart', () => {
        const twins = [players[0], { ...players[1], name: players[0].name }, players[2], players[3]];
        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ players: twins, matches: [], feed: [] }));
        open(buildShareLink(twins, [match()], 'https://x.test/'));
        expect(new Set(guest().players.map((p: Player) => p.id)).size).toBe(4);
    });

    it('keeps everything when the phone is full', () => {
        localStorage.setItem(APP_STORAGE_KEY, JSON.stringify({ players, matches: [match({ timestamp: 5, endTime: 6 })], feed: [] }));
        const before = localStorage.getItem(APP_STORAGE_KEY);
        const setItem = localStorage.setItem;
        localStorage.setItem = (k: string, v: string) => { if (k === APP_STORAGE_KEY) throw new Error('full'); setItem(k, v); };
        expect(open(buildShareLink(players, [match()], 'https://x.test/')).alert).toHaveBeenCalledOnce();
        expect(localStorage.getItem(APP_STORAGE_KEY)).toBe(before);
        expect(past()).toBeNull();
    });

    it('inside KakaoTalk, leaves the link in the address so another browser can open it', () => {
        vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 KAKAOTALK 25.1.0' });
        const win = open(buildShareLink(players, [match()], 'https://x.test/'), false);
        vi.unstubAllGlobals();
        expect(win.confirm).toHaveBeenCalledOnce();
        expect(win.history.replaceState).not.toHaveBeenCalled();
    });
});
