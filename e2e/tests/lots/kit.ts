import type { BrowserContext, Locator, Page } from '@playwright/test';
import { API, TURNSTILE_PASS_COOKIE, type LotRoom, type SellerPanel } from '@leiloes/shared';
import { ApiClient } from '../../support/api';
import { WEB_URL } from '../../support/env';
import { CARD_POOL } from '../../support/cards';
import { ClockControl } from '../../support/clock';
import type { TestDb } from '../../support/db';
import { expect, test as base, type Actor } from '../../support/fixtures';
import { createLot, HOUR, MINUTE, type CreateLotOptions, type TestUser } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';

/**
 * Shared kit of the seller / catalog / lots groups (UC06-UC09, UC20, UC23).
 *  - `test` = the base test + automatic cleanup: every auctioneer created in a test gets its open lots cancelled afterwards,
 *    so the 108 real items of the card pool are free again for the tests running in parallel (BR-LOT-10).
 *  - UI helpers for the three-step wizard (search -> conditions -> review) and the seller panel, all by test id.
 */

export { expect, HOUR, MINUTE };
export type { Actor };

/** Read-only handle on the server clock (`now()` changes nothing). */
export const readClock = new ClockControl();

/** Cancels every cancellable lot of `user` (best effort, API only). */
export async function cancelOpenLots(user: TestUser): Promise<void> {
  for (const state of ['live', 'scheduled'] as const) {
    const res = await user.api.get<SellerPanel>(`${API.lotsMine}?state=${state}`).catch(() => null);
    if (!res?.ok) continue;
    await Promise.all(res.body.lots.items.filter((l) => l.canCancel).map((l) => user.api.post(API.lotCancel(l.id)).catch(() => undefined)));
  }
}

export const test = base.extend({
  newActor: async ({ newActor }, use) => {
    const made: Actor[] = [];
    await use(async (opts) => {
      const actor = await newActor(opts);
      made.push(actor);
      return actor;
    });
    for (const actor of made) if (actor.user.role === 'auctioneer') await cancelOpenLots(actor.user);
  },
});

// ------------------------------------------------------------------ items

export interface PoolCard { id: string; name: string }

/** A random card of the real pool that is not in a Scheduled/Live lot right now (so a UI test can pick it from the search). */
export async function freeCard(db: TestDb, taken: string[] = []): Promise<PoolCard> {
  const rows = await db.query<{ sourceItemId: string }>('SELECT "sourceItemId" FROM lots WHERE "cancelledAt" IS NULL AND "closedAt" IS NULL');
  const busy = new Set([...rows.map((r) => r.sourceItemId), ...taken]);
  const free = CARD_POOL.filter((c) => !busy.has(c.id) && !c.name.includes('"'));
  if (free.length === 0) throw new Error('no free card left in the pool');
  return free[Math.floor(Math.random() * free.length)];
}

/** Scryfall query that returns exactly this pool card (all of them are Vintage Masters printings). */
export const exactQuery = (card: PoolCard) => `!"${card.name}" set:vma`;

/** Skips the test when the real Scryfall API cannot be reached (search and first views need it; E2E only simulates failures). */
let scryfallReachable: Promise<boolean> | null = null;
export async function requireScryfall(api: ApiClient): Promise<void> {
  scryfallReachable ??= api.get(API.catalogItem('scryfall', CARD_POOL[0].id)).then((r) => r.ok, () => false);
  test.skip(!(await scryfallReachable), 'the real Scryfall API is not reachable from this machine');
}

/**
 * Views the item (fills the API cache of viewed items, BR-EXT-03) and marks it as the most recently viewed, so a later "API down"
 * step finds it in the 12 recent items even when an older cached copy already existed (a fresh copy is not re-fetched).
 */
export async function warmItem(user: TestUser, card: PoolCard, db: TestDb): Promise<void> {
  const res = await user.api.get(API.catalogItem('scryfall', card.id));
  if (!res.ok) throw new Error(`could not view ${card.name}: ${res.status}`);
  await db.query(`UPDATE catalog_item_cache SET "fetchedAt" = (now() AT TIME ZONE 'UTC') WHERE "sourceId" = $1`, [card.id]);
}

// ------------------------------------------------------------------ lots through the API

/** A lot for tests that do not control time: starts now, lasts 1 hour, distinct item. Cleanup cancels it. */
export function makeLot(seller: TestUser, o: Partial<Omit<CreateLotOptions, 'seller'>> = {}): Promise<LotRoom> {
  return createLot({ seller, clock: readClock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: HOUR, ...o });
}

// ------------------------------------------------------------------ catalog search UI

export const cardLocator = (page: Page, sourceId: string): Locator =>
  page.locator(`[data-testid="${TID.catalog.itemCard}"][data-source-id="${sourceId}"]`);

export async function openSearch(page: Page): Promise<void> {
  await page.goto(ROUTES.sellerItems);
  await expect(page.getByTestId(TID.catalog.page)).toBeVisible();
  await expect(page.getByTestId(TID.catalog.idle)).toBeVisible();
}

