import { RULES } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { test } from '../../support/fixtures';
import { getLot, leaveRemaining, MINUTE, placeBid, tryBid } from '../../support/scenarios';
import { TID } from '../../support/selectors';
import {
  bidInput, bidThroughUi, cancelUntouchedLots, connection, expect, expectPrice, gotoRoomLive, makeLot, refreshReadPass, timer, toasts, viewerStatus,
} from '../room/ui';

/**
 * UC14 / BR-TIME-01..04: every test controls the server clock (exclusive fixture), so none of them waits real time.
 * Lots last 10 minutes: long enough to stay LIVE while the page loads, short enough to put the clock near the end.
 */
test.afterEach(cancelUntouchedLots);

const TEN_MIN = 10 * MINUTE;
const remaining = async (page: import('@playwright/test').Page) => Number(await timer(page).getAttribute('data-remaining-ms'));

test.describe('UC14 anti-sniping extension', () => {
  test('a bid with 1:30 left moves the end +2 min: the end is exact, the timer shows the badge and a toast announces it (BR-TIME-01/03)', async ({ clock, auctioneer, bidderA }) => {
    const lot = await makeLot(auctioneer.user, { clock, durationMs: TEN_MIN });
    await leaveRemaining(clock, lot, 90_000);
    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);
    expect(await remaining(page)).toBeLessThanOrEqual(90_000);
    expect(await remaining(page)).toBeGreaterThan(60_000);
    await expect(page.getByTestId(TID.room.extensionBadge)).toHaveCount(0);

    await bidThroughUi(page, 10_000);

    // exact: original end + 2:00 (option B, from the current end, not from now)
    const after = await getLot(bidderA.user, lot.id);
    expect(new Date(after.endsAt).getTime()).toBe(new Date(lot.endsAt).getTime() + RULES.EXTENSION_STEP_MS);
    expect(after.extendedMs).toBe(RULES.EXTENSION_STEP_MS);
    // the room tells the user: badge, toast and the running total
    await expect(page.getByTestId(TID.room.extensionBadge)).toBeVisible();
    await expect(page.getByTestId(TID.room.extensionBadge)).toHaveText(/\+2 min/);
    await expect(toasts(page).filter({ hasText: /lot extended/i })).toBeVisible();
    await expect(page.getByTestId(TID.room.extendedTotal)).toContainText('2 min');
    // about 3:30 left now (1:30 + 2:00, minus the seconds the test spent)
    const left = await remaining(page);
    expect(left).toBeGreaterThan(150_000);
    expect(left).toBeLessThanOrEqual(210_000);
  });

  test('a bid with 5:00 left does not move the end and shows no extension notice (BR-TIME-01)', async ({ clock, auctioneer, bidderA }) => {
    const lot = await makeLot(auctioneer.user, { clock, durationMs: TEN_MIN });
    await leaveRemaining(clock, lot, 5 * MINUTE);
    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);

    await bidThroughUi(page, 10_000);

    const after = await getLot(bidderA.user, lot.id);
    expect(after.endsAt).toBe(lot.endsAt);
    expect(after.extendedMs).toBe(0);
    await expect(page.getByTestId(TID.room.extensionBadge)).toHaveCount(0);
    await expect(toasts(page).filter({ hasText: /lot extended/i })).toHaveCount(0);
    await expect(page.getByTestId(TID.room.extendedTotal)).toHaveCount(0);
    expect(await remaining(page)).toBeLessThanOrEqual(5 * MINUTE);
  });

  test('exactly 2:00 left is still inside the window; just outside it does not extend (BR-TIME-01)', async ({ clock, auctioneer, bidderA, bidderB }) => {
    const lot = await makeLot(auctioneer.user, { clock, durationMs: TEN_MIN });
    await leaveRemaining(clock, lot, RULES.EXTENSION_WINDOW_MS + 20_000);
    const outside = await placeBid(bidderA.user, lot.id, 10_000);
    expect(outside.lot.endsAt).toBe(lot.endsAt);
    await leaveRemaining(clock, lot, RULES.EXTENSION_WINDOW_MS - 2_000);
    const inside = await placeBid(bidderB.user, lot.id, 11_000);
    expect(new Date(inside.lot.endsAt).getTime()).toBe(new Date(lot.endsAt).getTime() + RULES.EXTENSION_STEP_MS);
  });

  test('repeated extensions stop at the 10-minute cap: the end stops moving, bids are still accepted and the room explains it (BR-TIME-02)', async ({ clock, auctioneer, bidderA, bidderB }) => {
    const lot = await makeLot(auctioneer.user, { clock, durationMs: TEN_MIN });
    const original = new Date(lot.endsAt).getTime();
    const bidders = [bidderA, bidderB];
    // bidderA's page watches live, without ever reloading
    await gotoRoomLive(bidderA.page, lot.id);
    let current = lot;
    let amount = 10_000;

    for (let i = 1; i <= 5; i++) {
      await leaveRemaining(clock, current, 60_000);
      const who = bidders[(i - 1) % 2];
      const res = await placeBid(who.user, lot.id, amount);
      expect(new Date(res.lot.endsAt).getTime()).toBe(new Date(current.endsAt).getTime() + RULES.EXTENSION_STEP_MS);
      expect(res.lot.extendedMs).toBe(i * RULES.EXTENSION_STEP_MS);
      current = res.lot;
      amount += 1_000;
      if (i === 1) {
        await expect(bidderA.page.getByTestId(TID.room.extensionBadge)).toBeVisible(); // pushed over the socket
        await expect(bidderA.page.getByTestId(TID.room.capNote)).toHaveCount(0);
      }
    }
    expect(new Date(current.endsAt).getTime()).toBe(original + TEN_MIN);

    // the sixth bid, inside the window, after the cap: accepted, same end
    await leaveRemaining(clock, current, 60_000);
    const sixth = await placeBid(bidderB.user, lot.id, amount);
    expect(sixth.bid.seq).toBe(6);
    expect(sixth.lot.endsAt).toBe(current.endsAt);
    expect(sixth.lot.extendedMs).toBe(TEN_MIN);

    await expectPrice(bidderA.page, amount);
    await expect(bidderA.page.getByTestId(TID.room.capNote)).toBeVisible();
    await expect(bidderA.page.getByTestId(TID.room.extendedTotal)).toContainText('10 min');
    // still LIVE, still accepting bids from a non-leader (UI form enabled for A, who is outbid)
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-status', 'OUTBID');
    await expect(bidInput(bidderA.page)).toBeEnabled();
    const seventh = await placeBid(bidderA.user, lot.id, amount + 1_000);
    expect(seventh.lot.endsAt).toBe(current.endsAt);
  });

  test('a bid at the end instant is refused with BID_LOT_ENDED, one made a moment before is accepted (BR-BID-01)', async ({ clock, auctioneer, bidderA, bidderB, db }) => {
    const lot = await makeLot(auctioneer.user, { clock, durationMs: TEN_MIN });
    const { page } = bidderB;
    await gotoRoomLive(page, lot.id);
    await placeBid(bidderA.user, lot.id, 10_000);

    // 1.5 s before the end: accepted (and extended, it is inside the window)
    await clock.setNow(new Date(new Date(lot.endsAt).getTime() - 1_500));
    const last = await placeBid(bidderB.user, lot.id, 11_000);
    const newEnd = new Date(last.lot.endsAt).getTime();
    expect(newEnd).toBe(new Date(lot.endsAt).getTime() + RULES.EXTENSION_STEP_MS);

    // the clock reaches the CURRENT end exactly: the end is exclusive
    await refreshReadPass(bidderB); // the open page re-reads the lot when it closes; its pass is older than 4 server minutes
    await clock.setNow(new Date(newEnd));
    const refused = await tryBid(bidderA.user, lot.id, 12_000);
    expect(refused.status).toBe(409);
    expect(errorCode(refused)).toBe('BID_LOT_ENDED');
    expect(await db.bids(lot.id)).toHaveLength(2);
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ committedCents: 0 });

    // the open room flips to "ended" by itself, with no reload and no bid form
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'ENDED');
    await expect(bidInput(page)).toHaveCount(0);
    await expect(page.getByTestId(TID.room.resultPanel)).toHaveAttribute('data-outcome', 'SOLD');
    await expect(connection(page)).toHaveCount(0);
  });
});
