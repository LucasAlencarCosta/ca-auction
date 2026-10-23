import { errorCode } from '../../support/api';
import { test } from '../../support/fixtures';
import { ROUTES, TID } from '../../support/selectors';
import { createUser, getLot, getWallet, placeBid, tryBid } from '../../support/scenarios';
import {
  amountText, bidError, bidInput, bidThroughUi, cancelUntouchedLots, expect, expectCents, expectNoReload, expectPrice,
  gotoRoomLive, headerAvailable, historyRows, makeLot, markNoReload, moneyText, submitBid, toasts, viewerStatus,
} from '../room/ui';

test.afterEach(cancelUntouchedLots);

const START = 1_000_000; // default bidder balance, R$ 10,000.00

test.describe('UC13 leading and being outbid', () => {
  test('winning turns into outbid in real time without reload; rank, committed and available follow (BR-BID-11, BR-WALLET-03/04)', async ({ auctioneer, bidderA, bidderB }) => {
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    await markNoReload(bidderA.page);
    await markNoReload(bidderB.page);
    await expectCents(headerAvailable(bidderA.page), START);

    // A leads: indicator, rank 1, 100.00 committed
    await bidThroughUi(bidderA.page, 10_000);
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-rank', '1');
    await expect(viewerStatus(bidderA.page)).toContainText(/winning/i);
    await expectCents(headerAvailable(bidderA.page), START - 10_000);

    // B sees it arrive without doing anything, and is not "winning"
    await expectPrice(bidderB.page, 10_000);
    await expect(viewerStatus(bidderB.page)).toHaveAttribute('data-status', 'NONE');
    await expectCents(headerAvailable(bidderB.page), START);

    // B outbids: A flips to "outbid", rank 2, the money is back in A's available balance
    await bidThroughUi(bidderB.page, 11_000);
    await expect(viewerStatus(bidderB.page)).toHaveAttribute('data-rank', '1');
    await expectCents(headerAvailable(bidderB.page), START - 11_000);

    await expectPrice(bidderA.page, 11_000);
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-status', 'OUTBID');
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-rank', '2');
    await expect(viewerStatus(bidderA.page)).toContainText(/outbid/i);
    await expectCents(headerAvailable(bidderA.page), START);
    await expect(toasts(bidderA.page).filter({ hasText: /you were outbid/i })).toBeVisible();
    // the form is usable again and prefilled with the new minimum
    await expect(bidInput(bidderA.page)).toBeEnabled();
    await expect(bidInput(bidderA.page)).toHaveValue(amountText(12_000));

    // A takes the lead back: roles swap
    await bidThroughUi(bidderA.page, 12_000);
    await expect(viewerStatus(bidderB.page)).toHaveAttribute('data-status', 'OUTBID');
    await expectCents(headerAvailable(bidderB.page), START);
    await expectCents(headerAvailable(bidderA.page), START - 12_000);

    await expectNoReload(bidderA.page);
    await expectNoReload(bidderB.page);

    // the wallet page tells the same story: committed = the leading amount only
    await bidderA.page.goto(ROUTES.wallet);
    await expectCents(bidderA.page.getByTestId(TID.payments.committed), 12_000);
    await expectCents(bidderA.page.getByTestId(TID.payments.available), START - 12_000);
    await bidderB.page.goto(ROUTES.wallet);
    await expectCents(bidderB.page.getByTestId(TID.payments.committed), 0);
    await expectCents(bidderB.page.getByTestId(TID.payments.available), START);
  });

  test('rank follows each bidder\'s highest bid among the participants (BR-BID-11)', async ({ auctioneer, bidderA, bidderB, newActor }) => {
    const bidderC = await newActor({ role: 'bidder', balanceCents: START, displayName: 'E2E Bidder C' });
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB, bidderC].map((b) => gotoRoomLive(b.page, lot.id)));

    await bidThroughUi(bidderA.page, 10_000);
    await bidThroughUi(bidderB.page, 11_000);
    await bidThroughUi(bidderC.page, 12_000);

    await expect(viewerStatus(bidderC.page)).toHaveAttribute('data-rank', '1');
    await expect(viewerStatus(bidderB.page)).toHaveAttribute('data-status', 'OUTBID');
    await expect(viewerStatus(bidderB.page)).toHaveAttribute('data-rank', '2');
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-status', 'OUTBID');
    await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-rank', '3');
  });

  test('the history marks "You" on the viewer\'s rows and shows others only as "Bidder XXXX", never names or e-mails (BR-PRIV-02/03)', async ({ auctioneer, bidderA, bidderB }) => {
    const lot = await makeLot(auctioneer.user);
    await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
    await bidThroughUi(bidderA.page, 10_000);
    await bidThroughUi(bidderB.page, 11_000);
    await expect(historyRows(bidderA.page)).toHaveCount(2);
    await expect(historyRows(bidderB.page)).toHaveCount(2);

    const pseudoA = (await getLot(bidderA.user, lot.id)).viewer!.pseudonym;
    const pseudoB = (await getLot(bidderB.user, lot.id)).viewer!.pseudonym;
    expect(pseudoA).not.toBe(pseudoB);
    expect(pseudoA).toMatch(/^[0-9A-F]{4}$/);

    // newest first: #2 (B) on top. A's view
    const aRows = historyRows(bidderA.page);
    await expect(aRows.nth(0)).toContainText('#2');
    await expect(aRows.nth(0)).toContainText(`Bidder ${pseudoB}`);
    await expect(aRows.nth(0)).not.toContainText('You');
    await expect(aRows.nth(0)).not.toHaveClass(/\bme\b/);
    await expect(aRows.nth(1)).toContainText('#1');
    await expect(aRows.nth(1)).toContainText('You');
    await expect(aRows.nth(1)).toHaveClass(/\bme\b/);
    await expect(aRows.nth(1)).not.toContainText(`Bidder ${pseudoA}`);
    // B's view is the mirror image
    const bRows = historyRows(bidderB.page);
    await expect(bRows.nth(0)).toContainText('You');
    await expect(bRows.nth(0)).toHaveClass(/\bme\b/);
    await expect(bRows.nth(1)).toContainText(`Bidder ${pseudoA}`);

    // no personal data of the other person anywhere in the page (BR-PRIV-01)
    const bodyOfB = bidderB.page.locator('body');
    await expect(bodyOfB).not.toContainText(bidderA.user.email);
    await expect(bodyOfB).not.toContainText(bidderA.user.displayName);
    await expect(bodyOfB).not.toContainText(bidderA.user.id);
  });

  test('the pseudonym of a bidder is stable within the lot and different between lots (BR-PRIV-02)', async ({ auctioneer, bidderA }) => {
    const lot1 = await makeLot(auctioneer.user);
    const lot2 = await makeLot(auctioneer.user);
    const first = await placeBid(bidderA.user, lot1.id, 10_000);
    const other = await createUser({ role: 'bidder', balanceCents: 100_000 });
    await placeBid(other, lot1.id, 11_000);
    const again = await placeBid(bidderA.user, lot1.id, 12_000);
    const elsewhere = await placeBid(bidderA.user, lot2.id, 10_000);
    expect(again.bid.pseudonym).toBe(first.bid.pseudonym);
    expect(elsewhere.bid.pseudonym).not.toBe(first.bid.pseudonym);

    // the room of lot1 shows A's two rows with the same pseudonym for a third party
    await gotoRoomLive(auctioneer.page, lot1.id);
    await expect(auctioneer.page.locator(`[data-pseudonym="${first.bid.pseudonym}"]`)).toHaveCount(2);
  });

  test.describe('Portuguese interface', () => {
    test.use({ locale: 'pt-BR' });
    test('pseudonyms read "Licitante XXXX" and the viewer\'s own rows read "Você"', async ({ auctioneer, bidderA, bidderB }) => {
      const lot = await makeLot(auctioneer.user);
      await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
      await bidThroughUi(bidderA.page, 10_000);
      await bidThroughUi(bidderB.page, 11_000);

      const pseudoB = (await getLot(bidderB.user, lot.id)).viewer!.pseudonym;
      const aRows = historyRows(bidderA.page);
      await expect(aRows).toHaveCount(2);
      await expect(aRows.nth(0)).toContainText(`Licitante ${pseudoB}`);
      await expect(aRows.nth(1)).toContainText('Você');
      await expect(viewerStatus(bidderA.page)).toHaveAttribute('data-status', 'OUTBID');
      await expect(viewerStatus(bidderA.page)).toContainText(/superado/i);
      await expect(bidderA.page.locator('body')).not.toContainText(/Bidder [0-9A-F]{4}/);
    });
  });
});

