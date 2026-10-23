import type { BrowserContext, Locator, Page, WebSocketRoute } from '@playwright/test';
import { API, TURNSTILE_PASS_COOKIE, type LotRoom } from '@leiloes/shared';
import { ClockControl } from '../../support/clock';
import { expect as baseExpect, type Actor } from '../../support/fixtures';
import { createLot, HOUR, MINUTE, type CreateLotOptions, type TestUser } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';

/**
 * `expect` with a 15 s timeout: every write waits for a fresh Cloudflare Turnstile token (about 1.5 s alone, more when many pages run in parallel).
 */
export const expect = baseExpect.configure({ timeout: 15_000 });

/**
 * Shared helpers for the room / bidding / realtime groups (UC11-UC14, UC16, UC21, UC26).
 * Everything goes through test ids (selectors.ts); amounts are asserted through `data-cents`, never through formatted text.
 */

/** Read-only handle on the server clock (`now()` does not change anything), usable without the exclusive `clock` fixture. */
export const readClock = new ClockControl();

/** Default lot length for tests that do NOT control time: long enough for any test, short enough to free the catalog item by itself. */
export const SAFE_LOT_MS = HOUR;

export interface MakeLotOptions extends Omit<CreateLotOptions, 'seller' | 'clock'> {
  clock?: ClockControl;
}

const tracked: { seller: TestUser; id: string }[] = [];

/** Creates a lot (100.00 start, 10.00 increment, live now, ends in SAFE_LOT_MS unless told otherwise) and remembers it for `cancelUntouchedLots`. */
export async function makeLot(seller: TestUser, o: MakeLotOptions = {}): Promise<LotRoom> {
  const { clock, ...rest } = o;
  const lot = await createLot({
    seller,
    clock: clock ?? readClock,
    startingBidCents: 10_000,
    minIncrementCents: 1_000,
    durationMs: SAFE_LOT_MS,
    ...rest,
  });
  tracked.push({ seller, id: lot.id });
  return lot;
}

/** Frees the catalog items of lots that never got a bid (a lot with bids cannot be cancelled; those end by themselves). Call in `afterEach`. */
export async function cancelUntouchedLots(): Promise<void> {
  const mine = tracked.splice(0);
  await Promise.all(mine.map(({ seller, id }) => seller.api.post(API.lotCancel(id)).catch(() => undefined)));
}

export const SHORT_LOT_MS = 6 * MINUTE;

// ------------------------------------------------------------------ locators

export const tidOf = (page: Page, id: string): Locator => page.getByTestId(id);
export const bidInput = (page: Page) => page.getByTestId(TID.auctions.bidInput);
export const bidSubmit = (page: Page) => page.getByTestId(TID.auctions.bidSubmit);
export const bidError = (page: Page) => page.getByTestId(TID.room.bidError);
export const bidBlocked = (page: Page) => page.getByTestId(TID.room.bidBlocked);
export const viewerStatus = (page: Page) => page.getByTestId(TID.room.viewerStatus);
export const connection = (page: Page) => page.getByTestId(TID.room.connection);
export const timer = (page: Page) => page.getByTestId(TID.room.timer);
export const historyRows = (page: Page) => page.getByTestId(TID.room.historyRow);
export const toasts = (page: Page) => page.getByTestId(TID.room.toast);
/** The header balance chip (available balance) and its amount. */
export const headerAvailable = (page: Page) => page.getByTestId(TID.layout.balanceValue);

/** Current bid shown in the price box (the wrapper has no data-cents; the inner Money span has). */
export const priceCurrent = (page: Page) => page.getByTestId(TID.room.priceCurrent).locator('[data-cents]');
export const priceMin = (page: Page) => page.getByTestId(TID.room.priceMin).locator('[data-cents]');

// ------------------------------------------------------------------ assertions

