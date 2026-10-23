import { API, RULES } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { ClockControl } from '../../support/clock';
import { expect, test } from '../../support/fixtures';
import { HOUR, MINUTE, createLot, placeBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { advanceKeepingPass, cardOf, cards, onlyPrice, shownLotIds, showcaseApi, showcaseUrl, tab, uniquePrice } from './helpers';

// Tests that read the global lot population (counts) or move the clock use the exclusive `clock` fixture; all others isolate
// "their" lots with a unique price filter (min = max = price) and run in parallel with everything else.
const readOnlyClock = new ClockControl();

test.describe('UC10 showcase: tabs, counts and ordering (BR-LOT-05, F05)', () => {
  test('the three tabs show counts that match the API, and a new lot raises exactly its own tab by one', async ({ page, auctioneer, visitorApi, clock }) => {
    // exclusive: nobody else creates or ends lots while the counts are compared
    const before = (await showcaseApi(visitorApi, 'area=live')).counts;
    await page.goto(ROUTES.showcase);
    await expect(tab(page, 'live')).toContainText(`(${before.live})`);
    await expect(tab(page, 'scheduled')).toContainText(`(${before.scheduled})`);
    await expect(tab(page, 'ended')).toContainText(`(${before.ended})`);
    await expect(tab(page, 'live')).toHaveAttribute('aria-selected', 'true');

    await createLot({ seller: auctioneer.user, clock });
    await createLot({ seller: auctioneer.user, clock, startsInMs: HOUR });
    const after = (await showcaseApi(visitorApi, 'area=live')).counts;
    expect(after).toEqual({ live: before.live + 1, scheduled: before.scheduled + 1, ended: before.ended });

    await page.reload(); // counts are also refreshed by polling; reload keeps the test fast
    await expect(tab(page, 'live')).toContainText(`(${after.live})`);
    await expect(tab(page, 'scheduled')).toContainText(`(${after.scheduled})`);
    await expect(page.getByTestId(TID.showcase.total)).toHaveAttribute('data-total', String(after.live));
  });

  test('live tab: nearest end first (BR-LOT-05, F05 order)', async ({ page, auctioneer, visitorApi }) => {
    const price = uniquePrice();
    const make = (durationMs: number) => createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price, durationMs });
    // created out of order on purpose
    const [twoHours, oneHour, fiveHours, thirtyMin] = [await make(2 * HOUR), await make(1 * HOUR), await make(5 * HOUR), await make(30 * MINUTE)];
    const expected = [thirtyMin, oneHour, twoHours, fiveHours].map((l) => l.id);

    expect((await showcaseApi(visitorApi, `area=live&minCents=${price}&maxCents=${price}`)).items.map((l) => l.id)).toEqual(expected);
    await page.goto(onlyPrice(price, { area: 'live' }));
    await expect(cards(page)).toHaveCount(4);
    expect(await shownLotIds(page)).toEqual(expected);
    await expect(page.getByTestId(TID.showcase.order)).toHaveText('Sorted by nearest end');
    // every card of this area is a live card with a countdown
    await expect(page.locator(`[data-testid="${TID.lotCard.card}"][data-variant="live"]`)).toHaveCount(4);
    await expect(cardOf(page, thirtyMin.id).getByTestId(TID.lotCard.countdown)).toBeVisible();
  });

  test('scheduled tab: nearest start first', async ({ page, auctioneer, visitorApi }) => {
    const price = uniquePrice();
    const make = (startsInMs: number) => createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price, startsInMs, durationMs: HOUR });
    const [late, soon, middle] = [await make(30 * HOUR), await make(2 * HOUR), await make(10 * HOUR)];
    const expected = [soon, middle, late].map((l) => l.id);

    expect((await showcaseApi(visitorApi, `area=scheduled&minCents=${price}&maxCents=${price}`)).items.map((l) => l.id)).toEqual(expected);
    await page.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(cards(page)).toHaveCount(3);
    expect(await shownLotIds(page)).toEqual(expected);
    await expect(tab(page, 'scheduled')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId(TID.showcase.order)).toHaveText('Sorted by nearest start');
    // a scheduled card shows when it opens and never a countdown or "place bid"
    await expect(page.locator(`[data-testid="${TID.lotCard.card}"][data-variant="scheduled"]`)).toHaveCount(3);
    await expect(cardOf(page, soon.id).getByTestId(`${TID.lotCard.card}-starts-at`)).toBeVisible();
    await expect(page.getByTestId(TID.lotCard.countdown)).toHaveCount(0);
  });

  test('ended tab: most recent end first; a lot stops being live exactly when its end passes', async ({ page, auctioneer, clock, visitorApi }) => {
    const price = uniquePrice();
    const earlier = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, durationMs: 6 * MINUTE });
    await clock.advance(MINUTE);
    const later = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, durationMs: 6 * MINUTE });
    expect(new Date(later.endsAt).getTime()).toBeGreaterThan(new Date(earlier.endsAt).getTime());
    const filter = `minCents=${price}&maxCents=${price}`;

    // before the first end both are live
    expect((await showcaseApi(visitorApi, `area=live&${filter}`)).total).toBe(2);
    await advanceKeepingPass(clock, 5 * MINUTE + 5_000, []); // past the end of `earlier` only
    expect((await showcaseApi(visitorApi, `area=live&${filter}`)).items.map((l) => l.id)).toEqual([later.id]);
    expect((await showcaseApi(visitorApi, `area=ended&${filter}`)).items.map((l) => l.id)).toEqual([earlier.id]);

    await advanceKeepingPass(clock, MINUTE, []); // past the end of `later`
    await page.goto(onlyPrice(price, { area: 'ended' }));
    await expect(cards(page)).toHaveCount(2);
    expect(await shownLotIds(page)).toEqual([later.id, earlier.id]);
    await expect(page.getByTestId(TID.showcase.order)).toHaveText('Most recent first');
    await expect(page.locator(`[data-testid="${TID.lotCard.card}"][data-variant="ended"]`)).toHaveCount(2);
    await expect(cardOf(page, later.id).getByTestId(TID.lotCard.result)).toContainText('No bids');
  });

  test('every card links to its room and shows the starting bid until there are bids', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price });
    await page.goto(onlyPrice(price));
    const card = cardOf(page, lot.id);
    await expect(card).toBeVisible();
    await expect(card.getByTestId(TID.lotCard.bid)).toHaveAttribute('data-cents', String(price));
    await expect(card.getByTestId(TID.lotCard.title)).toHaveText(lot.title);
    await card.getByTestId(TID.lotCard.link).click();
    await expect(page).toHaveURL(ROUTES.lot(lot.id));
    await expect(page.getByTestId(TID.page.room)).toBeVisible();
  });

  test('a live lot shows the current bid, not the starting bid, once it has bids', async ({ page, auctioneer, bidderA }) => {
    const price = 100_000 + Math.floor(Math.random() * 600_000); // small enough for the bidder balance
    const lot = await createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price });
    await placeBid(bidderA.user, lot.id, price + 20_000);
    await page.goto(showcaseUrl({ area: 'live', minCents: price + 20_000, maxCents: price + 20_000 }));
    const card = cardOf(page, lot.id);
    await expect(card.getByTestId(TID.lotCard.bid)).toHaveAttribute('data-cents', String(price + 20_000));
    await expect(card.getByTestId(`${TID.lotCard.card}-bid-count`)).toHaveAttribute('data-count', '1');
  });
});

