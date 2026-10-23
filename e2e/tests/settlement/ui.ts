import type { Locator, Page } from '@playwright/test';
import { API, type LotRoom } from '@leiloes/shared';
import { ClockControl } from '../../support/clock';
import { expect } from '../../support/fixtures';
import { createLot, endLot, getLot, HOUR, leaveRemaining, MINUTE, placeBid, type CreateLotOptions, type TestUser } from '../../support/scenarios';
import { TURNSTILE_TEST_TOKEN, WEB_URL } from '../../support/env';
import { ROUTES, TID } from '../../support/selectors';
import type { Actor } from '../../support/fixtures';

/**
 * Helpers shared by the wallet / settlement / audit / evaluator groups (UC04, UC05, UC15, UC17, UC18, UC19, UC22).
 * Amounts are always asserted through `data-cents`, never through formatted text (the language changes the format).
 */

/** Read-only handle on the server clock: `now()` changes nothing, so it is safe in tests that do not own the clock. */
export const readClock = new ClockControl();

export const centsOf = (reais: number) => Math.round(reais * 100);

// ------------------------------------------------------------------ wallet page

export const walletTotal = (page: Page) => page.getByTestId(TID.payments.total);
export const walletCommitted = (page: Page) => page.getByTestId(TID.payments.committed);
export const walletAvailable = (page: Page) => page.getByTestId(TID.payments.available);
export const ledgerRows = (page: Page) => page.getByTestId(TID.payments.ledgerRow);

export async function gotoWallet(page: Page) {
  await page.goto(ROUTES.wallet);
  await expect(page.getByTestId(TID.page.wallet)).toBeVisible();
  await expect(walletTotal(page)).toBeVisible(); // skeleton replaced by the amount
}

/** Asserts the three balances of the wallet page (BR-WALLET-01: available = total - committed). */
export async function expectWallet(page: Page, w: { total: number; committed: number; available?: number }) {
  await expect(walletTotal(page)).toHaveAttribute('data-cents', String(w.total));
  await expect(walletCommitted(page)).toHaveAttribute('data-cents', String(w.committed));
  await expect(walletAvailable(page)).toHaveAttribute('data-cents', String(w.available ?? w.total - w.committed));
}

/** Ledger as `[type, cents]` pairs, newest first, read from the rendered rows of the current page. */
export async function ledgerOnPage(page: Page): Promise<Array<[string, number]>> {
  const rows = ledgerRows(page);
  const n = await rows.count();
  const out: Array<[string, number]> = [];
  for (let i = 0; i < n; i++) {
    const type = await rows.nth(i).getByTestId(TID.payments.ledgerType).getAttribute('data-type');
    const cents = await rows.nth(i).getByTestId(TID.payments.ledgerAmount).getAttribute('data-cents');
    out.push([type ?? '', Number(cents)]);
  }
  return out;
}

/** Waits until the ledger shows exactly these `[type, cents]` rows (newest first). */
export async function expectLedger(page: Page, expected: Array<[string, number]>) {
  await expect(ledgerRows(page)).toHaveCount(expected.length);
  await expect.poll(() => ledgerOnPage(page)).toEqual(expected);
}

// ------------------------------------------------------------------ room

export const bidInput = (page: Page) => page.getByTestId(TID.auctions.bidInput);
export const bidSubmit = (page: Page) => page.getByTestId(TID.auctions.bidSubmit);
export const viewerStatus = (page: Page) => page.getByTestId(TID.room.viewerStatus);
export const connection = (page: Page) => page.getByTestId(TID.room.connection);
export const historyRows = (page: Page) => page.getByTestId(TID.room.historyRow);
export const resultPanel = (page: Page) => page.getByTestId(TID.room.resultPanel);
export const priceCurrent = (page: Page) => page.getByTestId(TID.room.priceCurrent).locator('[data-cents]');

export async function gotoRoom(page: Page, lotId: string) {
  await page.goto(ROUTES.lot(lotId));
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
}

/** Room of a signed-in user, with the real-time connection established (events reach it). */
export async function gotoRoomLive(page: Page, lotId: string) {
  await gotoRoom(page, lotId);
  await expect(connection(page)).toHaveAttribute('data-state', 'connected');
}

/** A flag that survives only while the document is not reloaded: proves a change came in without a page reload. */
export async function markNoReload(page: Page) {
  await page.evaluate(() => { (window as unknown as { __noReload?: boolean }).__noReload = true; });
}
export async function expectNoReload(page: Page) {
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload === true)).toBe(true);
}

export const amountText = (cents: number) => (cents / 100).toFixed(2);

/** Places a bid through the room form and waits for the "leading" standing. */
export async function bidThroughUi(page: Page, cents: number) {
  await bidInput(page).fill(amountText(cents));
  await bidSubmit(page).click();
  await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
  await expect(priceCurrent(page)).toHaveAttribute('data-cents', String(cents));
}

// ------------------------------------------------------------------ scenarios

