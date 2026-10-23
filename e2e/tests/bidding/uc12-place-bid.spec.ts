import { API } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { test } from '../../support/fixtures';
import { TID } from '../../support/selectors';
import { createUser, endLot, getLot, getWallet, placeBid, tryBid, uniqueId } from '../../support/scenarios';
import {
  expect, amountText, bidBlocked, bidError, bidInput, bidSubmit, cancelUntouchedLots, expectCents, expectPrice, gotoRoom, gotoRoomLive,
  headerAvailable, historyRows, makeLot, moneyText, priceMin, submitBid, toasts, typeBid, viewerStatus,
} from '../room/ui';

test.afterEach(cancelUntouchedLots);

test.describe('UC12 place a bid: accepted', () => {
  test('the first bid at the starting amount is accepted: toast, leading, history, price and ledger (BR-BID-02, BR-BID-10, BR-WALLET-03)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);

    await expect(bidInput(page)).toHaveValue(amountText(10_000)); // prefilled with the minimum
    await bidSubmit(page).click();

    await expect(toasts(page).filter({ hasText: /bid placed/i })).toBeVisible();
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
    await expect(viewerStatus(page)).toHaveAttribute('data-rank', '1');
    await expectPrice(page, 10_000);
    await expectCents(priceMin(page), 11_000);
    await expect(historyRows(page)).toHaveCount(1);
    await expect(historyRows(page).first()).toContainText('#1');
    await expect(historyRows(page).first()).toContainText('You');
    await expect(bidError(page)).toHaveCount(0);

    const bids = await db.bids(lot.id);
    expect(bids).toHaveLength(1);
    expect(bids[0]).toMatchObject({ seq: 1, bidderId: bidderA.user.id, amountCents: 10_000 });
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ totalCents: 1_000_000, committedCents: 10_000 });
  });
});

