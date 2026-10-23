import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { API, SESSION_COOKIE, TURNSTILE_PASS_COOKIE, type LotRoom } from '@leiloes/shared';
import { ApiClient } from '../support/api';
import { ClockControl } from '../support/clock';
import { TestDb } from '../support/db';
import { WEB_URL } from '../support/env';
import { createLot, getLot, leaveRemaining, placeBid, MINUTE } from '../support/scenarios';
import { Recorder } from './lib/recorder';
import { Stage } from './lib/stage';

/**
 * The presentation film (docs/delivery/presentation-video.md). Records every scene as its own clip (CDP screencast, 1080p)
 * against a private stack (E2E_API_PORT=3221 E2E_WEB_PORT=5221 E2E_DB_NAME=leiloes_e2e_promo). `npm run promo:render` stitches them.
 * Scene names/order live in render.mjs. Business actions that a person would not do (the rival bidder, the clock, the database
 * tampering) are driven through the API and the test helpers, exactly like the E2E suite does.
 */
const CARDS = pathToFileURL(path.join(__dirname, 'cards', 'cards.html')).href;
const ANCIENT_TOMB = 'd34b1faa-8a1c-4bdd-9cf3-8b51c018f353'; // real Scryfall id (Vintage Masters), not used by the seed
const DEMO_PASSWORD = 'Demo@12345';
const T = (id: string) => `[data-testid="${id}"]`;

const rec = new Recorder();
const clock = new ClockControl();

async function scene(page: Page, name: string, body: () => Promise<void>) {
  await rec.start(page, name);
  try { await body(); } finally { await rec.stop(); }
}

/** Intro / montage / outro: an animated HTML card recorded like any other scene. */
async function card(browser: import('@playwright/test').Browser, name: string, hash: string, holdMs: number) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  await page.goto(`${CARDS}#${hash}`);
  await page.evaluate(() => (document as any).fonts.ready);
  await page.waitForTimeout(500);
  await scene(page, name, async () => {
    await page.waitForTimeout(150);
    await page.evaluate(() => (window as any).__go());
    await page.waitForTimeout(holdMs);
  });
  await context.close();
}

function cookiesFor(api: ApiClient) {
  return [SESSION_COOKIE, TURNSTILE_PASS_COOKIE].flatMap((name) => {
    const value = api.cookie(name);
    return value ? [{ name, value, url: WEB_URL, httpOnly: true, sameSite: 'Lax' as const }] : [];
  });
}

/** After the clock jumps the 4-minute read pass of every browser is stale: give each a fresh one (as the E2E suite does). */
async function refreshPass(...contexts: BrowserContext[]) {
  const api = new ApiClient();
  await api.ensureReadPass();
  const value = api.cookie(TURNSTILE_PASS_COOKIE);
  if (value) for (const c of contexts) await c.addCookies([{ name: TURNSTILE_PASS_COOKIE, value, url: WEB_URL, httpOnly: true, sameSite: 'Lax' }]);
}

const viewer = (page: Page) => page.getByTestId('auctions-viewer-status');

