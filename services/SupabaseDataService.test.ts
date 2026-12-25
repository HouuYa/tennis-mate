import { beforeEach, describe, expect, it, vi } from 'vitest';

const tables: Record<string, unknown[]> = {};
vi.mock('./supabaseClient', () => ({
    supabase: {
        from: (table: string) => {
            const query: any = { then: (resolve: any) => Promise.resolve({ data: tables[table], error: null }).then(resolve) };
            for (const m of ['select', 'eq', 'in', 'order']) query[m] = () => query;
            return query;
        },
    },
}));

import { SupabaseDataService } from './SupabaseDataService';

beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
});

describe('loadSession', () => {
    it('includes players who are in a match but missing from the session roster', async () => {
        tables.session_players = [{ player_id: 'a', players: { id: 'a', name: '가' } }];
        tables.matches = [{ id: 'm', team_a: { player1Id: 'a', player2Id: 'b' }, team_b: { player1Id: 'c', player2Id: 'd' }, score_a: 6, score_b: 2, is_finished: true }];
        tables.players = [{ id: 'b', name: '나' }, { id: 'c', name: '다' }, { id: 'd', name: '라' }];

        const state = await new SupabaseDataService().loadSession('s');

        expect(state!.players.map(p => p.name)).toEqual(['가', '나', '다', '라']);
        expect(state!.players.map(p => p.stats.wins)).toEqual([1, 1, 0, 0]);
    });
});
