import type { Browser, BrowserContext, Page } from '@playwright/test';
import { API, RULES } from '@leiloes/shared';
import { ApiClient } from '../../support/api';
import { WEB_URL } from '../../support/env';
import { test } from '../../support/fixtures';
import { placeBid, tryBid, type TestUser } from '../../support/scenarios';
import { TID } from '../../support/selectors';
import { cancelUntouchedLots, connection, expect, expectPrice, gotoRoom, gotoRoomLive, makeLot, priceCurrent } from '../room/ui';

test.afterEach(cancelUntouchedLots);

const REALTIME_BUDGET_MS = 2_000;
/** A visitor tab sees a change within one polling interval, plus the request itself and some slack. */
const VISITOR_BUDGET_MS = RULES.VISITOR_POLL_MS + 5_000;

interface Visitor { context: BrowserContext; page: Page }

async function openVisitors(browser: Browser, lotId: string, count: number): Promise<Visitor[]> {
  const visitors: Visitor[] = [];
  const BATCH = 10; // each page asks Cloudflare for its own Turnstile token: do not start them all at once
  for (let i = 0; i < count; i += BATCH) {
    await Promise.all(Array.from({ length: Math.min(BATCH, count - i) }, async () => {
      const context = await browser.newContext({ baseURL: WEB_URL, locale: 'en-US', viewport: { width: 1000, height: 700 } });
      const page = await context.newPage();
      visitors.push({ context, page });
      await gotoRoom(page, lotId);
      await expect(connection(page)).toHaveAttribute('data-state', 'polling');
      return page;
    }));

  }
  return visitors;
}

const closeAll = (visitors: Visitor[]) => Promise.all(visitors.map((v) => v.context.close().catch(() => undefined)));

/** Alternating bids between two bidders; each one must be accepted and reach the other's open room within the real-time budget. */
async function bidBetween(a: { user: TestUser; page: Page }, b: { user: TestUser; page: Page }, lotId: string, rounds: number, startCents = 10_000) {
  const latencies: number[] = [];
  let cents = startCents;
  for (let i = 0; i < rounds; i++) {
    const [bidder, watcher] = i % 2 === 0 ? [a, b] : [b, a];
    const t0 = Date.now();
    const result = await placeBid(bidder.user, lotId, cents); // throws unless accepted (201)
    expect(result.bid.amountCents).toBe(cents);
    await expect(priceCurrent(watcher.page)).toHaveAttribute('data-cents', String(cents), { timeout: Math.max(100, REALTIME_BUDGET_MS - (Date.now() - t0)) });
    latencies.push(Date.now() - t0);
    cents += 1_000;
  }
  return { latencies, lastCents: cents - 1_000 };
}

test.describe('UC26 visitors never affect bidders', () => {
  test('20 visitor tabs polling the same room while two bidders bid: bids succeed and arrive within 2 s (BR-PERF-01)', async ({ browser, auctioneer, bidderA, bidderB }, testInfo) => {
    test.setTimeout(150_000);
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    const visitors = await openVisitors(browser, lot.id, 20);
    try {
      // baseline without load would be the same code path; here 20 pollers (4 requests/s together) and bursts of public reads run meanwhile
      const readers = Array.from({ length: 4 }, () => new ApiClient());
      const stopBurst = { stop: false };
      const burst = (async () => {
        while (!stopBurst.stop) {
          await Promise.all(readers.flatMap((r) => [r.get(API.lot(lot.id)), r.get(API.lot(lot.id)), r.get(API.lotAudit(lot.id))]));
        }
      })();

      const { latencies, lastCents } = await bidBetween(bidderA, bidderB, lot.id, 8);
      stopBurst.stop = true;
      await burst;
      testInfo.annotations.push({ type: 'bidder-latency-ms', description: latencies.join(', ') });
      expect(Math.max(...latencies)).toBeLessThan(REALTIME_BUDGET_MS);

      // every visitor tab converges on its own schedule (periodic updates), never by socket
      await Promise.all(visitors.map(async ({ page }) => {
        await expectPrice(page, lastCents, VISITOR_BUDGET_MS);
        await expect(connection(page)).toHaveAttribute('data-state', 'polling');
      }));
    } finally {
      await closeAll(visitors);
    }
  });

  test('when the public read API fails for visitors, bidders keep bidding in real time and visitors recover afterwards (BR-PERF-02)', async ({ browser, auctioneer, bidderA, bidderB }) => {
    test.setTimeout(120_000);
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    const visitors = await openVisitors(browser, lot.id, 5);
    try {
      await Promise.all(visitors.map(({ page }) => expectPrice(page, 10_000)));
      let blockedReads = 0;
      // the visitors' read of the lot answers 503 (rate limited, overloaded, down...)
      for (const { context } of visitors) {
        await context.route(new RegExp(`/api/lots/${lot.id}$`), (route) => { blockedReads++; return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'Unavailable.' }) }); });
      }

      const { latencies, lastCents } = await bidBetween(bidderA, bidderB, lot.id, 6);
      expect(Math.max(...latencies)).toBeLessThan(REALTIME_BUDGET_MS);

      // visitors only lose freshness: they keep the last data and say so, nothing else breaks
      await Promise.all(visitors.map(async ({ page }) => {
        await expect(page.getByTestId(TID.room.stale)).toBeVisible({ timeout: VISITOR_BUDGET_MS });
        await expect(page.getByTestId(TID.room.title)).toBeVisible();
        await expectPrice(page, 10_000);
      }));
      expect(blockedReads).toBeGreaterThan(0);

      // bidders are unaffected: one more bid right now
      const more = await bidBetween(bidderA, bidderB, lot.id, 2, lastCents + 1_000);
      expect(Math.max(...more.latencies)).toBeLessThan(REALTIME_BUDGET_MS);
      for (const b of [bidderA, bidderB]) await expect(b.page.getByTestId(TID.room.stale)).toHaveCount(0);

      // reads come back: the visitors catch up on the next poll and the warning goes away
      for (const { context } of visitors) await context.unroute(new RegExp(`/api/lots/${lot.id}$`));
      await Promise.all(visitors.map(async ({ page }) => {
        await expectPrice(page, more.lastCents, VISITOR_BUDGET_MS);
        await expect(page.getByTestId(TID.room.stale)).toHaveCount(0);
      }));
    } finally {
      await closeAll(visitors);
    }
  });

  test('a flood of public audit reads does not slow or break bids and refusals (BR-PERF-01/05)', async ({ auctioneer, bidderA, bidderB, db }) => {
    const lot = await makeLot(auctioneer.user);
    // the bidder pages stay open and live while a flood of public reads hits the API
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    const flood = Array.from({ length: 6 }, () => new ApiClient());
    let running = true;
    const load = (async () => {
      while (running) await Promise.all(flood.flatMap((c) => Array.from({ length: 5 }, () => c.get(API.lotAudit(lot.id)))));
    })();

    const { latencies } = await bidBetween(bidderA, bidderB, lot.id, 4);
    // a refusal is still a fast, correct refusal under load
    const refused = await tryBid(bidderA.user, lot.id, 10_000);
    running = false;
    await load;

    expect(refused.status).toBe(409);
    expect(Math.max(...latencies)).toBeLessThan(REALTIME_BUDGET_MS);
    expect(await db.bids(lot.id)).toHaveLength(4);
  });
});