/** Types in the search box (the search fires after the typing pause) and waits for the card of `card` to appear. */
export async function searchCard(page: Page, card: PoolCard): Promise<Locator> {
  await page.getByTestId(TID.catalog.searchInput).fill(exactQuery(card));
  const result = cardLocator(page, card.id);
  await expect(result).toBeVisible();
  return result;
}

/** Step 1 of the wizard: search the card and choose it; ends on the conditions page. */
export async function chooseCard(page: Page, card: PoolCard): Promise<void> {
  await openSearch(page);
  const result = await searchCard(page, card);
  await result.getByTestId(TID.catalog.itemChoose).click();
  await expect(page).toHaveURL(ROUTES.newLot);
  await expect(page.getByTestId(TID.newLot.form)).toBeVisible();
}

// ------------------------------------------------------------------ conditions form

const minute = (ms: number) => Math.ceil(ms / MINUTE) * MINUTE;

/** `YYYY-MM-DD` / `HH:mm` of an instant in the BROWSER's time zone (what the date and time inputs hold). */
export function localParts(page: Page, ms: number): Promise<{ date: string; time: string }> {
  return page.evaluate((t) => {
    const d = new Date(t);
    const p = (n: number) => String(n).padStart(2, '0');
    return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` };
  }, minute(ms));
}

export const moneyText = (cents: number) => (cents / 100).toFixed(2);

export async function setMoment(page: Page, which: 'start' | 'end', ms: number): Promise<void> {
  const { date, time } = await localParts(page, ms);
  await page.getByTestId(which === 'start' ? TID.newLot.startDate : TID.newLot.endDate).fill(date);
  await page.getByTestId(which === 'start' ? TID.newLot.startTime : TID.newLot.endTime).fill(time);
}

export interface Conditions {
  startingBidCents?: number;
  minIncrementCents?: number;
  /** `NOW` (default) or `SCHEDULED`. */
  mode?: 'NOW' | 'SCHEDULED';
  /** Instants in epoch ms; omitted = leave the form default (starts in 1 h when scheduled, ends 2 h from now). */
  startsAt?: number;
  endsAt?: number;
  description?: string;
}

/** Fills the conditions form (step 2). Does not submit. */
export async function fillConditions(page: Page, c: Conditions): Promise<void> {
  if (c.startingBidCents !== undefined) await page.getByTestId(TID.newLot.startingBid).fill(moneyText(c.startingBidCents));
  if (c.minIncrementCents !== undefined) await page.getByTestId(TID.newLot.minIncrement).fill(moneyText(c.minIncrementCents));
  if (c.mode === 'SCHEDULED') await page.getByTestId(TID.newLot.startScheduled).click();
  if (c.mode === 'NOW') await page.getByTestId(TID.newLot.startNow).click();
  if (c.startsAt !== undefined) await setMoment(page, 'start', c.startsAt);
  if (c.endsAt !== undefined) await setMoment(page, 'end', c.endsAt);
  if (c.description !== undefined) await page.getByTestId(TID.newLot.description).fill(c.description);
}

/** Step 2 -> 3. */
export async function goToReview(page: Page): Promise<void> {
  await page.getByTestId(TID.newLot.submit).click();
  await expect(page).toHaveURL(ROUTES.reviewLot);
  await expect(page.getByTestId(TID.review.summary)).toBeVisible();
}

/** Whole wizard up to the review page. */
export async function reachReview(page: Page, card: PoolCard, c: Conditions): Promise<void> {
  await chooseCard(page, card);
  await fillConditions(page, c);
  await goToReview(page);
}

/** Publishes from the review page and waits for the seller panel. */
export async function publish(page: Page): Promise<void> {
  await page.getByTestId(TID.review.publish).click();
  await expect(page).toHaveURL(ROUTES.seller);
  await expect(page.getByTestId(TID.page.sellerPanel)).toBeVisible();
}

// ------------------------------------------------------------------ seller panel

/** Table row of a lot (found by its link). */
export const sellerRow = (page: Page, lotId: string): Locator =>
  page.getByTestId(TID.seller.row).filter({ has: page.locator(`a[href="/lots/${lotId}"]`) });

/** The lot a user published through the UI: the newest of `GET /lots/mine`. */
export async function newestLot(user: TestUser): Promise<SellerPanel['lots']['items'][number]> {
  const panel = await user.api.getJson<SellerPanel>(API.lotsMine);
  return panel.lots.items[0];
}

/** `data-cents` of the Money inside a locator (assertions never parse formatted text). */
export const centsOf = (scope: Locator): Locator => scope.locator('[data-cents]').first();

/** After the clock jumped forward: gives the browser contexts a fresh read pass (the old one expires 4 minutes after issue, server clock). */
export async function refreshReadPass(contexts: BrowserContext[]): Promise<void> {
  const api = new ApiClient();
  await api.ensureReadPass();
  const value = api.cookie(TURNSTILE_PASS_COOKIE);
  if (value) for (const c of contexts) await c.addCookies([{ name: TURNSTILE_PASS_COOKIE, value, url: WEB_URL, httpOnly: true, sameSite: 'Lax' }]);
}
