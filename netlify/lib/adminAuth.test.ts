import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import handler, { config } from '../functions/admin-auth';
import { adminLogin, isAdminLoggedIn } from '../../services/adminAuthService';

const login = (body: unknown) => handler(new Request('https://site/api/admin-auth', { method: 'POST', body: JSON.stringify(body) }));
const store = new Map<string, string>();

beforeEach(() => {
    store.clear();
    vi.stubEnv('ADMIN_ID', 'coach');
    vi.stubEnv('ADMIN_PASSWORD', 'test-password');
    vi.stubEnv('ADMIN_JWT_SECRET', 'test-secret-that-is-at-least-32-chars');
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('admin login', () => {
    it('gives a token only for the right ID and password', async () => {
        expect((await login({ adminId: 'coach', adminPassword: 'wrong' })).status).toBe(401);
        expect((await login({})).status).toBe(401);
        const ok = await login({ adminId: 'coach', adminPassword: 'test-password' });
        expect(ok.status).toBe(200);
        expect((await ok.json()).token.split('.')).toHaveLength(3);
    });

    it('limits how often a password can be tried', () => {
        expect(config.rateLimit.windowLimit).toBeLessThanOrEqual(10);
        expect(config.rateLimit.aggregateBy).toContain('ip');
    });

    it('stays logged in until the token expires', async () => {
        expect(isAdminLoggedIn()).toBe(false);
        vi.stubGlobal('fetch', async () => login({ adminId: 'coach', adminPassword: 'test-password' }));
        expect((await adminLogin('coach', 'test-password')).success).toBe(true);
        expect(isAdminLoggedIn()).toBe(true);

        const expired = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setExpirationTime('-1m').sign(new TextEncoder().encode('x'.repeat(32)));
        for (const key of store.keys()) store.set(key, expired);
        expect(isAdminLoggedIn()).toBe(false);
    });

    it('explains too many attempts', async () => {
        vi.stubGlobal('fetch', async () => new Response('Too many', { status: 429 }));
        expect((await adminLogin('coach', 'x')).error).toContain('3분');
    });
});
