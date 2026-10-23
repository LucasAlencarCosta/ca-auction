import type { Page } from '@playwright/test';
import { API, RULES } from '@leiloes/shared';
import { test } from '../../support/fixtures';
import { createUser, placeBid } from '../../support/scenarios';
import { TID } from '../../support/selectors';
import {
  bidInput, bidSubmit, bidThroughUi, cancelUntouchedLots, connection, expect, expectPrice, gotoRoom, gotoRoomLive, historyRows,
  makeLot, priceCurrent, trackSocketIo, viewerStatus,
} from '../room/ui';

test.afterEach(cancelUntouchedLots);

/** BR-PERF-03: signed-in users get bids within 2 seconds. */
const REALTIME_BUDGET_MS = 2_000;

/** Waits for `page` to show `cents` as the current bid and returns how long it took from `since`. */
async function latencySince(page: Page, cents: number, since: number): Promise<number> {
  const left = Math.max(100, REALTIME_BUDGET_MS - (Date.now() - since));
  await expect(priceCurrent(page)).toHaveAttribute('data-cents', String(cents), { timeout: left });
  return Date.now() - since;
}

test.describe('UC21 real time for signed-in users', () => {
  test('two signed-in users see each other\'s bids within 2 seconds, without reload (BR-PERF-03)', async ({ auctioneer, bidderA, bidderB }, testInfo) => {
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    for (const b of [bidderA, bidderB]) await b.page.evaluate(() => { (window as unknown as { __kept?: boolean }).__kept = true; });
    await expect(connection(bidderA.page)).toHaveText(/real time/i);

    // alternate bids placed through the API (so only the server -> socket -> DOM path is measured)
    const latencies: number[] = [];
    let amount = 10_000;
    for (let i = 0; i < 4; i++) {
      const [bidder, watcher] = i % 2 === 0 ? [bidderA, bidderB] : [bidderB, bidderA];
      const t0 = Date.now();
      await placeBid(bidder.user, lot.id, amount);
      latencies.push(await latencySince(watcher.page, amount, t0));
      await expect(historyRows(watcher.page)).toHaveCount(i + 1);
      amount += 1_000;
    }
    testInfo.annotations.push({ type: 'latency-ms', description: latencies.join(', ') });
    expect(Math.max(...latencies)).toBeLessThan(REALTIME_BUDGET_MS);
    for (const b of [bidderA, bidderB]) expect(await b.page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);
  });

  test('a bid made through the UI reaches the other user within 2 seconds of being accepted, with balance and status updated', async ({ auctioneer, bidderA, bidderB }, testInfo) => {
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));

    await typeAndWait(bidderA.page, 10_000);
    const accepted = bidderA.page.waitForResponse((r) => r.url().endsWith(API.lotBids(lot.id)) && r.request().method() === 'POST');
    await bidSubmit(bidderA.page).click();
    expect((await accepted).status()).toBe(201);
    const t0 = Date.now();

    const ms = await latencySince(bidderB.page, 10_000, t0);
    testInfo.annotations.push({ type: 'latency-ms', description: String(ms) });
    expect(ms).toBeLessThan(REALTIME_BUDGET_MS);
    await expect(viewerStatus(bidderB.page)).toHaveAttribute('data-status', 'NONE');
    await expect(historyRows(bidderB.page)).toHaveCount(1);
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-status', 'LEADING');

    // and the previous leader is told at once when outbid
    await bidThroughUi(bidderB.page, 11_000);
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-status', 'OUTBID', { timeout: REALTIME_BUDGET_MS });
  });

  test('connection loss shows "reconnecting", disables bidding, and after coming back the room resyncs with the bids placed meanwhile (UC21)', async ({ auctioneer, bidderA, bidderB }) => {
    const lot = await makeLot(auctioneer.user);
    const { page, context } = bidderA;
    const socket = await trackSocketIo(context);
    await gotoRoomLive(page, lot.id);
    await placeBid(bidderB.user, lot.id, 10_000);
    await expectPrice(page, 10_000);
    await expect(bidSubmit(page)).toBeEnabled();

    await context.setOffline(true);
    await socket.drop();
    await expect(connection(page)).toHaveAttribute('data-state', 'reconnecting');
    await expect(page.getByTestId(TID.room.reconnectingBanner)).toBeVisible();
    await expect(page.getByTestId(TID.room.bidForm)).toHaveAttribute('data-blocked', 'RECONNECTING');
    await expect(bidInput(page)).toBeDisabled();
    await expect(bidSubmit(page)).toBeDisabled();

    // while A is away, others keep bidding
    const other = await createUser({ role: 'bidder', balanceCents: 100_000 });
    await placeBid(other, lot.id, 11_000);
    await placeBid(bidderB.user, lot.id, 12_000);

    await context.setOffline(false);
    await expect(connection(page)).toHaveAttribute('data-state', 'connected', { timeout: 30_000 });
    await expectPrice(page, 12_000);
    await expect(historyRows(page)).toHaveCount(3);
    await expect(page.getByTestId(TID.room.reconnectingBanner)).toHaveCount(0);
    await expect(bidInput(page)).toBeEnabled();
    await expect(bidInput(page)).toHaveValue('130.00');
    await expect(bidSubmit(page)).toBeEnabled();
    // and the resynced room accepts a bid again
    await bidThroughUi(page, 13_000);
  });
});

async function typeAndWait(page: Page, cents: number) {
  await bidInput(page).fill((cents / 100).toFixed(2));
}

test.describe('UC21 visitors use periodic updates', () => {
  test('a visitor tab polls every ~5 s (no socket) and picks up a bid within the polling interval (BR-PERF-03)', async ({ page, auctioneer, bidderA }) => {
    test.setTimeout(60_000);
    const lot = await makeLot(auctioneer.user);
    const polls: number[] = [];
    page.on('request', (r) => { if (r.method() === 'GET' && new URL(r.url()).pathname === API.lot(lot.id)) polls.push(Date.now()); });
    let socketOpened = false;
    page.on('websocket', (ws) => { if (ws.url().includes('/socket.io/')) socketOpened = true; }); // (Vite's own HMR socket does not count)
    await gotoRoom(page, lot.id);
    await expect(connection(page)).toHaveAttribute('data-state', 'polling');
    await expectPrice(page, 10_000); // starting bid, no bids yet
    await expect(historyRows(page)).toHaveCount(0);

    await placeBid(bidderA.user, lot.id, 10_000);
    const placedAt = Date.now();
    await expect(historyRows(page)).toHaveCount(1, { timeout: RULES.VISITOR_POLL_MS + 4_000 });
    await expectPrice(page, 10_000);
    const lag = Date.now() - placedAt;
    expect(lag).toBeLessThanOrEqual(RULES.VISITOR_POLL_MS + 4_000);

    // keep watching until at least three polls happened, and check the cadence
    await expect.poll(() => polls.length, { timeout: 3 * RULES.VISITOR_POLL_MS }).toBeGreaterThanOrEqual(3);
    const gaps = polls.slice(1).map((t, i) => t - polls[i]);
    for (const gap of gaps.slice(-2)) {
      expect(gap).toBeGreaterThan(RULES.VISITOR_POLL_MS - 1_500);
      expect(gap).toBeLessThan(RULES.VISITOR_POLL_MS + 2_500);
    }
    expect(socketOpened).toBe(false);
  });
});