test.describe('UC12 place a bid: refusals', () => {
  test('a first bid below the starting amount is refused with the minimum, nothing is recorded (BR-BID-02, BR-BID-06)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);

    await submitBid(page, '90.00');
    await expect(bidError(page)).toHaveAttribute('data-code', 'BID_BELOW_MINIMUM');
    await expect(bidError(page)).toContainText(moneyText(10_000));
    // BR-BID-06: the typed amount stays, no history, no money moved
    await expect(bidInput(page)).toHaveValue('90.00');
    await expect(historyRows(page)).toHaveCount(0);
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'NONE');
    expect(await db.bids(lot.id)).toHaveLength(0);
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ committedCents: 0 });
  });

  test('a later bid below current + increment is refused showing the new minimum, and the typed amount is kept (BR-BID-03)', async ({ auctioneer, bidderA, bidderB, db }) => {
    const lot = await makeLot(auctioneer.user);
    await placeBid(bidderA.user, lot.id, 10_000);
    const { page } = bidderB;
    await gotoRoomLive(page, lot.id);
    await expectPrice(page, 10_000);

    await submitBid(page, '105.00');
    await expect(bidError(page)).toHaveAttribute('data-code', 'BID_BELOW_MINIMUM');
    await expect(bidError(page)).toContainText(moneyText(11_000));
    await expect(bidInput(page)).toHaveValue('105.00');
    await expect(page.getByTestId(TID.room.bidMin)).toContainText(moneyText(11_000));
    expect(await db.bids(lot.id)).toHaveLength(1);
    expect(await db.wallet(bidderB.user.id)).toMatchObject({ committedCents: 0 });

    // typing again clears the message; the exact minimum is accepted
    await typeBid(page, 11_000);
    await expect(bidError(page)).toHaveCount(0);
    await bidSubmit(page).click();
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
    await expectPrice(page, 11_000);
  });

  test('the leader cannot bid again: the form is disabled with an explanation, and the API says BID_ALREADY_LEADING (BR-BID-04)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);
    await submitBid(page, 10_000);
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');

    await expect(page.getByTestId(TID.room.bidForm)).toHaveAttribute('data-blocked', 'LEADING');
    await expect(bidInput(page)).toBeDisabled();
    await expect(bidSubmit(page)).toBeDisabled();
    await expect(bidBlocked(page)).toHaveAttribute('data-reason', 'LEADING');
    await expect(bidBlocked(page)).toContainText(/already winning/i);

    // the server refuses too (not even to raise the own bid)
    const res = await tryBid(bidderA.user, lot.id, 15_000);
    expect(res.status).toBe(409);
    expect(errorCode(res)).toBe('BID_ALREADY_LEADING');
    expect(res.body).toMatchObject({ data: { currentBidCents: 10_000 } });
    expect(await db.bids(lot.id)).toHaveLength(1);
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ committedCents: 10_000 });
  });

  test.describe('insufficient balance', () => {
    test.use({ bidderBalanceCents: 15_000 });
    test('a bid larger than the available balance is refused with available and missing amounts, with a link to add balance (BR-WALLET-05)', async ({ auctioneer, bidderA, db }) => {
      const lot = await makeLot(auctioneer.user);
      const { page } = bidderA;
      await gotoRoomLive(page, lot.id);
      await expectCents(headerAvailable(page), 15_000);

      await submitBid(page, 20_000);
      await expect(bidError(page)).toHaveAttribute('data-code', 'BID_INSUFFICIENT_BALANCE');
      await expect(bidError(page)).toContainText(moneyText(15_000)); // available
      await expect(bidError(page)).toContainText(moneyText(5_000)); // missing
      await expect(page.getByTestId(TID.room.bidDepositLink)).toBeVisible();
      await expect(bidInput(page)).toHaveValue('200.00');

      expect(await db.bids(lot.id)).toHaveLength(0);
      expect(await db.wallet(bidderA.user.id)).toMatchObject({ totalCents: 15_000, committedCents: 0 });
      await expectCents(headerAvailable(page), 15_000);

      // the whole amount must fit: exactly the available balance is fine
      await typeBid(page, 15_000);
      await bidSubmit(page).click();
      await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
      await expectCents(headerAvailable(page), 0);
    });
  });

  test('a lot that has not started shows "not started" and refuses bids with BID_LOT_NOT_STARTED (BR-BID-01)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user, { startsInMs: 3_600_000, durationMs: 7_200_000 });
    expect(lot.state).toBe('SCHEDULED');
    const { page } = bidderA;
    await gotoRoom(page, lot.id);

    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'SCHEDULED');
    await expect(page.getByTestId(TID.room.timer)).toHaveAttribute('data-state', 'SCHEDULED');
    await expect(page.getByTestId(TID.room.bidForm)).toHaveAttribute('data-blocked', 'NOT_STARTED');
    await expect(bidInput(page)).toBeDisabled();
    await expect(bidSubmit(page)).toBeDisabled();
    await expect(bidBlocked(page)).toContainText(/not started/i);

    const res = await tryBid(bidderA.user, lot.id, 10_000);
    expect(res.status).toBe(409);
    expect(errorCode(res)).toBe('BID_LOT_NOT_STARTED');
    expect(res.body).toMatchObject({ data: { startsAt: lot.startsAt } });
    expect(await db.bids(lot.id)).toHaveLength(0);
  });

  test('an ended lot has no bid form and refuses bids with BID_LOT_ENDED (BR-BID-01)', async ({ auctioneer, bidderA, bidderB, clock, db }) => {
    const lot = await makeLot(auctioneer.user, { clock });
    await placeBid(bidderA.user, lot.id, 10_000);
    await endLot(clock, lot, auctioneer.user);

    await gotoRoom(bidderB.page, lot.id);
    await expect(bidderB.page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'ENDED');
    await expect(bidInput(bidderB.page)).toHaveCount(0);
    await expect(bidSubmit(bidderB.page)).toHaveCount(0);
    await expect(bidderB.page.getByTestId(TID.room.resultPanel)).toBeVisible();

    const res = await tryBid(bidderB.user, lot.id, 12_000);
    expect(res.status).toBe(409);
    expect(errorCode(res)).toBe('BID_LOT_ENDED');
    expect(await db.bids(lot.id)).toHaveLength(1);
    expect(await db.wallet(bidderB.user.id)).toMatchObject({ committedCents: 0 });
  });

  test('a cancelled lot shows the cancelled notice and refuses bids with BID_LOT_CANCELLED (BR-LOT-07)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    await auctioneer.user.api.postJson(API.lotCancel(lot.id));

    await gotoRoom(bidderA.page, lot.id);
    await expect(bidderA.page.getByTestId(TID.room.cancelled)).toBeVisible();
    await expect(bidInput(bidderA.page)).toHaveCount(0);

    const res = await tryBid(bidderA.user, lot.id, 10_000);
    expect(res.status).toBe(409);
    expect(errorCode(res)).toBe('BID_LOT_CANCELLED');
    expect(await db.bids(lot.id)).toHaveLength(0);
  });

  test('an auctioneer sees the room read-only with an explanation, and the API says BID_AUCTIONEER_NOT_ALLOWED (BR-BID-05)', async ({ auctioneer, db }) => {
    const other = await createUser({ role: 'auctioneer' });
    const lot = await makeLot(other);
    const { page } = auctioneer;
    await gotoRoom(page, lot.id);

    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'AUCTIONEER');
    await expect(page.getByTestId(TID.room.bidForm)).toHaveAttribute('data-blocked', 'AUCTIONEER');
    await expect(bidInput(page)).toBeDisabled();
    await expect(bidSubmit(page)).toBeDisabled();
    await expect(bidBlocked(page)).toContainText(/auctioneer accounts cannot place bids/i);

    const res = await tryBid(auctioneer.user, lot.id, 10_000);
    expect(res.status).toBe(403);
    expect(errorCode(res)).toBe('BID_AUCTIONEER_NOT_ALLOWED');
    expect(await db.bids(lot.id)).toHaveLength(0);
  });

  test('a visitor calling the API gets AUTH_REQUIRED (401) (BR-BID-05)', async ({ auctioneer, visitorApi }) => {
    const lot = await makeLot(auctioneer.user);
    const res = await visitorApi.post(API.lotBids(lot.id), { amountCents: 10_000 });
    expect(res.status).toBe(401);
    expect(errorCode(res)).toBe('AUTH_REQUIRED');
  });

  test('an invalid amount is rejected before anything is sent (BID_INVALID_AMOUNT) and the API agrees (BR-BID-07)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    const { page } = bidderA;
    const posts: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith(API.lotBids(lot.id))) posts.push(r.url()); });
    await gotoRoomLive(page, lot.id);

    for (const bad of ['abc', '0', '0,00', '-10.00', '']) {
      await submitBid(page, bad);
      await expect(bidError(page)).toHaveAttribute('data-code', 'BID_INVALID_AMOUNT');
      await expect(bidInput(page)).toHaveValue(bad);
    }
    expect(posts).toHaveLength(0);
    expect(await db.bids(lot.id)).toHaveLength(0);

    for (const bad of [0, -500]) {
      const res = await tryBid(bidderA.user, lot.id, bad);
      expect(res.status).toBe(400);
      expect(errorCode(res)).toBe('BID_INVALID_AMOUNT');
    }
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ committedCents: 0 });
  });

  test('checks run in the documented order: the first failing one is reported (BR-BID-07)', async ({ auctioneer, bidderA, bidderB }) => {
    const poor = await createUser({ role: 'bidder', balanceCents: 5_000 });
    const lot = await makeLot(auctioneer.user);
    await placeBid(bidderA.user, lot.id, 10_000);
    // the leader bidding below the minimum: "already leading" comes first
    expect(errorCode(await tryBid(bidderA.user, lot.id, 10_500))).toBe('BID_ALREADY_LEADING');
    // below the minimum AND without balance: "below minimum" comes first
    expect(errorCode(await tryBid(poor, lot.id, 10_500))).toBe('BID_BELOW_MINIMUM');
    // right amount but without balance
    expect(errorCode(await tryBid(poor, lot.id, 11_000))).toBe('BID_INSUFFICIENT_BALANCE');
    expect((await getWallet(poor)).committedCents).toBe(0);
    // invalid amount before everything (even before the lot state)
    expect(errorCode(await tryBid(bidderB.user, lot.id, 0))).toBe('BID_INVALID_AMOUNT');
  });
});

