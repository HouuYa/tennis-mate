import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Match, Player } from '../types';
import { SessionDraft, cloudDraftKey, getUnsavedMatches, markSaved, mergeDraft, pruneCloudDrafts, readDraft, writeDraft } from './sessionDraft';

const player = (id: string, over: Partial<Player> = {}): Player => ({
    id, name: id, active: true, stats: { matchesPlayed: 0, wins: 0, losses: 0, draws: 0, gamesWon: 0, gamesLost: 0, restCount: 0 }, ...over
});
const match = (id: string, timestamp: number, over: Partial<Match> = {}): Match => ({
    id, timestamp, courtNumber: 1, scoreA: 6, scoreB: 4, isFinished: true,
    teamA: { player1Id: 'a', player2Id: 'b' }, teamB: { player1Id: 'c', player2Id: 'd' }, ...over
});
const draft = (over: Partial<SessionDraft>): SessionDraft => ({ players: [], matches: [], feed: [], saved: {}, location: '', date: '', ...over });

beforeEach(() => {
    const store: Record<string, any> = {};
    // Object.keys(localStorage) must list the stored keys, as in a browser
    Object.defineProperties(store, {
        getItem: { value: (k: string) => store[k] ?? null },
        setItem: { value: (k: string, v: string) => { store[k] = v; } },
        removeItem: { value: (k: string) => { delete store[k]; } }
    });
    vi.stubGlobal('localStorage', store);
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('session draft', () => {
    it('counts new and corrected matches as unsaved, but not queued ones', () => {
        const all = [match('m1', 1), match('m2', 2), match('m3', 3), match('m4', 4, { isFinished: false })];
        const saved = { ...markSaved(all.slice(0, 1)), m2: '6-3' };
        expect(getUnsavedMatches(all, saved).map(m => m.id)).toEqual(['m2', 'm3']);
        // Sheets only appends rows: a corrected match must not be sent twice
        expect(getUnsavedMatches(all, saved, true).map(m => m.id)).toEqual(['m3']);
    });

    it('keeps unsaved local matches over the server, and drops ones deleted on the server', () => {
        const server = { players: [player('a', { name: '새이름' }), player('x')], matches: [match('m1', 1), match('m2', 2), match('m9', 9)], feed: [] };
        const local = draft({
            players: [player('b'), player('a', { active: false })],
            matches: [match('m1', 1), match('gone', 0), match('m2', 2, { scoreB: 5 }), match('m3', 3), match('q', 4, { isFinished: false })],
            saved: { m1: '6-4', gone: '6-4', m2: '6-4' }
        });
        const merged = mergeDraft(server, local);
        expect(merged.matches.map(m => m.id)).toEqual(['m1', 'm2', 'm3', 'q', 'm9']);
        expect(merged.matches[1].scoreB).toBe(5);
        expect(merged.players.map(p => [p.id, p.name, p.active])).toEqual([['b', 'b', true], ['a', '새이름', false], ['x', 'x', true]]);
    });

    it('prunes only fully saved drafts', () => {
        writeDraft(cloudDraftKey('done'), draft({ matches: [match('m1', 1)], saved: { m1: '6-4' } }));
        writeDraft(cloudDraftKey('dirty'), draft({ matches: [match('m1', 1)] }));
        localStorage.setItem('other', 'keep');
        pruneCloudDrafts();
        expect(readDraft(cloudDraftKey('done'))).toBeNull();
        expect(readDraft(cloudDraftKey('dirty'))!.matches).toHaveLength(1);
        expect(localStorage.getItem('other')).toBe('keep');
    });

    it('ignores a corrupt draft', () => {
        localStorage.setItem('k', '{oops');
        expect(readDraft('k')).toBeNull();
    });
});
