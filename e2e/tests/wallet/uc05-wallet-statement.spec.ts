import { API } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { expect, test } from '../../support/fixtures';
import { getWallet, placeBid, tryBid, uniqueId } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import {
  centsOf, expectLedger, endLotWithBrowsers, expectNoReload, expectWallet, gotoRoomLive, gotoWallet, ledgerRows, makeLot, makeShortLot, markNoReload, viewerStatus,
} from '../settlement/ui';

/**
 * UC05 Wallet and statement (BR-WALLET-01/03/04/07/08, BR-SETTLE-01, US-WAL-01/02/04/05/08, US-RT-05).
 * The numbers follow the F02 acceptance: deposit 500 -> 500/0/500; lead with 200 -> 500/200/300; outbid -> 500/0/500; win 200 -> total 300.
 */
test.use({ bidderBalanceCents: 0 });

test.describe('UC05 balances and ledger', () => {
  test('deposit 500, lead with 200, get outbid: total/committed/available and the ledger follow, live and without reload (BR-WALLET-01/03/04/07)', async ({ auctioneer, bidderA, bidderB }) => {
    // B has money to outbid; A starts empty and deposits through the real form
    await bidderB.user.api.postJson(API.walletDeposit, { amountCents: centsOf(1_000), idempotencyKey: `b-${uniqueId()}-${uniqueId()}` });
    const lot = await makeLot(auctioneer.user, { startingBidCents: centsOf(200), minIncrementCents: centsOf(10) });
    const { page } = bidderA;

    await gotoWallet(page);
    await markNoReload(page);
    await expectWallet(page, { total: 0, committed: 0, available: 0 });

    // 1) deposit 500 -> 500/0/500
    await page.getByTestId(TID.payments.depositInput).fill('500.00');
    await page.getByTestId(TID.payments.depositSubmit).click();
    await expectWallet(page, { total: centsOf(500), committed: 0, available: centsOf(500) });
    await expectLedger(page, [['DEPOSIT', centsOf(500)]]);

    // 2) A leads with 200 (placed elsewhere, as another tab would) -> 500/200/300, pushed to this open page
    await placeBid(bidderA.user, lot.id, centsOf(200));
    await expectWallet(page, { total: centsOf(500), committed: centsOf(200), available: centsOf(300) });
    await expectLedger(page, [['COMMIT', centsOf(200)], ['DEPOSIT', centsOf(500)]]);
    await expect(ledgerRows(page).first().getByTestId(TID.payments.ledgerLot)).toHaveText(lot.title); // the row names the lot
    await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', String(centsOf(300))); // header = available

    // 3) B outbids -> A is released: 500/0/500 and a RELEASE row, still without a reload
    await placeBid(bidderB.user, lot.id, centsOf(210));
    await expectWallet(page, { total: centsOf(500), committed: 0, available: centsOf(500) });
    await expectLedger(page, [['RELEASE', centsOf(200)], ['COMMIT', centsOf(200)], ['DEPOSIT', centsOf(500)]]);
    await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', String(centsOf(500)));
    await expectNoReload(page);

    // the API reports the same figures
    expect(await getWallet(bidderA.user)).toEqual({ totalCents: centsOf(500), committedCents: 0, availableCents: centsOf(500) });
    expect(await getWallet(bidderB.user)).toEqual({ totalCents: centsOf(1_000), committedCents: centsOf(210), availableCents: centsOf(790) });
  });

  test('committed adds up across lots, available never goes negative and a refused bid leaves no ledger row (BR-WALLET-05/06/07)', async ({ auctioneer, bidderA }) => {
    await bidderA.user.api.postJson(API.walletDeposit, { amountCents: centsOf(500), idempotencyKey: `a-${uniqueId()}-${uniqueId()}` });
    const lot1 = await makeLot(auctioneer.user, { startingBidCents: centsOf(300) });
    const lot2 = await makeLot(auctioneer.user, { startingBidCents: centsOf(150) });
    const lot3 = await makeLot(auctioneer.user, { startingBidCents: centsOf(100) });

    await placeBid(bidderA.user, lot1.id, centsOf(300));
    await placeBid(bidderA.user, lot2.id, centsOf(150));
    // only R$ 50.00 left: a R$ 100 bid is refused for balance, with the missing amount
    const refused = await tryBid(bidderA.user, lot3.id, centsOf(100));
    expect(errorCode(refused)).toBe('BID_INSUFFICIENT_BALANCE');
    expect((refused.body as any).data).toMatchObject({ availableCents: centsOf(50), missingCents: centsOf(50) });

    await gotoWallet(bidderA.page);
    await expectWallet(bidderA.page, { total: centsOf(500), committed: centsOf(450), available: centsOf(50) });
    await expectLedger(bidderA.page, [['COMMIT', centsOf(150)], ['COMMIT', centsOf(300)], ['DEPOSIT', centsOf(500)]]);
  });

  test('a new account sees an empty statement, then a paginated one (12 per page, newest first)', async ({ bidderA }) => {
    const { page } = bidderA;
    await gotoWallet(page);
    await expect(ledgerRows(page)).toHaveCount(0);
    await expect(page.getByTestId(TID.payments.ledgerEmpty)).toBeVisible();

    for (let i = 1; i <= 13; i++) {
      await bidderA.user.api.postJson(API.walletDeposit, { amountCents: i * 100, idempotencyKey: `p-${i}-${uniqueId()}-${uniqueId()}` });
    }
    await gotoWallet(page);
    await expectWallet(page, { total: 9_100, committed: 0 }); // 100 + 200 + ... + 1300
    await expect(ledgerRows(page)).toHaveCount(12);
    await expect(ledgerRows(page).first().getByTestId(TID.payments.ledgerAmount)).toHaveAttribute('data-cents', '1300'); // newest first
    const pagination = page.getByTestId(TID.payments.ledgerPagination);
    await expect(pagination).toBeVisible();

    await page.getByTestId(`${TID.payments.ledgerPagination}-next`).click();
    await expect(ledgerRows(page)).toHaveCount(1);
    await expect(ledgerRows(page).first().getByTestId(TID.payments.ledgerAmount)).toHaveAttribute('data-cents', '100'); // the oldest
    await page.getByTestId(`${TID.payments.ledgerPagination}-prev`).click();
    await expect(ledgerRows(page)).toHaveCount(12);

    // the same through the API
    const second = await bidderA.user.api.getJson<{ items: unknown[]; total: number; page: number }>(`${API.walletEntries}?page=2`);
    expect(second).toMatchObject({ total: 13, page: 2 });
    expect(second.items).toHaveLength(1);
  });

  test('being outbid while sitting in the room: the header balance and the standing change live (BR-WALLET-04, US-RT-05)', async ({ auctioneer, bidderA, bidderB }) => {
    await bidderA.user.api.postJson(API.walletDeposit, { amountCents: centsOf(500), idempotencyKey: `a-${uniqueId()}-${uniqueId()}` });
    await bidderB.user.api.postJson(API.walletDeposit, { amountCents: centsOf(500), idempotencyKey: `b-${uniqueId()}-${uniqueId()}` });
    const lot = await makeLot(auctioneer.user, { startingBidCents: centsOf(200), minIncrementCents: centsOf(10) });
    await placeBid(bidderA.user, lot.id, centsOf(200));

    const { page } = bidderA;
    await gotoRoomLive(page, lot.id);
    await markNoReload(page);
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
    await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', String(centsOf(300)));

    await placeBid(bidderB.user, lot.id, centsOf(210));
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'OUTBID');
    await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', String(centsOf(500)));
    await expectNoReload(page);
  });

  test('visitors and auctioneers have no wallet: AUTH_REQUIRED / FORBIDDEN, and the wallet page asks for sign-in (BR-RBAC)', async ({ visitorApi, auctioneer, page }) => {
    const anonymous = await visitorApi.get(API.wallet);
    expect(anonymous.status).toBe(401);
    expect(errorCode(anonymous)).toBe('AUTH_REQUIRED');
    const seller = await auctioneer.user.api.get(API.wallet);
    expect(seller.status).toBe(403);
    expect(errorCode(seller)).toBe('FORBIDDEN');
    expect((await auctioneer.user.api.get(API.walletEntries)).status).toBe(403);

    await page.goto(ROUTES.wallet);
    await expect(page.getByTestId(TID.page.wallet)).toHaveCount(0);
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test.describe('UC05 settlement in the wallet (clock)', () => {
  test('winning at close debits the winner (500/200/300 -> total 300) and credits the auctioneer 100% (BR-SETTLE-01/05, BR-WALLET-08)', async ({ clock, auctioneer, bidderA, bidderB, db }) => {
    await bidderA.user.api.postJson(API.walletDeposit, { amountCents: centsOf(500), idempotencyKey: `a-${uniqueId()}-${uniqueId()}` });
    await bidderB.user.api.postJson(API.walletDeposit, { amountCents: centsOf(100), idempotencyKey: `b-${uniqueId()}-${uniqueId()}` });
    const lot = await makeShortLot(auctioneer.user, clock, { startingBidCents: centsOf(200), minIncrementCents: centsOf(10) });
    await placeBid(bidderA.user, lot.id, centsOf(200));

    const { page } = bidderA;
    await gotoWallet(page);
    await markNoReload(page);
    await expectWallet(page, { total: centsOf(500), committed: centsOf(200), available: centsOf(300) });

    // the auctioneer's panel before closing: nothing received yet
    await auctioneer.page.goto(ROUTES.seller);
    await expect(auctioneer.page.getByTestId(TID.seller.statReceived).locator('[data-cents]')).toHaveAttribute('data-cents', '0');

    await endLotWithBrowsers(clock, lot, bidderA.user, bidderA, auctioneer);

    // the winner's wallet page updates by itself: committed leaves, total drops, a debit row appears on top
    await expectWallet(page, { total: centsOf(300), committed: 0, available: centsOf(300) });
    await expectLedger(page, [['SETTLEMENT_DEBIT', centsOf(200)], ['COMMIT', centsOf(200)], ['DEPOSIT', centsOf(500)]]);
    await expect(ledgerRows(page).first().getByTestId(TID.payments.ledgerLot)).toHaveText(lot.title);
    await expect(ledgerRows(page).first().getByTestId(TID.payments.ledgerAmount)).toHaveAttribute('data-sign', '-1');
    await expectNoReload(page);

    // the auctioneer received everything (no commission): database, ledger and panel agree
    expect((await db.wallet(auctioneer.user.id))?.totalCents).toBe(centsOf(200));
    expect((await db.wallet(auctioneer.user.id))?.committedCents).toBe(0);
    const sellerEntries = await db.walletEntries(auctioneer.user.id);
    expect(sellerEntries.map((e) => [e.type, e.amountCents, e.lotId])).toEqual([['SETTLEMENT_CREDIT', centsOf(200), lot.id]]);
    await auctioneer.page.reload();
    await expect(auctioneer.page.getByTestId(TID.seller.statReceived).locator('[data-cents]')).toHaveAttribute('data-cents', String(centsOf(200)));

    // the loser (never bid) is untouched
    expect(await getWallet(bidderB.user)).toEqual({ totalCents: centsOf(100), committedCents: 0, availableCents: centsOf(100) });
  });

  test('the outbid bidder is released earlier and pays nothing at close; the winner pays the FINAL value only (BR-SETTLE-01/04)', async ({ clock, auctioneer, bidderA, bidderB }) => {
    await bidderA.user.api.postJson(API.walletDeposit, { amountCents: centsOf(500), idempotencyKey: `a-${uniqueId()}-${uniqueId()}` });
    await bidderB.user.api.postJson(API.walletDeposit, { amountCents: centsOf(500), idempotencyKey: `b-${uniqueId()}-${uniqueId()}` });
    const lot = await makeShortLot(auctioneer.user, clock, { startingBidCents: centsOf(200), minIncrementCents: centsOf(10) });
    await placeBid(bidderA.user, lot.id, centsOf(200));
    await placeBid(bidderB.user, lot.id, centsOf(250));
    await endLotWithBrowsers(clock, lot, bidderA.user, bidderA, bidderB);

    await gotoWallet(bidderA.page);
    await expectWallet(bidderA.page, { total: centsOf(500), committed: 0, available: centsOf(500) });
    await expectLedger(bidderA.page, [['RELEASE', centsOf(200)], ['COMMIT', centsOf(200)], ['DEPOSIT', centsOf(500)]]);

    await gotoWallet(bidderB.page);
    await expectWallet(bidderB.page, { total: centsOf(250), committed: 0, available: centsOf(250) });
    await expectLedger(bidderB.page, [['SETTLEMENT_DEBIT', centsOf(250)], ['COMMIT', centsOf(250)], ['DEPOSIT', centsOf(500)]]);
  });
});