test('record the presentation film', async ({ browser }) => {
  // ------------------------------------------------------------------ stage set-up (not filmed)
  console.log('[promo] reset');
  await clock.resetAll();
  await clock.reset();
  const db = new TestDb();
  const seller = new ApiClient(); await seller.login('auctioneer@demo.test', DEMO_PASSWORD);
  const marina = new ApiClient(); await marina.login('bidder1@demo.test', DEMO_PASSWORD);
  const rafael = new ApiClient(); await rafael.login('bidder2@demo.test', DEMO_PASSWORD);
  const sellerU: any = { api: seller }, marinaU: any = { api: marina }, rafaelU: any = { api: rafael };

  const mk = async (viewport = { width: 1280, height: 720 }) => browser.newContext({ viewport, deviceScaleFactor: 1.5, locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'] });
  const visitorCtx = await mk();
  const heroCtx = await mk();
  const sellerCtx = await mk();
  await sellerCtx.addCookies(cookiesFor(seller));
  const V = await Stage.install(await visitorCtx.newPage());
  const H = await Stage.install(await heroCtx.newPage());
  const S = await Stage.install(await sellerCtx.newPage());

  console.log('[promo] contexts ready');
  // warm the dev server (lazy chunks) and Scryfall images so no filmed page waits on a cold compile
  const warm = await Stage.install(await (await mk()).newPage());
  for (const p of ['/', '/auctions', '/sign-up', '/sign-in']) await warm.goto(WEB_URL + p);
  await sellerCtx.newPage().then(async (p) => { for (const r of ['/seller', '/seller/items', '/seller/lots/new', '/seller/lots/new/review']) { await p.goto(WEB_URL + r, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500); } await p.close(); });
  console.log('[promo] warmed routes');
  const richLot = (await db.query<{ id: string }>(`SELECT l.id FROM lots l JOIN bids b ON b."lotId" = l.id WHERE l."closedAt" IS NULL AND l."cancelledAt" IS NULL AND l."endsAt" > now() GROUP BY l.id ORDER BY count(*) DESC LIMIT 1`))[0].id;
  await warm.goto(`${WEB_URL}/lots/${richLot}`);
  await warm.goto(`${WEB_URL}/lots/${richLot}/audit`);

  console.log('[promo] warm done');
  // ------------------------------------------------------------------ 00 intro
  await card(browser, '00-intro', 'intro', 5200);

  // ------------------------------------------------------------------ 01 public showcase (visitor)
  await V.goto(WEB_URL + '/');
  await expect(V.page.getByTestId('auctions-lot-card').first()).toBeVisible();
  await V.wait(600);
  await scene(V.page, '01-showcase', async () => {
    await V.caption({ kicker: 'Public showcase', title: 'Browse live, scheduled and ended lots', sub: 'No account needed. Every countdown follows the server clock.' });
    await V.glideTo(1010, 420, 1400);
    await V.wait(1850);
    await V.hideCaption();
    await V.scrollBy(520, 2200);
    await V.wait(900);
    await V.scrollBy(560, 2200);
    await V.caption({ kicker: 'Scheduled and ended', title: 'Lots change state by themselves', sub: 'Scheduled lots open on time, ended lots show who won.', pos: 'br' });
    await V.wait(2000);
    await V.hideCaption();
    await V.scrollBy(620, 2200);
    await V.wait(700);
    await V.scrollTo(0, 2000);
    await V.click(V.page.getByTestId('layout-nav-auctions'));
    await expect(V.page.getByTestId('auctions-lot-card').first()).toBeVisible();
    await V.wait(900);
    await V.click(V.page.getByTestId('auctions-showcase-tab-scheduled'));
    await V.wait(950);
    await V.click(V.page.getByTestId('auctions-showcase-tab-ended'));
    await V.wait(950);
    await V.click(V.page.getByTestId('auctions-showcase-tab-live'));
    await V.wait(700);
  });

  // ------------------------------------------------------------------ 02 sign up + deposit (hero bidder)
  await H.goto(WEB_URL + '/');
  await expect(H.page.getByTestId('auctions-lot-card').first()).toBeVisible();
  await scene(H.page, '02-signup-wallet', async () => {
    await H.caption({ kicker: 'Bidder journey', title: 'Create an account in seconds', sub: 'Roles are chosen at sign-up; permissions come from the database.' });
    await H.click(H.page.getByTestId('layout-sign-up'));
    await expect(H.page.getByTestId('page-sign-up')).toBeVisible();
    await H.wait(850);
    await H.hideCaption();
    await H.click(H.page.getByTestId('auth-role-bidder'));
    await H.type(H.page.getByTestId('auth-display-name'), 'Camila Rocha');
    await H.type(H.page.getByTestId('auth-email'), 'camila.rocha@example.com');
    await H.type(H.page.getByTestId('auth-password'), 'secure-pass-1', { delay: 40 });
    await H.click(H.page.getByTestId('auth-submit'), { settleMs: 800 });
    await expect(H.page.getByTestId('layout-user-menu')).toBeVisible({ timeout: 20_000 });
    await H.wait(900);
    await H.click(H.page.getByTestId('layout-nav-wallet'));
    await expect(H.page.getByTestId('payments-total-value')).toBeVisible();
    await H.caption({ kicker: 'Simulated wallet', title: 'Deposit balance, bid with confidence', sub: 'Total, committed and available balances. No real money moves.', pos: 'br' });
    await H.wait(1600);
    await H.type(H.page.getByTestId('payments-deposit-input'), '5000', { delay: 85 });
    await H.click(H.page.getByTestId('payments-deposit-submit'), { settleMs: 300 });
    await expect(H.page.getByTestId('payments-total-value')).toHaveAttribute('data-cents', '500000', { timeout: 20_000 });
    await H.hideCaption();
    await H.ring('[data-testid="payments-total-value"]', 22);
    await H.wait(1300);
    await H.hideRing();
    await H.scrollBy(380, 1600);
    await H.wait(1000);
    await H.scrollTo(0, 1200);
    await H.wait(400);
  });

  // ------------------------------------------------------------------ 03 live room: bid, outbid, win back, anti-sniping
  const lot: LotRoom = await createLot({ seller: sellerU, clock, sourceItemId: ANCIENT_TOMB, startingBidCents: 50_000, minIncrementCents: 5_000, durationMs: 10 * MINUTE });
  await placeBid(rafaelU, lot.id, 50_000);
  await placeBid(marinaU, lot.id, 55_000);
  console.log('[promo] hero lot', lot.id);
  await scene(H.page, '03-live-room', async () => {
    await H.click(H.page.getByTestId('layout-nav-auctions'));
    const link = H.page.locator(`${T('auctions-lot-card')}[data-lot-id="${lot.id}"]`).getByTestId('auctions-lot-card-link').first();
    await expect(link).toBeVisible();
    await H.wait(700);
    await H.click(link);
    await expect(H.page.getByTestId('auctions-room-title')).toBeVisible();
    await H.settle(300);
    await H.scrollTo(150, 1200);
    await H.caption({ kicker: 'Live lot room', title: 'Price, minimum and a synced timer', pos: 'bl' });
    await H.ring(T('auctions-price-current'), 14);
    await H.wait(1750);
    await H.hideRing();
    await H.ring(T('auctions-room-timer'), 10);
    await H.wait(1300);
    await H.hideRing();
    await H.hideCaption();
    await H.type(H.page.getByTestId('auctions-bid-input'), '600', { delay: 90 });
    await H.click(H.page.getByTestId('auctions-bid-submit'), { settleMs: 200 });
    await expect(viewer(H.page)).toHaveAttribute('data-status', 'LEADING', { timeout: 20_000 });
    await H.caption({ kicker: 'You are leading', title: 'Your bid is committed from your balance', sub: 'Funds are locked atomically; every bid is recorded in the history.', pos: 'bl' });
    await H.wait(2150);
    await H.hideCaption();
    // a rival outbids in realtime
    await placeBid(rafaelU, lot.id, 65_000);
    await expect(viewer(H.page)).toHaveAttribute('data-status', 'OUTBID', { timeout: 20_000 });
    await H.caption({ kicker: 'Realtime', title: 'Outbid by another bidder, instantly', sub: 'Pushed over Socket.IO: no refresh. Your funds are released.', pos: 'bl' });
    await H.wait(2450);
    await H.hideCaption();
    await H.type(H.page.getByTestId('auctions-bid-input'), '700', { delay: 90 });
    await H.click(H.page.getByTestId('auctions-bid-submit'), { settleMs: 200 });
    await expect(viewer(H.page)).toHaveAttribute('data-status', 'LEADING', { timeout: 20_000 });
    await H.wait(1000);
    // history
    await H.scrollBy(520, 1800);
    await H.ring(T('auctions-bid-history-section'), 8);
    await H.caption({ kicker: 'Transparent history', title: 'Pseudonymous bidders, you are "You"', pos: 'tr' });
    await H.wait(2150);
    await H.hideRing();
    await H.hideCaption();
    await H.scrollTo(150, 1500);
    // anti-sniping: move the demo clock into the last two minutes, then bids extend the lot
    await H.caption({ kicker: 'Anti-sniping', title: 'Bids in the last 2 minutes extend the lot', sub: 'The test clock jumps to the final minutes for this demo.', pos: 'bl' });
    const fresh = await getLot(sellerU, lot.id);
    await leaveRemaining(clock, fresh, 100_000);
    await refreshPass(heroCtx, visitorCtx, sellerCtx);
    await H.wait(900);
    await placeBid(rafaelU, lot.id, 75_000);
    await expect(H.page.getByTestId('auctions-room-extension-badge')).toBeVisible({ timeout: 20_000 });
    await H.ring(T('auctions-room-extension-badge'), 10);
    await H.wait(2300);
    await H.hideRing();
    await H.hideCaption();
    await H.type(H.page.getByTestId('auctions-bid-input'), '800', { delay: 90 });
    await H.click(H.page.getByTestId('auctions-bid-submit'), { settleMs: 200 });
    await expect(viewer(H.page)).toHaveAttribute('data-status', 'LEADING', { timeout: 20_000 });
    await H.ring(T('auctions-room-timer'), 10);
    await H.wait(1850);
    await H.hideRing();
  });

  // ------------------------------------------------------------------ 04 auctioneer: search Scryfall, schedule a lot, panel
  await S.goto(WEB_URL + '/seller');
  await expect(S.page.getByTestId('auctions-seller-stats')).toBeVisible();
  await scene(S.page, '04-auctioneer', async () => {
    await S.caption({ kicker: 'Auctioneer side', title: 'A panel with your lots and earnings', pos: 'bl' });
    await S.ring(T('auctions-seller-stats'), 10);
    await S.wait(2150);
    await S.hideRing();
    await S.hideCaption();
    await S.click(S.page.getByTestId('auctions-seller-new-lot'));
    await expect(S.page.getByTestId('catalog-search-input')).toBeVisible();
    await S.caption({ kicker: 'Catalog', title: 'Search real items from the Scryfall API', sub: 'The lot keeps a full copy, so it survives if the provider goes down.', pos: 'bl' });
    await S.type(S.page.getByTestId('catalog-search-input'), 'bayou set:vma', { delay: 75 });
    const choose = S.page.getByTestId('catalog-item-choose').first();
    await expect(choose).toBeVisible({ timeout: 25_000 });
    await S.settle(500);
    await S.wait(1300);
    await S.hideCaption();
    await S.click(choose);
    await expect(S.page.getByTestId('auctions-new-lot-form')).toBeVisible();
    await S.settle(200);
    await S.type(S.page.getByTestId('auctions-new-lot-starting-bid'), '250', { delay: 75 });
    await S.type(S.page.getByTestId('auctions-new-lot-min-increment'), '25', { delay: 75 });
    await S.caption({ kicker: 'Scheduling', title: 'Start now or schedule the opening', sub: 'Times carry an explicit time zone.', pos: 'bl' });
    await S.click(S.page.getByTestId('auctions-new-lot-start-scheduled'));
    await S.wait(1450);
    await S.hideCaption();
    await S.click(S.page.getByTestId('auctions-new-lot-submit'));
    await expect(S.page.getByTestId('auctions-review-summary')).toBeVisible({ timeout: 20_000 });
    await S.wait(1300);
    await S.click(S.page.getByTestId('auctions-review-publish'), { settleMs: 300 });
    await expect(S.page.getByTestId('page-seller-panel')).toBeVisible({ timeout: 25_000 });
    await S.wait(900);
    await S.click(S.page.getByTestId('auctions-seller-tab-scheduled'));
    await S.caption({ kicker: 'Published', title: 'The new lot is scheduled and listed', pos: 'bl' });
    await S.wait(2000);
    await S.hideCaption();
  });

  // ------------------------------------------------------------------ 05 settlement: you won + receipt
  {
    const cur = await getLot(sellerU, lot.id);
    await leaveRemaining(clock, cur, 13_000);
    await refreshPass(heroCtx, visitorCtx, sellerCtx);
    await H.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(viewer(H.page)).toHaveAttribute('data-status', 'LEADING', { timeout: 20_000 });
    await H.settle(200);
  }
  await scene(H.page, '05-settlement', async () => {
    await H.caption({ kicker: 'Settlement', title: 'The timer runs out and the lot closes on time', pos: 'bl' });
    await H.ring(T('auctions-room-timer'), 10);
    await H.page.waitForFunction(() => { const el = document.querySelector('[data-testid="auctions-room-timer"]'); return !!el && Number(el.getAttribute('data-remaining-ms')) <= 0; }, undefined, { timeout: 30_000 });
    await H.hideCaption();
    await expect.poll(async () => { await clock.runCloser(); return H.page.getByTestId('auctions-result-panel').isVisible(); }, { intervals: [400], timeout: 20_000 }).toBe(true);
    await H.hideRing();
    await H.ring(T('auctions-result-panel'), 12);
    await H.caption({ kicker: 'You won', title: 'Winner debited, auctioneer credited, receipt issued', sub: 'All in one atomic transaction.', pos: 'bl' });
    await H.wait(2600);
    await H.hideRing();
    await H.hideCaption();
    await H.click(H.page.getByTestId('auctions-result-receipt-link'));
    await expect(H.page.getByTestId('auctions-receipt')).toBeVisible({ timeout: 20_000 });
    await H.scrollTo(0, 700);
    await H.settle(300);
    await H.caption({ kicker: 'Shareable receipt', title: 'A public link with an unguessable code', sub: 'Pseudonymous: it never exposes names or e-mails.', pos: 'br' });
    await H.wait(1600);
    await H.click(H.page.getByTestId('auctions-receipt-copy'));
    await H.wait(1750);
    await H.hideCaption();
  });

  // ------------------------------------------------------------------ 06 audit intact, tamper, audit tampered (visitor)
  await V.goto(`${WEB_URL}/lots/${lot.id}/audit`);
  await expect(V.page.getByTestId('audit-seal')).toHaveAttribute('data-status', 'INTACT');
  await scene(V.page, '06-audit', async () => {
    await V.scrollTo(220, 900);
    await V.caption({ kicker: 'Public audit', title: 'Anyone can verify a lot, no login', sub: 'Every bid is chained: hash = HMAC(previous hash + bid data).', pos: 'bl' });
    await V.ring(T('audit-seal'), 12);
    await V.wait(3000);
    await V.hideRing();
    await V.hideCaption();
    await V.scrollToEl(T('audit-entry-table'), 1600, 0.4);
    await V.wait(1300);
    await V.scrollTo(0, 1200);
    await V.wait(500);
    // an attacker edits a bid straight in the database
    const bids = await db.bids(lot.id);
    const target = bids[2];
    const forged = Math.round(target.amountCents / 2);
    await V.page.evaluate(([id, seq, cents]) => (window as any).__promo.terminal('psql · production database', [
      { html: '<span class="cm"># someone with database access rewrites history</span>', instant: true, wait: 700 },
      { html: `<span class="kw">UPDATE</span> bids <span class="kw">SET</span> "amountCents" = <span class="num">${cents}</span>`, wait: 120 },
      { html: `<span class="kw">WHERE</span> "lotId" = '<span class="num">${String(id).slice(0, 8)}…</span>' <span class="kw">AND</span> seq = <span class="num">${seq}</span>;`, wait: 700 },
      { html: '<span class="num">UPDATE 1</span>', instant: true, wait: 1200 },
    ]), [lot.id, 3, forged] as const);
    await db.changeBidAmount(lot.id, 3, forged);
    await V.wait(850);
    await V.page.evaluate(() => (window as any).__promo.terminalHide());
    await V.curtain(true);
    await V.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(V.page.getByTestId('audit-seal')).toHaveAttribute('data-status', 'TAMPERED', { timeout: 20_000 });
    await V.settle(300);
    await V.scrollTo(0, 1);
    await V.curtain(false);
    await V.scrollTo(220, 900);
    await V.caption({ kicker: 'Tampering detected', title: 'The chain breaks at the edited bid', sub: 'The recomputed HMAC no longer matches, so that entry and every later one are flagged.', pos: 'bl' });
    await V.ring(T('audit-seal'), 12);
    await V.wait(3300);
    await V.hideRing();
    await V.hideCaption();
    await V.scrollToEl(T('audit-entry-table'), 1600, 0.35);
    await V.wait(2300);
  });

  // ------------------------------------------------------------------ 07 language + dark mode sweep (visitor)
  await V.goto(WEB_URL + '/');
  await expect(V.page.getByTestId('auctions-lot-card').first()).toBeVisible();
  await scene(V.page, '07-language-theme', async () => {
    await V.caption({ kicker: 'Bilingual', title: 'English and Português (BR), switched live', sub: 'All text lives in locale files; a test enforces key parity.', pos: 'bl' });
    await V.wait(1150);
    await V.click(V.page.getByTestId('language-switcher-pt-BR'));
    await V.wait(1600);
    await V.hideCaption();
    await V.caption({ kicker: 'Dark mode', title: 'Light and dark themes', sub: 'Remembered per browser.', pos: 'bl' });
    await V.click(V.page.getByTestId('layout-theme-toggle'));
    await V.wait(1300);
    await V.scrollBy(520, 2000);
    await V.wait(900);
    await V.scrollTo(0, 1500);
    await V.hideCaption();
    await V.goto(`${WEB_URL}/lots/${richLot}`);
    await V.wait(500);
    await V.scrollBy(260, 1500);
    await V.wait(1000);
    await V.scrollBy(520, 1800);
    await V.wait(1100);
    await V.scrollTo(0, 1600);
    await V.wait(600);
    await V.click(V.page.getByTestId('language-switcher-en'));
    await V.wait(1150);
  });

  // ------------------------------------------------------------------ 08 quality montage + 09 outro
  await card(browser, '08-montage', 'montage', 9_000);
  await card(browser, '09-outro', 'outro', 4800);

  await db.close();
  await clock.reset();
});