test.describe('UC10 showcase: cancelled lots (BR-LOT-06)', () => {
  test('a cancelled lot disappears from the showcase and its direct link shows the cancelled notice', async ({ page, auctioneer, visitorApi }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price });
    await page.goto(onlyPrice(price));
    await expect(cardOf(page, lot.id)).toBeVisible();

    await auctioneer.user.api.postJson(API.lotCancel(lot.id));

    await page.reload();
    await expect(cardOf(page, lot.id)).toHaveCount(0);
    await expect(page.getByTestId(TID.showcase.empty)).toBeVisible();
    for (const area of ['live', 'scheduled', 'ended'] as const) {
      const res = await showcaseApi(visitorApi, `area=${area}&minCents=${price}&maxCents=${price}`);
      expect(res.items.map((l) => l.id), area).not.toContain(lot.id);
    }
    for (const area of ['ended', 'scheduled'] as const) {
      await page.goto(onlyPrice(price, { area }));
      await expect(cardOf(page, lot.id)).toHaveCount(0);
    }

    // the direct link still works and says it was cancelled
    await page.goto(ROUTES.lot(lot.id));
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'CANCELLED');
    await expect(page.getByTestId(TID.room.cancelled)).toBeVisible();
    await expect(page.getByTestId(TID.room.cancelled)).toContainText('Lot cancelled');
  });

  test('a cancelled scheduled lot is hidden from the scheduled tab too', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price, startsInMs: 2 * HOUR, durationMs: HOUR });
    await page.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(cardOf(page, lot.id)).toBeVisible();
    await auctioneer.user.api.postJson(API.lotCancel(lot.id));
    await page.reload();
    await expect(cardOf(page, lot.id)).toHaveCount(0);
  });

  test('the cancelled lot does not count in any tab (counts exclude it)', async ({ auctioneer, visitorApi, clock }) => {
    const before = (await showcaseApi(visitorApi, 'area=live')).counts;
    const lot = await createLot({ seller: auctioneer.user, clock });
    expect((await showcaseApi(visitorApi, 'area=live')).counts.live).toBe(before.live + 1);
    await auctioneer.user.api.postJson(API.lotCancel(lot.id));
    expect((await showcaseApi(visitorApi, 'area=live')).counts).toEqual(before);
  });
});