export const expectCents = (loc: Locator, cents: number, timeout?: number) => expect(loc).toHaveAttribute('data-cents', String(cents), timeout ? { timeout } : undefined);
export const expectPrice = (page: Page, cents: number, timeout?: number) => expectCents(priceCurrent(page), cents, timeout);

/** Matches formatted BRL regardless of locale ("R$1,234.50" / "R$ 1.234,50"); anchored on the currency symbol so 50,00 never matches inside 150,00. */
export function moneyText(cents: number): RegExp {
  const whole = Math.trunc(cents / 100);
  const frac = String(cents % 100).padStart(2, '0');
  const groups = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, '[.,\\s\\u00a0\\u202f]?');
  return new RegExp(`R\\$[\\s\\u00a0]*${groups}[.,]${frac}(?!\\d)`);
}

// ------------------------------------------------------------------ actions

/** Opens the room and waits until the lot is rendered (title visible). */
export async function gotoRoom(page: Page, lotId: string, query = '') {
  await page.goto(ROUTES.lot(lotId) + query);
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
}

/** Opens the room as a signed-in user and waits for the real-time connection. */
export async function gotoRoomLive(page: Page, lotId: string) {
  await gotoRoom(page, lotId);
  await expect(connection(page)).toHaveAttribute('data-state', 'connected');
}

/** Plain decimal text for the bid field from INTEGER CENTS ("150.00"). */
export const amountText = (cents: number) => (cents / 100).toFixed(2);

/** `text` is typed as is; a number means integer CENTS (15_000 types "150.00"). */
export async function typeBid(page: Page, text: string | number) {
  await bidInput(page).fill(typeof text === 'number' ? amountText(text) : text);
}

/** Types the amount and clicks "Place bid" (does not wait for the outcome). */
export async function submitBid(page: Page, text: string | number) {
  await typeBid(page, text);
  await bidSubmit(page).click();
}

/** Places a bid through the UI and waits until the room shows the viewer as leading. */
export async function bidThroughUi(page: Page, cents: number) {
  await submitBid(page, cents);
  await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
  await expectPrice(page, cents);
}

/** A flag that survives only while the document is not reloaded: proves a change came in without a page reload. */
export async function markNoReload(page: Page) {
  await page.evaluate(() => { (window as unknown as { __noReload?: boolean }).__noReload = true; });
}
export async function expectNoReload(page: Page) {
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload === true)).toBe(true);
}

/**
 * After the server clock jumped forward by more than the 4-minute read-pass TTL, an already open page would get TURNSTILE_FAILED on its
 * next read (its own renewal timer runs in real time). Issues a fresh pass for the actor's browser context, as a real renewal would.
 */
export async function refreshReadPass(actor: Actor) {
  actor.user.api.jar.delete(TURNSTILE_PASS_COOKIE);
  await actor.user.api.ensureReadPass();
  const value = actor.user.api.cookie(TURNSTILE_PASS_COOKIE);
  if (!value) throw new Error('refreshReadPass: the API did not return a read pass');
  await actor.context.addCookies([{ name: TURNSTILE_PASS_COOKIE, value, url: new URL(actor.page.url()).origin, httpOnly: true, sameSite: 'Lax' }]);
}

/**
 * Chromium keeps an already established WebSocket alive when the context goes offline, so "connection loss" needs two steps:
 * `context.setOffline(true)` (new connection attempts and long-polling fail) plus `drop()` (the open Socket.IO socket is closed, as a dying network would do).
 * Call `trackSocketIo(context)` BEFORE the page opens the room. Everything is passed through to the real server until `drop()`.
 */
export async function trackSocketIo(context: BrowserContext) {
  const open = new Set<WebSocketRoute>();
  await context.routeWebSocket(/\/socket\.io\//, (ws) => {
    ws.connectToServer();
    open.add(ws);
    ws.onClose(() => open.delete(ws));
  });
  return {
    async drop() {
      await Promise.all([...open].map((ws) => ws.close({ code: 1001, reason: 'network lost' })));
      open.clear();
    },
  };
}
