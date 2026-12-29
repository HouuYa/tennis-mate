import { beforeEach, describe, expect, it, vi } from 'vitest';

const tables: Record<string, unknown[]> = {};
const writes: { table: string; row: any; options: any }[] = [];
vi.mock('./supabaseClient', () => ({
    supabase: {
        from: (table: string) => {
            const query: any = { then: (resolve: any) => Promise.resolve({ data: tables[table], error: null }).then(resolve) };
            for (const m of ['select', 'eq', 'in', 'order']) query[m] = () => query;
            query.upsert = (row: any, options: any) => { writes.push({ table, row, options }); return query; };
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

    it('knows who left early and forgets who was taken off without playing', async () => {
        const row = (id: string, active?: boolean) => ({ player_id: id, active, players: { id, name: id } });
        tables.session_players = [row('a'), row('b', true), row('c', false), row('d', false)];
        tables.matches = [{ id: 'm', team_a: { player1Id: 'a', player2Id: 'b' }, team_b: { player1Id: 'c', player2Id: 'b' }, score_a: 1, score_b: 0, is_finished: true }];

        const state = await new SupabaseDataService().loadSession('s');

        expect(state!.players.map(p => [p.id, p.active])).toEqual([['a', true], ['b', true], ['c', false]]);
    });
});

describe('adding a player', () => {
    it('never changes the name of someone already in the shared list', async () => {
        writes.length = 0;
        const service = new SupabaseDataService();
        await service.loadSession('s');
        await service.addPlayer({ id: 'a', name: '새 이름' } as any);

        expect(writes[0]).toMatchObject({ table: 'players', options: { ignoreDuplicates: true } });
        expect(writes[1]).toMatchObject({ table: 'session_players', row: { session_id: 's', player_id: 'a', active: true } });
    });
});
