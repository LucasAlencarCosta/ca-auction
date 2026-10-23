import { io } from 'socket.io-client';
import { API, RULES, TURNSTILE_HEADER, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { ApiClient, errorCode } from '../../support/api';
import { API_URL, TURNSTILE_TEST_TOKEN } from '../../support/env';
import { expect, test } from '../../support/fixtures';
import { createLot, createUser } from '../../support/scenarios';
import { ClockControl } from '../../support/clock';
import { ROUTES, TID, TURNSTILE_VISIBLE_IFRAME } from '../../support/selectors';
import { fillSignIn, fillSignUp, openSignIn, openSignUp } from '../access/ui';

/**
 * UC27 / F13 - invisible Cloudflare Turnstile (BR-SEC-01..09).
 *
 * WHAT THE CLOUDFLARE DUMMY KEYS CANNOT PROVE (E2E uses the documented test keys, BR-QA-12):
 *  - the test secret `1x0000...AA` accepts ANY non-empty token, so "an invalid/forged token is rejected by Cloudflare"
 *    (TOKEN_INVALID from siteverify) cannot be shown end to end; we only prove empty/missing/oversized tokens are refused;
 *  - the widget's test site key always returns the same dummy token (`XXXX.DUMMY.TOKEN.XXXX`), so single use / reuse
 *    (TOKEN_REUSED, `timeout-or-duplicate`) cannot be provoked: that needs the secret `3x0000...AA`, which is a server
 *    configuration, not a runtime switch. The reuse test below therefore documents what the guard does with the same dummy
 *    token twice (it passes through) and the refusal reasons are covered by the API unit tests (apps/api security specs);
 *  - a real interactive challenge for suspicious clients, and Cloudflare being unreachable from the server (fail closed,
 *    VERIFICATION_UNAVAILABLE), are not reproducible against the test keys.
 * Everything else (missing header/pass, forged and expired pass, public routes, socket handshake, UI failure screen,
 * recovery, renewal) runs against the real stack.
 */
const clockReader = new ClockControl();
const GENERIC = 'We could not confirm you are human. Try again.';

/** Raw GET without any cookie. */
const bareGet = (path: string, cookie?: string) => fetch(API_URL + path, { headers: cookie ? { cookie } : {} });
const reasonOf = async (res: Response) => (await res.json()).data?.reason as string | undefined;

test.describe('UC27 normal flow: invisible, nothing to click (BR-SEC-02)', () => {
  const pages: [string, string][] = [
    [ROUTES.home, TID.page.home],
    [ROUTES.showcase, TID.page.showcase],
    [ROUTES.login, TID.page.signIn],
    [ROUTES.register, TID.page.signUp],
    [ROUTES.verificationFailed, TID.page.verificationFailed],
  ];

  for (const [path, marker] of pages) {
    test(`${path} loads with no visible Turnstile widget, iframe, checkbox or challenge`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByTestId(marker)).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await expect(page.locator(TURNSTILE_VISIBLE_IFRAME)).toHaveCount(0);
      await expect(page.locator('.cf-turnstile:visible')).toHaveCount(0);
      await expect(page.getByRole('checkbox')).toHaveCount(0);
      await expect(page.getByText(/verify you are human|verifique que você é humano|i am human/i)).toHaveCount(0);
      // whatever Turnstile injected lives off-screen and takes no space
      const boxes = await page.locator('[data-turnstile-container], iframe[src*="challenges.cloudflare.com"]').evaluateAll((els) =>
        els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
      for (const b of boxes) expect(b.x + b.w <= 0 || b.w * b.h === 0, JSON.stringify(b)).toBe(true);
    });
  }

  test('a lot room and its audit page load for a visitor with no challenge either', async ({ page, auctioneer }) => {
    const lot = await createLot({ seller: auctioneer.user, clock: clockReader });
    await page.goto(ROUTES.lot(lot.id));
    await expect(page.getByTestId(TID.page.room)).toBeVisible();
    await expect(page.locator(TURNSTILE_VISIBLE_IFRAME)).toHaveCount(0);
    await page.goto(ROUTES.audit(lot.id));
    await expect(page.getByTestId(TID.page.audit)).toBeVisible();
    await expect(page.locator(TURNSTILE_VISIBLE_IFRAME)).toHaveCount(0);
    await expect(page.getByTestId(TID.page.verificationFailed)).toHaveCount(0);
  });

  test('the browser obtains the read pass by itself: an httpOnly ts_pass cookie valid for about 4 minutes, not readable by scripts', async ({ page, context }) => {
    await page.goto(ROUTES.showcase);
    await expect(page.getByTestId(TID.page.showcase)).toBeVisible();
    await expect.poll(async () => (await context.cookies()).some((c) => c.name === TURNSTILE_PASS_COOKIE)).toBe(true);
    const cookie = (await context.cookies()).find((c) => c.name === TURNSTILE_PASS_COOKIE)!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Lax');
    const ttl = cookie.expires - Date.now() / 1000;
    expect(ttl).toBeGreaterThan(RULES.TURNSTILE_PASS_TTL_MS / 1000 - 30);
    expect(ttl).toBeLessThanOrEqual(RULES.TURNSTILE_PASS_TTL_MS / 1000 + 5);
    expect(await page.evaluate(() => document.cookie)).not.toContain(TURNSTILE_PASS_COOKIE);
  });

  test('every write the UI makes carries a Turnstile token header; reads carry no header but the pass cookie', async ({ page }) => {
    const writes: { url: string; token: string | undefined }[] = [];
    const reads: { url: string; token: string | undefined }[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (!u.pathname.startsWith('/api/') || u.pathname === API.turnstileVerify) return;
      (r.method() === 'GET' ? reads : writes).push({ url: u.pathname, token: r.headers()[TURNSTILE_HEADER] });
    });
    await openSignUp(page);
    await fillSignUp(page, { role: 'bidder', displayName: 'Token Writer', email: `ts-${Date.now().toString(36)}@example.test`, password: 'secure-pass-1' });
    await expect(page.getByTestId(TID.layout.userMenu)).toBeVisible();

    const register = writes.find((w) => w.url === API.authRegister);
    expect(register?.token, 'sign-up write must carry the header').toBeTruthy();
    expect(writes.every((w) => !!w.token), JSON.stringify(writes)).toBe(true);
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((r) => r.token === undefined)).toBe(true);
  });

  test('the first visit never shows the verification-failed screen (the pass is obtained before the first read)', async ({ page }) => {
    const refused: string[] = [];
    page.on('response', (r) => { if (r.status() === 403 && r.url().includes('/api/')) refused.push(r.url()); });
    await page.goto(ROUTES.showcase);
    await expect(page.locator('[data-testid="auctions-lot-card"]').first()).toBeVisible();
    await expect(page.getByTestId(TID.page.verificationFailed)).toHaveCount(0);
    expect(refused).toEqual([]);
  });
});

