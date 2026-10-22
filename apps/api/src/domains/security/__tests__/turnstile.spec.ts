import { ExecutionContext } from '@nestjs/common';
import { RULES, TURNSTILE_HEADER, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { createTestApp } from '../../../../test/app';
import { AuthService } from '../../auth/application/auth.service';
import { SecurityService } from '../application/security.service';
import { SITEVERIFY_URL } from '../infrastructure/cloudflare-turnstile.client';
import { TurnstileGuard } from '../presentation/turnstile.guard';

type T = Awaited<ReturnType<typeof createTestApp>>;
type Mode = 'normal' | 'down' | 'timeout' | 'http502' | 'internal' | 'garbage';

/** Simulated Cloudflare: tokens starting with 'ok' pass exactly once (reuse -> timeout-or-duplicate); anything else is rejected. */
function fakeCloudflare() {
  const used = new Set<string>();
  const calls: { url: string; body: URLSearchParams; init: RequestInit }[] = [];
  let mode: Mode = 'normal';
  const spy = jest.spyOn(global, 'fetch').mockImplementation((async (url: any, init: any) => {
    calls.push({ url: String(url), body: new URLSearchParams(String(init?.body)), init });
    if (mode === 'down') throw new TypeError('fetch failed');
    if (mode === 'timeout') throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    if (mode === 'http502') return new Response('boom', { status: 502 });
    if (mode === 'garbage') return new Response('<html>not json</html>', { status: 200 });
    if (mode === 'internal') return Response.json({ success: false, 'error-codes': ['internal-error'] });
    const token = new URLSearchParams(String(init?.body)).get('response') ?? '';
    if (!token.startsWith('ok')) return Response.json({ success: false, 'error-codes': ['invalid-input-response'] });
    if (used.has(token)) return Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] });
    used.add(token);
    return Response.json({ success: true, 'error-codes': [] });
  }) as any);
  return {
    spy,
    calls,
    setMode: (m: Mode) => { mode = m; },
    reset: () => { used.clear(); calls.length = 0; mode = 'normal'; },
  };
}

const fakeCtx = (method: string, url: string, headers: Record<string, string> = {}) => ({
  getType: () => 'http',
  switchToHttp: () => ({ getRequest: () => ({ method, originalUrl: url, url, headers, cookies: {} }) }),
}) as unknown as ExecutionContext;

const wsCtx = () => ({ getType: () => 'ws', switchToHttp: () => { throw new Error('not http'); } }) as unknown as ExecutionContext;

