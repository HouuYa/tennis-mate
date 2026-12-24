import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_STORAGE_KEY } from '../constants';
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

beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v); }
    });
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
});
