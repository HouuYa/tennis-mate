import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { SignJWT } from 'jose';
import handler from '../functions/admin-ops';
import { AdminOp, runAdminOp } from './adminOps';

const SECRET = 'test-secret-that-is-at-least-32-chars';
const sign = (secret: string, role = 'admin', exp = '1h') =>
    new SignJWT({ role }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(exp).sign(new TextEncoder().encode(secret));

// PostgREST 대신 요청을 기록하고 정해진 행을 돌려주는 가짜 서버
const calls: { method: string; url: string; body: any }[] = [];
let rows: (method: string, url: string) => unknown[] = () => [{ id: 'x' }];
const fakeFetch = async (url: any, init: any) => {
    calls.push({ method: init.method, url: decodeURIComponent(String(url)).split('/rest/v1/')[1], body: init.body && JSON.parse(init.body) });
    return new Response(JSON.stringify(rows(init.method, String(url))), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const db = createClient('https://x.supabase.co', 'sb_secret_test', { global: { fetch: fakeFetch as typeof fetch } });

beforeEach(() => { calls.length = 0; rows = () => [{ id: 'x' }]; });

describe('admin-ops auth', () => {
    const call = (token?: string) => handler(new Request('https://site/api/admin-ops', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify({ type: 'delete-match', matchId: 'm1' }),
    }));

    beforeEach(() => {
        vi.stubEnv('ADMIN_JWT_SECRET', SECRET);
        vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
        vi.stubEnv('SUPABASE_SECRET_KEY', 'sb_secret_test');
        vi.stubGlobal('fetch', fakeFetch);
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

    it('rejects missing, forged, expired and non-admin tokens without touching the DB', async () => {
        const tokens = [undefined, 'garbage', await sign('another-secret-that-is-32-chars-long'), await sign(SECRET, 'admin', '-1h'), await sign(SECRET, 'user')];
        for (const t of tokens) expect((await call(t)).status).toBe(401);
        expect(calls).toHaveLength(0);
    });

    it('runs the operation with a valid token', async () => {
        expect((await call(await sign(SECRET))).status).toBe(200);
        expect(calls).toEqual([expect.objectContaining({ method: 'DELETE', url: expect.stringContaining('matches?id=eq.m1') })]);
    });

    it('fails closed when the secret key is not configured', async () => {
        vi.stubEnv('SUPABASE_SECRET_KEY', '');
        expect((await call(await sign(SECRET))).status).toBe(500);
        expect(calls).toHaveLength(0);
    });
});

describe('runAdminOp', () => {
    it('merge moves only the matches of the removed player, then deletes that player', async () => {
        const team = (a: string, b: string) => ({ player1Id: a, player2Id: b });
        rows = (method, url) => url.includes('/session_players') ? [{ session_id: 's1' }, { session_id: 's2' }]
            : method === 'GET' && url.includes('/matches')
            ? [{ id: 'm1', team_a: team('old', 'b'), team_b: team('c', 'd') }, { id: 'm2', team_a: team('a', 'b'), team_b: team('c', 'd') }]
            : [{ id: 'x' }];
        await runAdminOp(db, { type: 'merge', keepId: 'keep', removeId: 'old' });

        const writes = calls.filter(c => c.method !== 'GET');
        expect(writes).toHaveLength(3);
        expect(writes[0]).toMatchObject({ method: 'PATCH', body: { team_a: team('keep', 'b'), team_b: team('c', 'd') } });
        expect(writes[0].url).toContain('id=eq.m1');
        // 모임 참가 기록도 남길 선수에게 옮긴 뒤에 삭제한다
        expect(writes[1]).toMatchObject({ method: 'POST', body: [{ session_id: 's1', player_id: 'keep' }, { session_id: 's2', player_id: 'keep' }] });
        expect(writes[1].url).toContain('session_players');
        expect(writes[2]).toMatchObject({ method: 'DELETE' });
        expect(writes[2].url).toContain('players?id=eq.old');
    });

    it('merge refuses two players who appear in the same match', async () => {
        const team = (a: string, b: string) => ({ player1Id: a, player2Id: b });
        rows = (_, url) => url.includes('/matches') ? [{ id: 'm1', team_a: team('old', 'b'), team_b: team('keep', 'd') }] : [{ id: 'x' }];
        await expect(runAdminOp(db, { type: 'merge', keepId: 'keep', removeId: 'old' })).rejects.toThrow('같은 경기');
        expect(calls.every(c => c.method === 'GET')).toBe(true);
    });

    it('merge changes nothing when the player to keep does not exist', async () => {
        rows = () => [];
        await expect(runAdminOp(db, { type: 'merge', keepId: 'gone', removeId: 'old' })).rejects.toThrow();
        expect(calls.every(c => c.method === 'GET')).toBe(true);
    });

    it('restore puts parents back before the rows that point to them, and deletes nothing', async () => {
        const matches = Array.from({ length: 501 }, (_, i) => ({ id: `m${i}` }));
        await runAdminOp(db, { type: 'restore', backup: { players: [{ id: 'p' }], sessions: [{ id: 's' }], session_players: [{ session_id: 's', player_id: 'p' }], matches } });

        expect(calls.map(c => `${c.method} ${c.url.split('?')[0]} ${c.body.length}`)).toEqual([
            'POST players 1', 'POST sessions 1', 'POST session_players 1', 'POST matches 500', 'POST matches 1',
        ]);
        expect(calls[2].url).toContain('on_conflict=session_id,player_id');
    });

    it('reports an error when no row was changed', async () => {
        rows = () => [];
        await expect(runAdminOp(db, { type: 'delete-session', sessionId: 's1' })).rejects.toThrow('대상을 찾을 수 없습니다');
    });

    it('rejects invalid input before touching the DB', async () => {
        const bad = [
            { type: 'rename', playerId: 'p', newName: '  ' },
            { type: 'edit-score', matchId: 'm', newScoreA: -1, newScoreB: 3 },
            { type: 'merge', keepId: 'a', removeId: 'a' },
            { type: 'restore', backup: { players: [], matches: [] } },
            { type: 'restore' },
            { type: 'drop-everything' },
        ] as unknown as AdminOp[];
        for (const op of bad) await expect(runAdminOp(db, op)).rejects.toThrow();
        expect(calls).toHaveLength(0);
    });
});