describe('Turnstile (BR-SEC-01..09, UC27)', () => {
  let t: T;
  let cf: ReturnType<typeof fakeCloudflare>;
  let n = 0;
  const tok = () => `ok-${++n}`;

  beforeAll(async () => {
    cf = fakeCloudflare();
    t = await createTestApp({ TURNSTILE_ENFORCE: '1', TEST_MODE: '1' });
  });
  afterAll(async () => { cf.spy.mockRestore(); await t.close(); });
  beforeEach(() => {
    cf.reset();
    t.clock.reset();
    process.env.TURNSTILE_ENFORCE = '1';
    process.env.TEST_MODE = '1';
  });

  /** Verifies a token and returns an agent holding the ts_pass cookie. */
  async function withPass() {
    const agent = t.agent();
    await agent.post('/api/turnstile/verify').send({ token: tok() }).expect(204);
    return agent;
  }

  describe('POST /api/turnstile/verify (UC27)', () => {
    it('valid token -> 204 and a signed httpOnly SameSite=Lax ts_pass cookie (BR-SEC-05)', async () => {
      const r = await t.http().post('/api/turnstile/verify').send({ token: tok() }).expect(204);
      const cookie = (r.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(`${TURNSTILE_PASS_COOKIE}=`))!;
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
      expect(cookie).not.toMatch(/Secure/i);
      expect(cookie).toMatch(new RegExp(`Max-Age=${RULES.TURNSTILE_PASS_TTL_MS / 1000}`));
    });

    it('marks the cookie Secure when COOKIE_SECURE=1', async () => {
      process.env.COOKIE_SECURE = '1';
      try {
        const r = await t.http().post('/api/turnstile/verify').send({ token: tok() }).expect(204);
        expect((r.headers['set-cookie'] as unknown as string[])[0]).toMatch(/Secure/i);
      } finally { delete process.env.COOKIE_SECURE; }
    });

    it('calls Cloudflare siteverify server-side with secret and token as form-urlencoded and a timeout (BR-SEC-03, BR-SEC-08)', async () => {
      await t.http().post('/api/turnstile/verify').send({ token: 'ok-form' }).expect(204);
      expect(cf.calls).toHaveLength(1);
      const c = cf.calls[0];
      expect(c.url).toBe(SITEVERIFY_URL);
      expect(c.init.method).toBe('POST');
      expect((c.init.headers as any)['content-type']).toBe('application/x-www-form-urlencoded');
      expect(c.body.get('secret')).toBeTruthy();
      expect(c.body.get('response')).toBe('ok-form');
      expect(c.init.signal).toBeDefined();
    });

    it('rejected token -> 403 TURNSTILE_FAILED with a generic message and no cookie (BR-SEC-06, BR-SEC-09)', async () => {
      const r = await t.http().post('/api/turnstile/verify').send({ token: 'bad' }).expect(403);
      expect(r.body.code).toBe('TURNSTILE_FAILED');
      expect(r.body.data.reason).toBe('TOKEN_INVALID');
      expect(r.body.message).toBe('We could not confirm you are human. Try again.');
      expect(r.headers['set-cookie']).toBeUndefined();
    });

    it('reused token (timeout-or-duplicate) -> 403 TOKEN_REUSED and no pass (BR-SEC-04)', async () => {
      await t.http().post('/api/turnstile/verify').send({ token: 'ok-dup' }).expect(204);
      const r = await t.http().post('/api/turnstile/verify').send({ token: 'ok-dup' }).expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'TOKEN_REUSED' } });
      expect(r.headers['set-cookie']).toBeUndefined();
    });

    it('does not cache success: every call asks Cloudflare again (BR-SEC-04)', async () => {
      await t.http().post('/api/turnstile/verify').send({ token: 'ok-nc' }).expect(204);
      await t.http().post('/api/turnstile/verify').send({ token: 'ok-nc' }).expect(403);
      expect(cf.calls).toHaveLength(2);
    });

    it('body without a token is refused without calling Cloudflare', async () => {
      const r = await t.http().post('/api/turnstile/verify').send({}).expect(400);
      expect(r.body.code).toBe('VALIDATION_FAILED');
      expect(cf.calls).toHaveLength(0);
    });

    it.each(['down', 'timeout', 'http502', 'internal', 'garbage'] as const)('Cloudflare unavailable (%s) -> fail closed with VERIFICATION_UNAVAILABLE (BR-SEC-07)', async (mode) => {
      cf.setMode(mode);
      const r = await t.http().post('/api/turnstile/verify').send({ token: tok() }).expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'VERIFICATION_UNAVAILABLE' } });
      expect(r.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('reads (read pass)', () => {
    it('GET without a pass -> 403 PASS_MISSING, even on a public route (BR-SEC-01, UC27 public routes)', async () => {
      const r = await t.http().get('/api/time').expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'PASS_MISSING' } });
      expect(r.body.message).toBeTruthy();
      expect(cf.calls).toHaveLength(0);
    });

    it('GET with a pass -> 200, and many reads reuse the pass without calling Cloudflare (BR-SEC-05)', async () => {
      const agent = await withPass();
      cf.calls.length = 0;
      await agent.get('/api/time').expect(200);
      await agent.get('/api/time').expect(200);
      await agent.get('/api/auth/roles').expect(200);
      expect(cf.calls).toHaveLength(0);
    });

    it('expired pass (after the TTL) -> 403 PASS_EXPIRED; renewing restores access (UC27 renewal, room open > 5 min)', async () => {
      const agent = await withPass();
      await agent.get('/api/time').expect(200);
      t.clock.advance(RULES.TURNSTILE_PASS_TTL_MS - 1000);
      await agent.get('/api/time').expect(200);
      t.clock.advance(2000);
      const r = await agent.get('/api/time').expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'PASS_EXPIRED' } });
      await agent.post('/api/turnstile/verify').send({ token: tok() }).expect(204);
      await agent.get('/api/time').expect(200);
    });

    it('tampered or foreign-signed pass -> 403 PASS_INVALID', async () => {
      const agent = await withPass();
      const exp = Date.now() + 10 * 60_000;
      for (const forged of [`${exp}.abc`, `${exp}`, 'garbage', `${exp}.${'A'.repeat(43)}`]) {
        const r = await t.http().get('/api/time').set('Cookie', `${TURNSTILE_PASS_COOKIE}=${forged}`).expect(403);
        expect(r.body.data.reason).toBe('PASS_INVALID');
      }
      // extend the expiry of a real pass while keeping the old signature
      const real = await t.http().post('/api/turnstile/verify').send({ token: tok() });
      const val = decodeURIComponent((real.headers['set-cookie'] as unknown as string[])[0].split(';')[0].split('=')[1]);
      const sig = val.split('.')[1];
      const r = await t.http().get('/api/time').set('Cookie', `${TURNSTILE_PASS_COOKIE}=${exp}.${sig}`).expect(403);
      expect(r.body.data.reason).toBe('PASS_INVALID');
      await agent.get('/api/time').expect(200);
    });

    it('the pass does not authorize writes (BR-SEC-04)', async () => {
      const agent = await withPass();
      const r = await agent.post('/api/auth/logout').expect(403);
      expect(r.body.data.reason).toBe('TOKEN_MISSING');
    });

    it('Cloudflare being down does not affect holders of a valid pass (reads never call Cloudflare)', async () => {
      const agent = await withPass();
      cf.setMode('down');
      await agent.get('/api/time').expect(200);
    });
  });

  describe('writes (fresh token per request)', () => {
    it('no header -> 403 TOKEN_MISSING (BR-SEC-04)', async () => {
      const r = await t.http().post('/api/auth/logout').expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'TOKEN_MISSING' } });
    });

    it('valid token in the cf-turnstile-response header -> passes, no pass required', async () => {
      await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, tok()).expect(204);
    });

    it('rejected token -> 403 TOKEN_INVALID', async () => {
      const r = await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, 'bad').expect(403);
      expect(r.body.data.reason).toBe('TOKEN_INVALID');
    });

    it('reused token -> 403 TOKEN_REUSED on the second write (single use, UC27)', async () => {
      const token = tok();
      await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, token).expect(204);
      const r = await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, token).expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'TOKEN_REUSED' } });
    });

    it('verifies at Cloudflare on every write request (no caching)', async () => {
      await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, tok()).expect(204);
      await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, tok()).expect(204);
      expect(cf.calls).toHaveLength(2);
    });

    it('PUT/PATCH/DELETE also require the token, checked before anything else', async () => {
      const guard = new TurnstileGuard(t.app.get(SecurityService));
      for (const m of ['PUT', 'PATCH', 'DELETE']) {
        await expect(guard.canActivate(fakeCtx(m, '/api/lots/any'))).rejects.toMatchObject({ response: { code: 'TURNSTILE_FAILED', data: { reason: 'TOKEN_MISSING' } } });
        expect(await guard.canActivate(fakeCtx(m, '/api/lots/any', { [TURNSTILE_HEADER]: tok() }))).toBe(true);
      }
    });

    it('Cloudflare unavailable -> write refused (fail closed, BR-SEC-07)', async () => {
      cf.setMode('down');
      const r = await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, tok()).expect(403);
      expect(r.body).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: 'VERIFICATION_UNAVAILABLE' } });
    });

    it('empty or oversized header -> 403 without calling Cloudflare', async () => {
      await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, '').expect(403);
      await t.http().post('/api/auth/logout').set(TURNSTILE_HEADER, 'x'.repeat(3000)).expect(403);
      expect(cf.calls).toHaveLength(0);
    });
  });

  describe('exemptions and switch-off', () => {
    it('GET /api/health is exempt (no pass, no Cloudflare)', async () => {
      await t.http().get('/api/health').expect(200);
      expect(cf.calls).toHaveLength(0);
    });

    it('health and verify exemptions apply only to their own HTTP method', async () => {
      const guard = new TurnstileGuard(t.app.get(SecurityService));
      await expect(guard.canActivate(fakeCtx('POST', '/api/health'))).rejects.toMatchObject({ response: { code: 'TURNSTILE_FAILED' } });
      await expect(guard.canActivate(fakeCtx('GET', '/api/turnstile/verify'))).rejects.toMatchObject({ response: { code: 'TURNSTILE_FAILED' } });
    });

    it('/api/test/* is exempt only when TEST_MODE=1', async () => {
      const guard = new TurnstileGuard(t.app.get(SecurityService));
      expect(await guard.canActivate(fakeCtx('POST', '/api/test/reset'))).toBe(true);
      expect(await guard.canActivate(fakeCtx('GET', '/api/test/x?y=1'))).toBe(true);
      process.env.TEST_MODE = '0';
      await expect(guard.canActivate(fakeCtx('POST', '/api/test/reset'))).rejects.toMatchObject({ response: { code: 'TURNSTILE_FAILED' } });
      await expect(guard.canActivate(fakeCtx('GET', '/api/test/x'))).rejects.toMatchObject({ response: { code: 'TURNSTILE_FAILED' } });
    });

    it('non-HTTP contexts (websocket) are ignored by the guard', async () => {
      const guard = new TurnstileGuard(t.app.get(SecurityService));
      expect(await guard.canActivate(wsCtx())).toBe(true);
    });

    it('TURNSTILE_ENFORCE=0 frees everything and Cloudflare is never called', async () => {
      process.env.TURNSTILE_ENFORCE = '0';
      await t.http().get('/api/time').expect(200);
      await t.http().post('/api/auth/logout').expect(204);
      cf.setMode('down');
      await t.http().post('/api/auth/logout').expect(204);
      expect(cf.calls).toHaveLength(0);
    });
  });

  describe('global guard order', () => {
    it('TurnstileGuard runs BEFORE AuthGuard (AuthService is not even consulted when Turnstile refuses)', async () => {
      const spy = jest.spyOn(AuthService.prototype, 'userFromToken');
      try {
        await t.http().get('/api/auth/me').set('Cookie', 'session=anything').expect(403);
        await t.http().post('/api/auth/logout').set('Cookie', 'session=anything').expect(403);
        expect(spy).not.toHaveBeenCalled();
        const agent = await withPass();
        spy.mockClear();
        await agent.get('/api/auth/me').expect(200);
        expect(spy).toHaveBeenCalledTimes(1);
      } finally { spy.mockRestore(); }
    });
  });

  describe('socket handshake (BR-SEC-05)', () => {
    it('verifyPassFromCookieHeader validates a raw Cookie header', async () => {
      const security = t.app.get(SecurityService);
      const r = await t.http().post('/api/turnstile/verify').send({ token: tok() }).expect(204);
      const setCookie = (r.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
      expect(security.verifyPassFromCookieHeader(`session=abc; ${setCookie}; other=1`)).toBe(true);
      expect(security.verifyPassFromCookieHeader('session=abc')).toBe(false);
      expect(security.verifyPassFromCookieHeader(undefined)).toBe(false);
      expect(security.verifyPassFromCookieHeader(`${TURNSTILE_PASS_COOKIE}=1.x`)).toBe(false);
      t.clock.advance(RULES.TURNSTILE_PASS_TTL_MS + 1);
      expect(security.verifyPassFromCookieHeader(setCookie)).toBe(false);
    });

    it('hasValidPass reads the parsed cookies of a request', async () => {
      const security = t.app.get(SecurityService);
      const r = await t.http().post('/api/turnstile/verify').send({ token: tok() }).expect(204);
      const value = decodeURIComponent((r.headers['set-cookie'] as unknown as string[])[0].split(';')[0].split('=')[1]);
      expect(security.hasValidPass({ cookies: { [TURNSTILE_PASS_COOKIE]: value } })).toBe(true);
      expect(security.hasValidPass({ cookies: {} })).toBe(false);
      expect(security.hasValidPass({})).toBe(false);
    });
  });
});