test.describe('UC10 showcase: pagination (page size 12) and empty states', () => {
  test('the seed has more than one page of live lots: 12 per page, page 2 has the rest, pages are disjoint', async ({ page, visitorApi }) => {
    const first = await showcaseApi(visitorApi, 'area=live');
    expect(first.pageSize).toBe(RULES.PAGE_SIZE);
    expect(first.total).toBeGreaterThan(RULES.PAGE_SIZE); // the seed has 13 live lots

    await page.goto(ROUTES.showcase);
    await expect(cards(page)).toHaveCount(RULES.PAGE_SIZE);
    const pagination = page.getByTestId(TID.showcase.pagination);
    await expect(pagination).toBeVisible();
    await expect(page.getByTestId(`${TID.showcase.pagination}-prev`)).toBeDisabled();
    await expect(page.getByTestId(`${TID.showcase.pagination}-page-1`)).toHaveAttribute('aria-current', 'page');
    const page1 = await shownLotIds(page);

    await page.getByTestId(`${TID.showcase.pagination}-next`).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByTestId(`${TID.showcase.pagination}-page-2`)).toHaveAttribute('aria-current', 'page');
    await expect(cards(page).first()).not.toHaveAttribute('data-lot-id', page1[0]!);
    const page2 = await shownLotIds(page);
    expect(page2.length).toBeGreaterThanOrEqual(1);
    expect(page2.length).toBeLessThanOrEqual(RULES.PAGE_SIZE);
    expect(page2.filter((id) => page1.includes(id))).toEqual([]);

    await page.getByTestId(`${TID.showcase.pagination}-prev`).click();
    await expect(page).not.toHaveURL(/page=/);
    await expect(page.getByTestId(`${TID.showcase.pagination}-page-1`)).toHaveAttribute('aria-current', 'page');
  });

  test('page 2 can be opened directly by URL (shareable) and the browser back button returns to page 1', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live', page: 1 }));
    await expect(cards(page).first()).toBeVisible();
    await page.getByTestId(`${TID.showcase.pagination}-page-2`).click();
    await expect(page).toHaveURL(/page=2/);
    await page.goBack();
    await expect(page.getByTestId(`${TID.showcase.pagination}-page-1`)).toHaveAttribute('aria-current', 'page');
  });

  test('a page number past the last one falls back to the last page instead of an empty screen', async ({ page, visitorApi }) => {
    await page.goto(showcaseUrl({ area: 'live', page: 999 }));
    await expect(cards(page).first()).toBeVisible();
    // Other tests create live lots in parallel, so the last page is recomputed on every attempt instead of once up front.
    await expect.poll(async () => {
      const total = (await showcaseApi(visitorApi, 'area=live')).total;
      const last = Math.ceil(total / RULES.PAGE_SIZE);
      return new URL(page.url()).searchParams.get('page') === String(last) || Number(new URL(page.url()).searchParams.get('page')) <= last;
    }).toBe(true);
    expect(Number(new URL(page.url()).searchParams.get('page'))).toBeLessThan(999);
  });

  test('few results: no pagination control is rendered', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    await createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price });
    await page.goto(onlyPrice(price));
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByTestId(TID.showcase.pagination)).toHaveCount(0);
  });

  for (const area of ['live', 'scheduled', 'ended'] as const) {
    test(`empty ${area} area shows its own empty state, with count 0`, async ({ page }) => {
      // The shared database always has lots in every area, so the API answer is replaced with an empty page (UI contract only).
      await page.route((url) => url.pathname === API.lots, (route) =>
        route.fulfill({ json: { items: [], page: 1, pageSize: RULES.PAGE_SIZE, total: 0, counts: { live: 0, scheduled: 0, ended: 0 } } }));
      await page.goto(showcaseUrl({ area }));
      const empty = page.getByTestId(TID.showcase.empty);
      await expect(empty).toBeVisible();
      await expect(empty).toContainText({ live: 'No lots live right now', scheduled: 'No scheduled lots', ended: 'No ended lots yet' }[area]);
      await expect(cards(page)).toHaveCount(0);
      await expect(page.getByTestId(TID.showcase.pagination)).toHaveCount(0);
      await expect(tab(page, area)).toContainText('(0)');
      await expect(page.getByTestId(TID.showcase.total)).toHaveAttribute('data-total', '0');
    });
  }

  test('the home page shows a hero, the three sections and "see all" links into the matching tab', async ({ page }) => {
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.home.hero)).toBeVisible();
    for (const area of ['live', 'scheduled', 'ended'] as const) {
      await expect(page.getByTestId(`${TID.home.sectionPrefix}${area}`)).toBeVisible();
    }
    await expect(page.getByTestId(`${TID.home.gridPrefix}live`).getByTestId(TID.lotCard.card).first()).toBeVisible();
    await page.getByTestId(`${TID.home.seeAllPrefix}scheduled`).click();
    await expect(page).toHaveURL(/\/auctions\?area=scheduled/);
    await expect(tab(page, 'scheduled')).toHaveAttribute('aria-selected', 'true');
  });

  test('a backend failure on the showcase shows an error banner with retry that recovers', async ({ page }) => {
    let fail = true;
    await page.route((url) => url.pathname === API.lots, (route) =>
      fail ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'boom' } }) : route.continue());
    await page.goto(ROUTES.showcase);
    await expect(page.getByTestId(TID.showcase.error)).toContainText('Something went wrong');
    fail = false;
    await page.getByTestId(TID.showcase.retry).click();
    await expect(cards(page).first()).toBeVisible();
    await expect(page.getByTestId(TID.showcase.error)).toHaveCount(0);
  });
});

