import type { BrowserContext, Locator, Page } from '@playwright/test';
import { TURNSTILE_PASS_COOKIE, type ShowcasePage } from '@leiloes/shared';
import { ApiClient } from '../../support/api';
import type { ClockControl } from '../../support/clock';
import { WEB_URL } from '../../support/env';
import { TID } from '../../support/selectors';

/**
 * A starting bid no other test uses (R$ 1,000,000.00 .. R$ 10,000,000.00): filtering the showcase by min = max = this price
 * isolates the lots a test created from everything the other parallel tests (and the seed) put on the showcase.
 */
export const uniquePrice = () => 100_000_000 + Math.floor(Math.random() * 900_000_000);

export type Area = 'live' | 'scheduled' | 'ended';
export interface ShowcaseUrlOptions { area?: Area; page?: number; q?: string; minCents?: number; maxCents?: number; endsWithinMin?: number }

export function showcaseUrl(o: ShowcaseUrlOptions = {}): string {
  const sp = new URLSearchParams();
  sp.set('area', o.area ?? 'live');
  if (o.page && o.page > 1) sp.set('page', String(o.page));
  if (o.q) sp.set('q', o.q);
  if (o.minCents) sp.set('minCents', String(o.minCents));
  if (o.maxCents) sp.set('maxCents', String(o.maxCents));
  if (o.endsWithinMin) sp.set('endsWithinMin', String(o.endsWithinMin));
  return `/auctions?${sp.toString()}`;
}

/** Showcase URL showing only lots whose price is exactly `price` (the starting bid of lots without bids). */
export const onlyPrice = (price: number, o: Omit<ShowcaseUrlOptions, 'minCents' | 'maxCents'> = {}) => showcaseUrl({ ...o, minCents: price, maxCents: price });

export const cards = (page: Page): Locator => page.getByTestId(TID.lotCard.card);
export const cardOf = (page: Page, lotId: string): Locator => page.locator(`[data-testid="${TID.lotCard.card}"][data-lot-id="${lotId}"]`);

/** Lot ids shown by the cards, in display order. */
export async function shownLotIds(page: Page): Promise<string[]> {
  return cards(page).evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.lotId ?? ''));
}

export const tab = (page: Page, area: Area): Locator => page.getByTestId(`${TID.showcase.tabPrefix}${area}`);

/** GET /api/lots for a visitor (counts and total are always for the same filters). */
export function showcaseApi(api: ApiClient, query: string): Promise<ShowcasePage> {
  return api.getJson<ShowcasePage>(`/api/lots?${query}`);
}

/**
 * Moves the server clock forward in chunks shorter than the read-pass TTL (4 min, server clock) and gives `contexts` a fresh
 * read pass after each chunk, so open pages keep polling without being sent to the verification-failed page.
 */
export async function advanceKeepingPass(clock: ClockControl, ms: number, contexts: BrowserContext[]): Promise<void> {
  const CHUNK = 2.5 * 60_000;
  let left = ms;
  while (left > 0) {
    const step = Math.min(CHUNK, left);
    await clock.advance(step);
    left -= step;
    const api = new ApiClient();
    await api.ensureReadPass();
    const value = api.cookie(TURNSTILE_PASS_COOKIE);
    if (value) for (const c of contexts) await c.addCookies([{ name: TURNSTILE_PASS_COOKIE, value, url: WEB_URL, httpOnly: true, sameSite: 'Lax' }]);
  }
}