/** Default (long) lot for tests that do not touch the clock. */
export function makeLot(seller: TestUser, o: Partial<Omit<CreateLotOptions, 'seller' | 'clock'>> = {}): Promise<LotRoom> {
  return createLot({ seller, clock: readClock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: HOUR, ...o });
}

/** Lot for clock tests: short (10 min) so jumps stay small and never end other tests' lots. */
export function makeShortLot(seller: TestUser, clock: ClockControl, o: Partial<Omit<CreateLotOptions, 'seller' | 'clock'>> = {}): Promise<LotRoom> {
  return createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 10 * MINUTE, ...o });
}

export interface ClosedScenario {
  lot: LotRoom;
  /** Bids placed, in order. */
  bids: Array<{ bidder: TestUser; cents: number }>;
  receiptCode: string;
}

/**
 * Lot with 4 bids (A 100, B 110, A 120 inside the last 2 minutes -> EXTENSION, B 130 inside the new window), then closed.
 * Audit chain: BID(1) BID(2) BID(3) EXTENSION(4) BID(5) EXTENSION(6) CLOSED(7). Needs the exclusive `clock` fixture.
 * Winner: `b` at 13000 cents.
 */
export async function closedLotWithExtension(clock: ClockControl, seller: TestUser, a: TestUser, b: TestUser, opts: { sourceItemId?: string } = {}): Promise<ClosedScenario> {
  let lot = await makeShortLot(seller, clock, opts);
  const bids: ClosedScenario['bids'] = [];
  const bid = async (bidder: TestUser, cents: number) => { await placeBid(bidder, lot.id, cents); bids.push({ bidder, cents }); };
  await bid(a, 10_000);
  await bid(b, 11_000);
  await leaveRemaining(clock, lot, 90_000); // inside the 2-minute window
  await bid(a, 12_000); // extends by 2 minutes
  lot = await getLot(seller, lot.id);
  await leaveRemaining(clock, lot, 60_000); // inside the new window again
  await bid(b, 13_000); // extends again
  lot = await getLot(seller, lot.id);
  const closed = await endLot(clock, lot, seller);
  const receiptCode = await receiptCodeOf(closed, b);
  return { lot: closed, bids, receiptCode };
}

/**
 * The read pass (`ts_pass`) expires on the SERVER clock, while the web renews it on a real-time timer. After a clock jump of a
 * few minutes every open browser would see TURNSTILE_FAILED on its next read, so renew the pass of each open actor right after
 * moving the clock (the same call the web makes at start-up).
 */
export async function renewReadPass(...actors: Array<Pick<Actor, 'context'>>) {
  for (const a of actors) {
    const res = await a.context.request.post(`${WEB_URL}${API.turnstileVerify}`, { data: { token: TURNSTILE_TEST_TOKEN } });
    expect(res.status()).toBe(204);
  }
}

/** Like `endLot` but keeps the open browsers working across the clock jump (see `renewReadPass`). */
export async function endLotWithBrowsers(clock: ClockControl, lot: Pick<LotRoom, 'id' | 'endsAt'>, reader: TestUser, ...actors: Actor[]): Promise<LotRoom> {
  // two stages: first just BEFORE the end (nothing happens yet, so no event can make a browser read with an expired pass),
  // renew the passes, then cross the end and close
  await clock.setNow(new Date(new Date(lot.endsAt).getTime() - 2_000));
  await renewReadPass(...actors);
  await clock.setNow(new Date(new Date(lot.endsAt).getTime() + 1_000));
  await clock.runCloser();
  return getLot(reader, lot.id);
}

/** The receipt code is only visible to the winner (`LotRoom.receiptCode`). */
export async function receiptCodeOf(lot: Pick<LotRoom, 'id'>, winner: TestUser): Promise<string> {
  const room = await winner.api.getJson<LotRoom>(`/api/lots/${lot.id}`);
  if (!room.receiptCode) throw new Error(`lot ${lot.id} has no receipt for the winner (state ${room.state}, outcome ${room.outcome})`);
  return room.receiptCode;
}

// ------------------------------------------------------------------ personal data guard

/** Strings that must NEVER show up in public pages or their JSON (BR-PRIV-01): names, e-mails and ids of the given users. */
export function personalData(...users: Array<Pick<TestUser, 'id' | 'email' | 'displayName'>>): string[] {
  return users.flatMap((u) => [u.id, u.email, u.displayName]);
}

export async function expectNoPersonalData(page: Page, forbidden: string[]) {
  const body = page.locator('body');
  for (const text of forbidden) await expect(body, `DOM must not contain "${text}"`).not.toContainText(text);
  const html = await page.content();
  for (const text of forbidden) expect(html.includes(text), `HTML must not contain "${text}"`).toBe(false);
}

export function expectJsonWithoutPersonalData(json: unknown, forbidden: string[]) {
  const text = JSON.stringify(json);
  for (const f of forbidden) expect(text.includes(f), `API JSON must not contain "${f}"`).toBe(false);
}

export type { Actor, Locator };