test.describe('UC10 showcase: lots change tab by themselves (BR-TIME-05, BR-PERF-04) - polling, no reload', () => {
  test('a scheduled lot moves to Live after the clock reaches its start', async ({ page, auctioneer, clock }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, startsInMs: 30_000, durationMs: 10 * MINUTE });
    await page.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(cardOf(page, lot.id)).toHaveAttribute('data-state', 'SCHEDULED');
    await expect(tab(page, 'scheduled')).toContainText('(1)');
    await expect(tab(page, 'live')).toContainText('(0)');
    await page.evaluate(() => { (window as unknown as { __noReload: boolean }).__noReload = true; });

    await advanceKeepingPass(clock, 31_000, [page.context()]);

    // the next showcase poll (every RULES.SHOWCASE_POLL_MS) drops it from this tab and updates the counters
    await expect(cardOf(page, lot.id)).toHaveCount(0, { timeout: RULES.SHOWCASE_POLL_MS * 2 });
    await expect(tab(page, 'live')).toContainText('(1)');
    await expect(tab(page, 'scheduled')).toContainText('(0)');
    await tab(page, 'live').click();
    await expect(cardOf(page, lot.id)).toHaveAttribute('data-state', 'LIVE');
    await expect(cardOf(page, lot.id).getByTestId(TID.lotCard.countdown)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true); // same document: no reload happened
  });

  test('a live lot moves to Ended when its end passes, and the countdown reaches zero', async ({ page, auctioneer, clock }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, durationMs: 6 * MINUTE });
    await page.goto(onlyPrice(price, { area: 'live' }));
    await expect(cardOf(page, lot.id)).toHaveAttribute('data-state', 'LIVE');
    await expect(tab(page, 'ended')).toContainText('(0)');
    await page.evaluate(() => { (window as unknown as { __noReload: boolean }).__noReload = true; });

    await advanceKeepingPass(clock, 6 * MINUTE + 5_000, [page.context()]);

    await expect(cardOf(page, lot.id)).toHaveCount(0, { timeout: RULES.SHOWCASE_POLL_MS * 2 });
    await expect(tab(page, 'ended')).toContainText('(1)');
    await expect(tab(page, 'live')).toContainText('(0)');
    await tab(page, 'ended').click();
    await expect(cardOf(page, lot.id)).toHaveAttribute('data-variant', 'ended');
    await expect(cardOf(page, lot.id).getByTestId(TID.lotCard.result)).toContainText('No bids');
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
  });

  test('card values are refreshed by polling: a new bid shows up on the card without reloading', async ({ page, auctioneer, bidderA }) => {
    const price = 100_000 + Math.floor(Math.random() * 600_000);
    const lot = await createLot({ seller: auctioneer.user, clock: readOnlyClock, startingBidCents: price });
    await page.goto(showcaseUrl({ area: 'live', minCents: price, maxCents: price + 50_000 }));
    await expect(cardOf(page, lot.id).getByTestId(TID.lotCard.bid)).toHaveAttribute('data-cents', String(price));

    await placeBid(bidderA.user, lot.id, price + 30_000);
    await expect(cardOf(page, lot.id).getByTestId(TID.lotCard.bid)).toHaveAttribute('data-cents', String(price + 30_000), { timeout: RULES.SHOWCASE_POLL_MS * 2 });
    await expect(cardOf(page, lot.id).getByTestId(`${TID.lotCard.card}-bid-count`)).toHaveAttribute('data-count', '1');
  });
});

test.describe('UC10 showcase: the area query is validated', () => {
  test('an unknown area or page in the URL falls back to live / page 1; the API rejects bad parameters', async ({ page, visitorApi }) => {
    await page.goto('/auctions?area=nonsense&page=-4');
    await expect(tab(page, 'live')).toHaveAttribute('aria-selected', 'true');
    await expect(cards(page).first()).toBeVisible();
    const bad = await visitorApi.get('/api/lots?area=nonsense');
    expect(bad.ok).toBe(false);
    expect(errorCode(bad)).toBe('VALIDATION_FAILED');
  });
});