test.describe('UC12 place a bid: duplicates and races', () => {
  test('a double click sends a single request and records a single bid (BR-BID-09)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    const { page } = bidderA;
    const posts: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith(API.lotBids(lot.id))) posts.push(r.url()); });
    await gotoRoomLive(page, lot.id);

    await typeBid(page, 10_000);
    await bidSubmit(page).dblclick();
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
    await expect(historyRows(page)).toHaveCount(1);
    await expect(bidError(page)).toHaveCount(0);

    expect(posts).toHaveLength(1);
    expect(await db.bids(lot.id)).toHaveLength(1);
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ committedCents: 10_000 });
  });

  test('resending the same idempotency key returns the original bid, with no second bid, ledger entry or money moved (BR-BID-09)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    const key = `idem-${uniqueId()}-${uniqueId()}`;
    const first = await placeBid(bidderA.user, lot.id, 10_000, key);
    const ledgerBefore = (await db.walletEntries(bidderA.user.id)).length;
    const again = await placeBid(bidderA.user, lot.id, 10_000, key);

    expect(again.bid).toMatchObject({ seq: first.bid.seq, amountCents: 10_000, pseudonym: first.bid.pseudonym });
    expect(await db.bids(lot.id)).toHaveLength(1);
    expect((await db.walletEntries(bidderA.user.id)).length).toBe(ledgerBefore);
    expect((await getLot(bidderA.user, lot.id)).bidCount).toBe(1);
    expect(await db.wallet(bidderA.user.id)).toMatchObject({ committedCents: 10_000 });
  });

  test('two bidders submit the same amount at once: exactly one is accepted, the other sees the new minimum and keeps the amount (BR-BID-08)', async ({ auctioneer, bidderA, bidderB, db }) => {
    const opener = await createUser({ role: 'bidder', balanceCents: 100_000 });
    const lot = await makeLot(auctioneer.user);
    await placeBid(opener, lot.id, 11_000); // minimum is now 120.00, so 125.00 is a typed (not prefilled) amount
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    await Promise.all([bidderA, bidderB].map((b) => expectPrice(b.page, 11_000)));
    for (const b of [bidderA, bidderB]) await typeBid(b.page, 12_500);

    await Promise.all([bidSubmit(bidderA.page).click(), bidSubmit(bidderB.page).click()]);

    // exactly one more bid in the database, at 125.00, and whoever got it leads
    await expect.poll(async () => (await db.bids(lot.id)).length).toBe(2);
    const bids = await db.bids(lot.id);
    expect(bids.map((b) => b.amountCents)).toEqual([11_000, 12_500]);
    const winner = bids[1].bidderId === bidderA.user.id ? bidderA : bidderB;
    const loser = winner === bidderA ? bidderB : bidderA;
    expect([bidderA.user.id, bidderB.user.id]).toContain(bids[1].bidderId);

    await expect(viewerStatus(winner.page)).toHaveAttribute('data-status', 'LEADING');
    await expect(bidError(loser.page)).toHaveAttribute('data-code', 'BID_BELOW_MINIMUM');
    await expect(bidError(loser.page)).toContainText(moneyText(13_500));
    await expect(bidInput(loser.page)).toHaveValue('125.00');
    await expect(viewerStatus(loser.page)).toHaveAttribute('data-status', 'NONE');
    await expectPrice(loser.page, 12_500);
    expect(await db.wallet(loser.user.id)).toMatchObject({ committedCents: 0 });
    expect(await db.wallet(winner.user.id)).toMatchObject({ committedCents: 12_500 });
    expect(await db.wallet(opener.id)).toMatchObject({ committedCents: 0 }); // released when outbid
  });

  test('simultaneous API bids from many bidders keep the sequence strictly increasing and a single leader (BR-BID-08, BR-BID-10)', async ({ auctioneer, db }) => {
    const lot = await makeLot(auctioneer.user);
    const bidders = await Promise.all(Array.from({ length: 6 }, () => createUser({ role: 'bidder', balanceCents: 100_000 })));
    const results = await Promise.all(bidders.map((b) => tryBid(b, lot.id, 10_000)));

    // everyone asked for the starting amount: only the first to take the lot lock is accepted
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok)) expect(errorCode(r)).toBe('BID_BELOW_MINIMUM');
    const bids = await db.bids(lot.id);
    expect(bids.map((b) => b.seq)).toEqual([1]);
    const committed = await Promise.all(bidders.map((b) => db.wallet(b.id).then((w) => w!.committedCents)));
    expect(committed.filter((c) => c > 0)).toEqual([10_000]);
  });
});

test.describe('UC12 place a bid: Portuguese interface', () => {
  test.use({ locale: 'pt-BR' });
  test('refusals and the leading state read in Portuguese with the typed amount kept', async ({ auctioneer, bidderA }) => {
    const lot = await makeLot(auctioneer.user);
    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);

    await submitBid(page, '90,00');
    await expect(bidError(page)).toHaveAttribute('data-code', 'BID_BELOW_MINIMUM');
    await expect(bidError(page)).toContainText(/lance|mínimo/i);
    await expect(bidError(page)).toContainText(moneyText(10_000));
    await expect(bidInput(page)).toHaveValue('90,00');

    await typeBid(page, '100,00');
    await bidSubmit(page).click();
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
    await expect(historyRows(page).first()).toContainText('Você');
    await expect(bidBlocked(page)).toContainText(/ganhando/i);
  });
});
