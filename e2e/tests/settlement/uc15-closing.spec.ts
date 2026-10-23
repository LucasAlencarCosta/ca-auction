import { API } from '@leiloes/shared';
import { expect, test } from '../../support/fixtures';
import { createLot, createUser, endLot, getLot, getWallet, leaveRemaining, placeBid, postLot } from '../../support/scenarios';
import { errorCode } from '../../support/api';
import { ROUTES, TID } from '../../support/selectors';
import {
  centsOf, endLotWithBrowsers, expectNoReload, gotoRoomLive, makeShortLot, markNoReload, receiptCodeOf, resultPanel, viewerStatus,
} from './ui';

/**
 * UC15 Closing and settlement (BR-SETTLE-01..05, BR-TIME-05, BR-LOT-05, BR-LOT-10, US-SET-01..06/11, US-RT-10).
 * Every test owns the clock (exclusive fixture) and ends its own short lot with `clock.setNow` + `runCloser`; nothing waits real time.
 */
test.describe('UC15 closing and settlement', () => {
  test('lot with a winner: balances move, outcome SOLD, receipt issued, and the open room shows "You won" without a reload (BR-SETTLE-01/03/05)', async ({ clock, auctioneer, bidderA, bidderB, db }) => {
    const lot = await makeShortLot(auctioneer.user, clock, { startingBidCents: centsOf(100), minIncrementCents: centsOf(10) });
    await placeBid(bidderA.user, lot.id, centsOf(100));
    await placeBid(bidderB.user, lot.id, centsOf(150));

    // both bidders and a visitor sit in the room while the lot closes
    const { page: pa } = bidderA;
    const { page: pb } = bidderB;
    await gotoRoomLive(pa, lot.id);
    await gotoRoomLive(pb, lot.id);
    await markNoReload(pb);
    await expect(viewerStatus(pb)).toHaveAttribute('data-status', 'LEADING');
    await expect(resultPanel(pb)).toHaveCount(0);

    expect(await getWallet(bidderB.user)).toMatchObject({ totalCents: 1_000_000, committedCents: centsOf(150) });
    const closed = await endLotWithBrowsers(clock, lot, bidderB.user, bidderA, bidderB, auctioneer);

    // state in the API and in the database
    expect(closed).toMatchObject({ state: 'ENDED', outcome: 'SOLD', finalCents: centsOf(150) });
    const row = await db.lot(lot.id);
    expect(row).toMatchObject({ outcome: 'SOLD', finalCents: centsOf(150), winnerId: bidderB.user.id });
    expect(row.closedAt).toBeTruthy();

    // money: winner debited (committed leaves AND total drops), loser untouched, auctioneer credited 100%
    expect(await getWallet(bidderB.user)).toEqual({ totalCents: 1_000_000 - centsOf(150), committedCents: 0, availableCents: 1_000_000 - centsOf(150) });
    expect(await getWallet(bidderA.user)).toEqual({ totalCents: 1_000_000, committedCents: 0, availableCents: 1_000_000 });
    expect(await db.wallet(auctioneer.user.id)).toMatchObject({ totalCents: centsOf(150), committedCents: 0 });
    const winnerEntries = (await db.walletEntries(bidderB.user.id)).map((e) => e.type);
    expect(winnerEntries.filter((t) => t === 'SETTLEMENT_DEBIT')).toHaveLength(1);
    const sellerEntries = await db.walletEntries(auctioneer.user.id);
    expect(sellerEntries.map((e) => [e.type, e.amountCents])).toEqual([['SETTLEMENT_CREDIT', centsOf(150)]]);

    // the receipt exists, belongs to the winner and carries the final value
    const receipt = await db.receipt(lot.id);
    expect(receipt).toMatchObject({ amountCents: centsOf(150), winnerId: bidderB.user.id, sellerId: auctioneer.user.id, bidCount: 2 });
    expect(receipt.code).toBe(await receiptCodeOf(lot, bidderB.user));
    // only the winner is told the code
    expect((await getLot(bidderA.user, lot.id)).receiptCode).toBeNull();

    // the winner's room switched by itself (realtime lot:closed): "You won" with a receipt link; the loser sees the sale, not the receipt
    await expect(resultPanel(pb)).toHaveAttribute('data-outcome', 'SOLD');
    await expect(resultPanel(pb)).toHaveAttribute('data-won', 'true');
    await expect(pb.getByTestId(TID.room.resultAmount)).toHaveAttribute('data-cents', String(centsOf(150)));
    await expect(pb.getByTestId(TID.room.resultReceiptLink)).toHaveAttribute('href', `/receipts/${receipt.code}`);
    await expect(viewerStatus(pb)).toHaveCount(0); // the standing banner belongs to open lots; the result panel replaces it
    await expectNoReload(pb);

    await expect(resultPanel(pa)).toHaveAttribute('data-outcome', 'SOLD');
    await expect(resultPanel(pa)).toHaveAttribute('data-won', 'false');
    await expect(pa.getByTestId(TID.room.resultReceiptLink)).toHaveCount(0);

    // the closing is part of the audited history (BR-AUD-07)
    const audit = await db.auditEntries(lot.id);
    expect(audit.map((e) => e.type)).toEqual(['BID', 'BID', 'CLOSED']);
    expect(audit[2].payload).toMatchObject({ outcome: 'SOLD', winnerId: bidderB.user.id, finalCents: centsOf(150) });
  });

  test('lot without bids closes UNSOLD: no money moves, no receipt, the room says so (BR-SETTLE-02)', async ({ clock, auctioneer, bidderA, db }) => {
    const lot = await makeShortLot(auctioneer.user, clock);
    await gotoRoomLive(bidderA.page, lot.id);
    await markNoReload(bidderA.page);

    const closed = await endLotWithBrowsers(clock, lot, bidderA.user, bidderA);
    expect(closed).toMatchObject({ state: 'ENDED', outcome: 'UNSOLD', finalCents: null, receiptCode: null });
    expect(await db.lot(lot.id)).toMatchObject({ outcome: 'UNSOLD', winnerId: null, finalCents: null });
    expect(await db.receipt(lot.id)).toBeNull();

    // nobody moved: bidder untouched, auctioneer has no wallet movement at all
    expect(await getWallet(bidderA.user)).toEqual({ totalCents: 1_000_000, committedCents: 0, availableCents: 1_000_000 });
    expect(await db.walletEntries(auctioneer.user.id)).toHaveLength(0);
    expect((await db.wallet(auctioneer.user.id))?.totalCents ?? 0).toBe(0);
    expect((await db.walletEntries(bidderA.user.id)).map((e) => e.type)).toEqual(['DEPOSIT']);

    const audit = await db.auditEntries(lot.id);
    expect(audit.map((e) => e.type)).toEqual(['CLOSED']);
    expect(audit[0].payload).toMatchObject({ outcome: 'UNSOLD', winnerId: null, finalCents: null });

    await expect(resultPanel(bidderA.page)).toHaveAttribute('data-outcome', 'UNSOLD');
    await expect(bidderA.page.getByTestId(TID.room.resultReceiptLink)).toHaveCount(0);
    await expectNoReload(bidderA.page);

    // it shows as "No winner" in the auctioneer's panel
    await auctioneer.page.goto(ROUTES.seller);
    await expect(auctioneer.page.getByTestId(TID.seller.result)).toContainText(/no winner/i);
    await expect(auctioneer.page.getByTestId(TID.seller.statReceived).locator('[data-cents]')).toHaveAttribute('data-cents', '0');
  });

  test('an extended lot does not close at the original end, only at the new one (BR-TIME-01, BR-SETTLE-01)', async ({ clock, auctioneer, bidderA, bidderB, db }) => {
    let lot = await makeShortLot(auctioneer.user, clock);
    await placeBid(bidderA.user, lot.id, centsOf(100));
    const originalEnd = new Date(lot.endsAt).getTime();
    await leaveRemaining(clock, lot, 60_000);
    await placeBid(bidderB.user, lot.id, centsOf(110)); // inside the window: +2 min
    lot = await getLot(auctioneer.user, lot.id);
    expect(new Date(lot.endsAt).getTime()).toBe(originalEnd + 2 * 60_000);
    expect(lot.extendedMs).toBe(2 * 60_000);

    // original end passed: still live, nothing settled (the automatic ticker runs every second, so wait past a few ticks)
    await clock.setNow(new Date(originalEnd + 1_000));
    expect(await clock.runCloser()).toBe(0);
    await new Promise((r) => setTimeout(r, 2_500)); // negative check: the 1 s ticker must NOT close it
    expect((await getLot(auctioneer.user, lot.id)).state).toBe('LIVE');
    expect(await db.receipt(lot.id)).toBeNull();
    expect(await getWallet(bidderB.user)).toMatchObject({ committedCents: centsOf(110), totalCents: 1_000_000 });

    // one second before the new end: still live
    await clock.setNow(new Date(originalEnd + 2 * 60_000 - 1_000));
    expect(await clock.runCloser()).toBe(0);
    expect((await getLot(auctioneer.user, lot.id)).state).toBe('LIVE');

    // past the new end: closed and settled for the last bid
    const closed = await endLot(clock, lot, auctioneer.user);
    expect(closed).toMatchObject({ state: 'ENDED', outcome: 'SOLD', finalCents: centsOf(110) });
    expect(await getWallet(bidderB.user)).toMatchObject({ totalCents: 1_000_000 - centsOf(110), committedCents: 0 });
    expect(await getWallet(bidderA.user)).toMatchObject({ totalCents: 1_000_000, committedCents: 0 });
    expect(await db.receipt(lot.id)).toMatchObject({ amountCents: centsOf(110), winnerId: bidderB.user.id });
    // the extension is in the audit history before the closing
    expect((await db.auditEntries(lot.id)).map((e) => e.type)).toEqual(['BID', 'BID', 'EXTENSION', 'CLOSED']);
  });

  // API-only scenarios share ONE exclusive clock hold (each exclusive test makes every other test wait, see support/gate.ts)
  test('closing edge cases: end instant, nobody connected, never twice, item freed (BR-BID-01, BR-TIME-05, BR-SETTLE-03, BR-LOT-10)', async ({ clock, auctioneer, bidderA, bidderB, db }) => {
    await test.step('a bid at the very end instant is refused and the lot closes for the previous leader (BR-BID-01, BR-SETTLE-01)', async () => {
      const lot = await makeShortLot(auctioneer.user, clock);
      await placeBid(bidderA.user, lot.id, centsOf(100));
      await clock.setNow(new Date(lot.endsAt)); // exactly the end: exclusive
      const late = await bidderB.user.api.post(API.lotBids(lot.id), { amountCents: centsOf(500) });
      expect(late.ok).toBe(false);
      expect(errorCode(late)).toBe('BID_LOT_ENDED');
      const closed = await endLot(clock, lot, auctioneer.user);
      expect(closed).toMatchObject({ outcome: 'SOLD', finalCents: centsOf(100) });
      expect(await getWallet(bidderB.user)).toMatchObject({ totalCents: 1_000_000, committedCents: 0 });
    });
    await test.step('closing works with nobody connected: only the API and the clock are used (BR-TIME-05, BR-SETTLE-03)', async () => {
      // no browser at all: users created through the API only
      const seller = await createUser({ role: 'auctioneer' });
      const a = await createUser({ role: 'bidder', balanceCents: centsOf(500) });
      const b = await createUser({ role: 'bidder', balanceCents: centsOf(500) });
      const lot = await makeShortLot(seller, clock);
      await placeBid(a, lot.id, centsOf(100));
      await placeBid(b, lot.id, centsOf(120));

      await clock.setNow(new Date(new Date(lot.endsAt).getTime() + 1_000));
      // the automatic ticker or the manual closer: either way, exactly one settlement
      await clock.runCloser();
      await expect.poll(async () => (await getLot(a, lot.id)).state).toBe('ENDED');

      expect(await getLot(a, lot.id)).toMatchObject({ outcome: 'SOLD', finalCents: centsOf(120) });
      expect(await getWallet(b)).toEqual({ totalCents: centsOf(380), committedCents: 0, availableCents: centsOf(380) });
      expect(await getWallet(a)).toEqual({ totalCents: centsOf(500), committedCents: 0, availableCents: centsOf(500) });
      expect(await db.wallet(seller.id)).toMatchObject({ totalCents: centsOf(120) });
      expect(await db.receipt(lot.id)).toMatchObject({ amountCents: centsOf(120) });
    });
    await test.step('closing twice never settles twice, even with concurrent runs (BR-SETTLE-03)', async () => {
      const before = { bidder: (await getWallet(bidderA.user)).totalCents, seller: (await db.wallet(auctioneer.user.id))?.totalCents ?? 0 };
      const lot = await makeShortLot(auctioneer.user, clock);
      await placeBid(bidderA.user, lot.id, centsOf(100));
      await clock.setNow(new Date(new Date(lot.endsAt).getTime() + 1_000));
      await Promise.all([clock.runCloser(), clock.runCloser(), clock.runCloser()]);
      await expect.poll(async () => (await getLot(auctioneer.user, lot.id)).state).toBe('ENDED');
      expect(await clock.runCloser()).toBe(0);
      expect(await clock.runCloser()).toBe(0);

      expect(await getWallet(bidderA.user)).toMatchObject({ totalCents: before.bidder - centsOf(100), committedCents: 0 }); // debited exactly once
      expect((await db.wallet(auctioneer.user.id))?.totalCents).toBe(before.seller + centsOf(100)); // credited exactly once
      expect(await db.count('wallet_entries', `"lotId" = $1 AND type = 'SETTLEMENT_DEBIT'`, [lot.id])).toBe(1);
      expect(await db.count('wallet_entries', `"lotId" = $1 AND type = 'SETTLEMENT_CREDIT'`, [lot.id])).toBe(1);
      expect(await db.count('receipts', '"lotId" = $1', [lot.id])).toBe(1);
      expect(await db.count('audit_entries', `"lotId" = $1 AND type = 'CLOSED'`, [lot.id])).toBe(1);
    });
    await test.step('after closing, the item is free for a new lot (BR-LOT-10), and bidding on the ended lot is refused', async () => {
      const lot = await makeShortLot(auctioneer.user, clock);
      const item = { sourceItemId: (await db.lot(lot.id)).sourceItemId as string };
      await placeBid(bidderA.user, lot.id, centsOf(100));

      // while it is live the same item cannot be listed again
      const dup = await postLot({ seller: auctioneer.user, clock, sourceItemId: item.sourceItemId });
      expect(errorCode(dup)).toBe('LOT_ITEM_ALREADY_AUCTIONED');

      await endLot(clock, lot, auctioneer.user);
      const refused = await bidderB.user.api.post(API.lotBids(lot.id), { amountCents: centsOf(900) });
      expect(errorCode(refused)).toBe('BID_LOT_ENDED');

      const again = await createLot({ seller: auctioneer.user, clock, sourceItemId: item.sourceItemId, durationMs: 10 * 60_000 });
      expect(again.id).not.toBe(lot.id);
      expect(again.state).toBe('LIVE');
    });
  });
});