test.describe('UC13 two lots at once never exceed the available balance (BR-WALLET-05/06)', () => {
  test('the bid that would not fit the remaining balance is refused with available and missing; an outbid frees the money', async ({ auctioneer, newActor }) => {
    const bidder = await newActor({ role: 'bidder', balanceCents: 25_000, displayName: 'E2E Tight Budget' });
    const rival = await createUser({ role: 'bidder', balanceCents: 100_000 });
    const [lot1, lot2, lot3] = [await makeLot(auctioneer.user), await makeLot(auctioneer.user), await makeLot(auctioneer.user)];
    const { page } = bidder;

    await gotoRoomLive(page, lot1.id);
    await bidThroughUi(page, 10_000);
    await expectCents(headerAvailable(page), 15_000);
    await gotoRoomLive(page, lot2.id);
    await bidThroughUi(page, 10_000);
    await expectCents(headerAvailable(page), 5_000);

    // third lot: 120.00 does not fit the 50.00 left
    await gotoRoomLive(page, lot3.id);
    await submitBid(page, 12_000);
    await expect(bidError(page)).toHaveAttribute('data-code', 'BID_INSUFFICIENT_BALANCE');
    await expect(bidError(page)).toContainText(moneyText(5_000)); // available
    await expect(bidError(page)).toContainText(moneyText(7_000)); // missing
    await expectCents(headerAvailable(page), 5_000);
    const wallet = await getWallet(bidder.user);
    expect(wallet).toMatchObject({ totalCents: 25_000, committedCents: 20_000, availableCents: 5_000 });

    // someone outbids on lot1: the 100.00 returns immediately (no reload needed) and the third bid now fits
    await gotoRoomLive(page, lot1.id);
    await placeBid(rival, lot1.id, 11_000);
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'OUTBID');
    await expectCents(headerAvailable(page), 15_000);

    await gotoRoomLive(page, lot3.id);
    await expect(bidInput(page)).toHaveValue('100.00'); // fresh page: prefilled with the minimum
    await bidThroughUi(page, 10_000);
    await expectCents(headerAvailable(page), 5_000);
    expect(await getWallet(bidder.user)).toMatchObject({ committedCents: 20_000, availableCents: 5_000 });
  });

  test('simultaneous bids on two lots that together exceed the balance: exactly one is accepted', async ({ auctioneer }) => {
    const bidder = await createUser({ role: 'bidder', balanceCents: 25_000 });
    const [lot1, lot2] = [await makeLot(auctioneer.user), await makeLot(auctioneer.user)];
    const results = await Promise.all([tryBid(bidder, lot1.id, 15_000), tryBid(bidder, lot2.id, 15_000)]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const refused = results.find((r) => !r.ok)!;
    expect(errorCode(refused)).toBe('BID_INSUFFICIENT_BALANCE');
    expect(refused.body).toMatchObject({ data: { availableCents: 10_000, missingCents: 5_000 } });
    expect(await getWallet(bidder)).toMatchObject({ totalCents: 25_000, committedCents: 15_000, availableCents: 10_000 });
  });
});