test.describe('UC27 API: writes need a fresh token header (BR-SEC-04/06)', () => {
  test('a write without the header is refused with 403 TURNSTILE_FAILED (reason TOKEN_MISSING) and nothing happens', async ({ visitorApi, db }) => {
    const email = `no-token-${Date.now().toString(36)}@example.test`;
    const res = await visitorApi.post(API.authRegister, { displayName: 'No Token', email, password: 'secure-pass-1', role: 'bidder' }, { token: false });
    expect(res.status).toBe(403);
    expect(errorCode(res)).toBe('TURNSTILE_FAILED');
    expect(res.body.data.reason).toBe('TOKEN_MISSING');
    expect(await db.userByEmail(email)).toBeNull();
  });

  test('an empty token and an oversized token are refused too', async ({ visitorApi }) => {
    const body = { email: 'x@example.test', password: 'whatever-1' };
    const empty = await visitorApi.post(API.authLogin, body, { token: '' });
    expect([empty.status, errorCode(empty)]).toEqual([403, 'TURNSTILE_FAILED']);
    const huge = await visitorApi.post(API.authLogin, body, { token: 'A'.repeat(3000) });
    expect([huge.status, errorCode(huge)]).toEqual([403, 'TURNSTILE_FAILED']);
    expect(huge.body.data.reason).toBe('TOKEN_INVALID');
  });

  test('the check comes BEFORE authentication and validation: a signed-in deposit without a token is refused and the balance is unchanged', async ({ bidderA }) => {
    const api = bidderA.user.api;
    const before = await api.getJson<{ totalCents: number }>(API.wallet);
    const res = await api.post(API.walletDeposit, { amountCents: 5_000, idempotencyKey: `ts-${Date.now()}-abcdef` }, { token: false });
    expect([res.status, errorCode(res)]).toEqual([403, 'TURNSTILE_FAILED']);
    expect((await api.getJson<{ totalCents: number }>(API.wallet)).totalCents).toBe(before.totalCents);
    // with the token the very same request works
    const ok = await api.post(API.walletDeposit, { amountCents: 5_000, idempotencyKey: `ts-${Date.now()}-ghijkl` });
    expect(ok.ok).toBe(true);
  });

  test('a visitor writing to a private route without a token gets TURNSTILE_FAILED, not AUTH_REQUIRED (nothing is revealed)', async ({ visitorApi }) => {
    const res = await visitorApi.post(API.lots, {}, { token: false });
    expect(errorCode(res)).toBe('TURNSTILE_FAILED');
  });

  test('every write route of the API is guarded, whatever the body (the API has no PUT/PATCH/DELETE routes: those never reach a handler)', async () => {
    const lotId = '00000000-0000-4000-8000-000000000000';
    const writes = [API.authRegister, API.authLogin, API.authLogout, API.walletDeposit, API.lots, API.lotCancel(lotId), API.lotBids(lotId)];
    for (const path of writes) {
      const res = await fetch(API_URL + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      expect(res.status, path).toBe(403);
      expect((await res.json()).code, path).toBe('TURNSTILE_FAILED');
    }
  });

  test('reuse: the Cloudflare TEST secret accepts the same dummy token again, so the guard lets it through (limitation, see header)', async ({ visitorApi }) => {
    const body = { email: `ghost-${Date.now()}@example.test`, password: 'whatever-1' };
    const first = await visitorApi.post(API.authLogin, body, { token: TURNSTILE_TEST_TOKEN });
    const second = await visitorApi.post(API.authLogin, body, { token: TURNSTILE_TEST_TOKEN });
    // both reach the business layer (INVALID_CREDENTIALS), proving the guard ran and delegated to siteverify each time
    expect(errorCode(first)).toBe('INVALID_CREDENTIALS');
    expect(errorCode(second)).toBe('INVALID_CREDENTIALS');
    // the guard verifies EVERY write with Cloudflare (success is never cached): a missing token right after is still refused
    expect(errorCode(await visitorApi.post(API.authLogin, body, { token: false }))).toBe('TURNSTILE_FAILED');
  });

  test('refusals are generic (BR-SEC-09): same public message whatever the reason, the reason is only a machine code', async ({ visitorApi }) => {
    const noToken = await visitorApi.post(API.authLogin, { email: 'a@b.test', password: 'x' }, { token: false });
    const noPass = await bareGet(API.lots);
    const garbagePass = await bareGet(API.lots, `${TURNSTILE_PASS_COOKIE}=garbage`);
    const bodies = [noToken.body, await noPass.json(), await garbagePass.json()];
    for (const b of bodies) {
      expect(b.code).toBe('TURNSTILE_FAILED');
      expect(b.message).toBe(GENERIC);
    }
    expect(bodies.map((b) => b.data.reason)).toEqual(['TOKEN_MISSING', 'PASS_MISSING', 'PASS_INVALID']);
  });
});

test.describe('UC27 API: reads need the read pass (BR-SEC-05)', () => {
  test('a read with no pass cookie is refused with 403 TURNSTILE_FAILED (PASS_MISSING)', async () => {
    const res = await bareGet(API.lots);
    expect(res.status).toBe(403);
    expect(await reasonOf(res)).toBe('PASS_MISSING');
  });

  test('public routes ALSO need the pass: showcase, lot room, audit, receipt, time, roles, me', async ({ auctioneer }) => {
    const lot = await createLot({ seller: auctioneer.user, clock: clockReader });
    const paths = [API.lots, API.lot(lot.id), API.lotAudit(lot.id), API.receipt('NO-SUCH-RECEIPT-CODE'), API.time, API.roles, API.authMe];
    const pass = new ApiClient();
    await pass.ensureReadPass();
    const cookie = `${TURNSTILE_PASS_COOKIE}=${pass.cookie(TURNSTILE_PASS_COOKIE)}`;
    for (const path of paths) {
      const without = await bareGet(path);
      expect(without.status, `${path} without pass`).toBe(403);
      expect(await reasonOf(without), path).toBe('PASS_MISSING');
      const withPass = await bareGet(path, cookie);
      expect(withPass.status, `${path} with pass`).not.toBe(403);
    }
    // the receipt lookup really reaches its own logic once the pass is there
    expect((await bareGet(API.receipt('NO-SUCH-RECEIPT-CODE'), cookie)).status).toBe(404);
  });

  test('private reads need the pass as well as the session', async ({ bidderA }) => {
    const session = bidderA.user.api.cookie('session');
    const res = await bareGet(API.wallet, `session=${session}`);
    expect(res.status).toBe(403);
    expect(await reasonOf(res)).toBe('PASS_MISSING');
  });

  test('a forged pass is refused: tampered signature, tampered expiry, wrong shape', async () => {
    const api = new ApiClient();
    await api.ensureReadPass();
    const [exp, sig] = api.cookie(TURNSTILE_PASS_COOKIE)!.split('.');
    const forged = [
      `${exp}.${sig!.slice(0, -2)}xx`, // bad signature
      `${Number(exp) + 3_600_000}.${sig}`, // extended expiry, signature no longer matches
      'not-a-pass',
      `${exp}.${sig}.extra`,
      '.',
    ];
    for (const value of forged) {
      const res = await bareGet(API.lots, `${TURNSTILE_PASS_COOKIE}=${value}`);
      expect(res.status, value).toBe(403);
      expect(await reasonOf(res), value).toBe('PASS_INVALID');
    }
    expect((await bareGet(API.lots, `${TURNSTILE_PASS_COOKIE}=${api.cookie(TURNSTILE_PASS_COOKIE)}`)).status).toBe(200);
  });

  test('POST /turnstile/verify: a token yields 204 and an httpOnly 4-minute cookie; an empty token is a validation error', async () => {
    const ok = await fetch(API_URL + API.turnstileVerify, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: TURNSTILE_TEST_TOKEN }) });
    expect(ok.status).toBe(204);
    const setCookie = ok.headers.getSetCookie().find((c) => c.startsWith(`${TURNSTILE_PASS_COOKIE}=`))!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(new RegExp(`Max-Age=${RULES.TURNSTILE_PASS_TTL_MS / 1000}`, 'i'));

    const empty = await fetch(API_URL + API.turnstileVerify, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: '' }) });
    expect(empty.status).toBe(400);
    const missing = await fetch(API_URL + API.turnstileVerify, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(missing.status).toBe(400);
  });

  test('the only exemptions are the health check and the verify endpoint (and /api/test/* in test mode)', async () => {
    expect((await bareGet('/api/health')).status).toBe(200);
    expect((await bareGet('/api/health/')).status).toBe(200);
    expect((await bareGet('/api/lots?x=/api/health')).status).toBe(403); // a query string cannot smuggle an exempt path
  });

  test('the pass expires after 4 minutes of SERVER time (PASS_EXPIRED) and a new one works', async ({ clock }) => {
    const api = new ApiClient();
    await api.ensureReadPass();
    const cookie = `${TURNSTILE_PASS_COOKIE}=${api.cookie(TURNSTILE_PASS_COOKIE)}`;
    expect((await bareGet(API.time, cookie)).status).toBe(200);

    await clock.advance(RULES.TURNSTILE_PASS_TTL_MS - 5_000);
    expect((await bareGet(API.time, cookie)).status).toBe(200); // still inside the window
    await clock.advance(10_000);
    const expired = await bareGet(API.time, cookie);
    expect(expired.status).toBe(403);
    expect(await reasonOf(expired)).toBe('PASS_EXPIRED');

    const fresh = new ApiClient();
    await fresh.ensureReadPass();
    expect((await bareGet(API.time, `${TURNSTILE_PASS_COOKIE}=${fresh.cookie(TURNSTILE_PASS_COOKIE)}`)).status).toBe(200);
  });
});

