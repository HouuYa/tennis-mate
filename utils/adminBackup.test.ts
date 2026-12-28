import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminBackup } from './adminBackup';

const fakeDb = (tables: Record<string, unknown[]>, broken?: string) => ({
    from: (table: string) => {
        const query = {
            select: () => query,
            order: () => query,
            range: async (from: number, to: number) => table === broken
                ? { data: null, error: { message: 'down' } }
                : { data: tables[table].slice(from, to + 1), error: null }
        };
        return query;
    }
}) as unknown as SupabaseClient;

describe('createAdminBackup', () => {
    const tables = {
        players: [{ id: 'p' }], sessions: [], session_players: [{ session_id: 's', player_id: 'p' }],
        matches: Array.from({ length: 2000 }, (_, id) => ({ id }))
    };

    it('holds every row of all four tables, also past the 1000-row limit', async () => {
        const backup = JSON.parse(await createAdminBackup(fakeDb(tables)));
        expect(backup).toMatchObject(tables);
        expect(backup.createdAt).toBeTruthy();
    });

    it('fails as a whole when one table cannot be read', async () => {
        await expect(createAdminBackup(fakeDb(tables, 'session_players'))).rejects.toThrow('session_players');
    });
});