test.describe('UC27 realtime handshake needs the pass too (BR-SEC-05)', () => {
  const handshake = (cookie: string) =>
    new Promise<{ connected: boolean; error?: { code?: string; data?: { reason?: string } } }>((resolve) => {
      const socket = io(API_URL, { path: '/socket.io', transports: ['websocket'], extraHeaders: { cookie }, reconnection: false, timeout: 8_000 });
      socket.on('connect', () => { socket.close(); resolve({ connected: true }); });
      socket.on('connect_error', (e: Error & { data?: { code?: string; data?: { reason?: string } } }) => { socket.close(); resolve({ connected: false, error: e.data }); });
    });

  test('session + pass connects; session without a pass is refused with TURNSTILE_FAILED', async () => {
    const user = await createUser({ role: 'bidder' });
    await user.api.ensureReadPass();
    const session = `session=${user.api.cookie('session')}`;
    const pass = `${TURNSTILE_PASS_COOKIE}=${user.api.cookie(TURNSTILE_PASS_COOKIE)}`;

    expect((await handshake(`${session}; ${pass}`)).connected).toBe(true);
    const refused = await handshake(session);
    expect(refused.connected).toBe(false);
    expect(refused.error?.code).toBe('TURNSTILE_FAILED');
    const forged = await handshake(`${session}; ${TURNSTILE_PASS_COOKIE}=1.forged`);
    expect(forged.error?.code).toBe('TURNSTILE_FAILED');
  });
});

test.describe('UC27 failure screen and recovery in the browser (BR-SEC-06)', () => {
  test('when the read pass disappears, the next read shows the verification-failed page; "Try again" recovers', async ({ page, context }) => {
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.page.home)).toBeVisible();
    await expect.poll(async () => (await context.cookies()).some((c) => c.name === TURNSTILE_PASS_COOKIE)).toBe(true);

    await context.clearCookies({ name: TURNSTILE_PASS_COOKIE });
    // client-side navigation to a query that is not cached -> GET /api/lots without a pass
    await page.getByTestId(TID.layout.search).fill('zz-not-cached');
    await page.getByTestId(TID.layout.search).press('Enter');

    const failed = page.getByTestId(TID.page.verificationFailed);
    await expect(failed).toBeVisible();
    await expect(page).toHaveURL(ROUTES.verificationFailed);
    await expect(failed).toContainText('We could not confirm you are human');
    await expect(page.getByTestId(TID.security.reasonCode)).toContainText('TURNSTILE_FAILED');
    await expect(page.getByTestId(TID.security.back)).toBeVisible();
    await expect(page.getByTestId(TID.page.showcase)).toHaveCount(0);

    await page.getByTestId(TID.security.retry).click();
    await expect(page).toHaveURL(ROUTES.home);
    await expect(page.getByTestId(TID.page.home)).toBeVisible();
    expect((await context.cookies()).some((c) => c.name === TURNSTILE_PASS_COOKIE)).toBe(true);
    // and the app works again
    await page.getByTestId(`${TID.layout.navPrefix}auctions`).click();
    await expect(page.locator('[data-testid="auctions-lot-card"]').first()).toBeVisible();
  });

  test('if the retry is refused too, the page says so and stays; a later retry succeeds', async ({ page }) => {
    await page.goto(ROUTES.verificationFailed);
    let refuse = true;
    await page.route((url) => url.pathname === API.turnstileVerify, (route) =>
      refuse ? route.fulfill({ status: 403, json: { code: 'TURNSTILE_FAILED', message: GENERIC, data: { reason: 'TOKEN_INVALID' } } }) : route.continue());
    await page.getByTestId(TID.security.retry).click();
    await expect(page.getByTestId(TID.security.stillFailing)).toContainText(GENERIC);
    await expect(page).toHaveURL(ROUTES.verificationFailed);

    refuse = false;
    await page.getByTestId(TID.security.retry).click();
    await expect(page).toHaveURL(ROUTES.home);
    await expect(page.getByTestId(TID.security.stillFailing)).toHaveCount(0);
  });

  test('a write refused with TURNSTILE_FAILED sends the user to the failure page and nothing was changed', async ({ page, newActor, db }) => {
    const { user } = await newActor({ role: 'bidder', signedIn: false });
    await openSignIn(page);
    await page.route((url) => url.pathname === API.authLogin, (route) =>
      route.fulfill({ status: 403, json: { code: 'TURNSTILE_FAILED', message: GENERIC, data: { reason: 'TOKEN_REUSED' } } }));
    await fillSignIn(page, user.email, user.password);
    await expect(page.getByTestId(TID.page.verificationFailed)).toBeVisible();
    await expect(page.getByTestId(TID.layout.userMenu)).toHaveCount(0);
    expect(await db.userByEmail(user.email)).not.toBeNull();
  });

  test('Cloudflare script blocked or unreachable from the browser: the app fails closed with the failure page, not a hang', async ({ page }) => {
    await page.route(/challenges\.cloudflare\.com/, (route) => route.abort());
    await page.goto(ROUTES.showcase);
    await expect(page.getByTestId(TID.page.verificationFailed)).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId(TID.security.retry)).toBeVisible();
    await expect(page.getByTestId('auctions-lot-card')).toHaveCount(0);
  });

  test('an expired pass (server clock past 4 minutes) is met by the failure page on the next poll, and Retry recovers', async ({ page, clock }) => {
    await page.goto(ROUTES.showcase);
    await expect(page.locator('[data-testid="auctions-lot-card"]').first()).toBeVisible();
    await clock.advance(RULES.TURNSTILE_PASS_TTL_MS + 10_000); // no cookie renewal on purpose
    await expect(page.getByTestId(TID.page.verificationFailed)).toBeVisible({ timeout: RULES.SHOWCASE_POLL_MS * 2 });
    await page.getByTestId(TID.security.retry).click();
    await expect(page.getByTestId(TID.page.home)).toBeVisible();
  });

  test('automatic renewal: the page asks for a new read pass before the old one expires (no user action)', async ({ page }) => {
    await page.clock.install();
    const verifies: number[] = [];
    page.on('request', (r) => { if (r.url().endsWith(API.turnstileVerify)) verifies.push(Date.now()); });
    await page.goto(ROUTES.showcase);
    await expect(page.locator('[data-testid="auctions-lot-card"]').first()).toBeVisible();
    expect(verifies.length).toBeGreaterThanOrEqual(1);
    const first = verifies.length;

    await page.clock.fastForward(RULES.TURNSTILE_PASS_TTL_MS - 20_000); // renewal runs at TTL - 30 s
    await expect.poll(() => verifies.length, { timeout: 15_000 }).toBeGreaterThan(first);
    await expect(page.getByTestId(TID.page.verificationFailed)).toHaveCount(0);
  });
});
