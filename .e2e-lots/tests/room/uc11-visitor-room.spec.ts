import { API } from '@leiloes/shared';
import { expect, test } from '../../support/fixtures';
import { ROUTES, TID } from '../../support/selectors';
import { endLot, placeBid } from '../../support/scenarios';
import {
  amountText, bidError, bidInput, bidSubmit, cancelUntouchedLots, connection, expectPrice, gotoRoom, historyRows, makeLot, moneyText,
  priceMin, viewerStatus, expectCents,
} from './ui';

test.afterEach(cancelUntouchedLots);

test.describe('UC11 visitor in the room', () => {
  test('a visitor reads the room read-only with the "periodic updates" label and an enabled bid form (BR-BID-05, BR-PERF-03)', async ({ page, auctioneer, bidderA }) => {
    const lot = await makeLot(auctioneer.user);
    await placeBid(bidderA.user, lot.id, 10_000);

    await gotoRoom(page, lot.id);
    await expect(page.getByTestId(TID.room.title)).toHaveText(lot.title);
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'LIVE');
    await expectPrice(page, 10_000);
    await expectCents(priceMin(page), 11_000);

    // visitors poll: the chip says so and no socket is opened
    await expect(connection(page)).toHaveAttribute('data-state', 'polling');
    await expect(connection(page)).toHaveText(/periodic updates/i);
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'VISITOR');

    // history by pseudonym only, never "You", never the bidder's name or e-mail (BR-PRIV)
    await expect(historyRows(page)).toHaveCount(1);
    await expect(historyRows(page).first()).toContainText(/Bidder [0-9A-F]{4}/);
    await expect(historyRows(page).first()).not.toContainText(/\bYou\b/);
    await expect(page.locator('body')).not.toContainText(bidderA.user.displayName);
    await expect(page.locator('body')).not.toContainText(bidderA.user.email);

    // the form is usable (not disabled) and its button invites to sign in
    await expect(bidInput(page)).toBeEnabled();
    await expect(bidSubmit(page)).toBeEnabled();
    await expect(bidSubmit(page)).toHaveText(/sign in to bid/i);
    // visitors have no wallet and no private data
    await expect(page.getByTestId(TID.layout.balance)).toHaveCount(0);
  });

  test('submitting a bid as a visitor goes to sign-in with ?next and, after login, the room is back with the typed amount (BR-BID-05)', async ({ page, auctioneer, newActor }) => {
    const lot = await makeLot(auctioneer.user);
    const bidder = await newActor({ role: 'bidder', balanceCents: 500_000, signedIn: false });

    await gotoRoom(page, lot.id);
    await bidInput(page).fill('155.50');
    await bidSubmit(page).click();

    await expect(page).toHaveURL(/\/sign-in\?next=/);
    const next = new URL(page.url()).searchParams.get('next');
    expect(next).toBe(`${ROUTES.lot(lot.id)}?amount=15550`);
    await expect(page.getByTestId(TID.auth.loginForm)).toBeVisible();

    await page.getByTestId(TID.auth.loginEmail).fill(bidder.user.email);
    await page.getByTestId(TID.auth.loginPassword).fill(bidder.user.password);
    await page.getByTestId(TID.auth.loginSubmit).click();

    await expect(page).toHaveURL(new RegExp(`/lots/${lot.id}\\?amount=15550$`));
    await expect(page.getByTestId(TID.room.title)).toBeVisible();
    await expect(bidInput(page)).toHaveValue('155.50');
    // now signed in: real-time connection, the real "Place bid" button, and nothing was bid yet
    await expect(connection(page)).toHaveAttribute('data-state', 'connected');
    await expect(bidSubmit(page)).toHaveText(/place bid/i);
    await expect(historyRows(page)).toHaveCount(0);

    // and the restored amount is accepted as typed
    await bidSubmit(page).click();
    await expect(viewerStatus(page)).toHaveAttribute('data-status', 'LEADING');
    await expectPrice(page, 15_550);
  });

  test('the prefilled minimum is carried to sign-in and nothing is sent to the bids endpoint (BR-BID-05)', async ({ page, auctioneer }) => {
    const lot = await makeLot(auctioneer.user);
    const bidRequests: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith(API.lotBids(lot.id))) bidRequests.push(r.url()); });

    await gotoRoom(page, lot.id);
    await expect(bidInput(page)).toHaveValue(amountText(10_000)); // prefilled with the minimum
    await bidSubmit(page).click();
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    expect(new URL(page.url()).searchParams.get('next')).toBe(`${ROUTES.lot(lot.id)}?amount=10000`);
    expect(bidRequests).toHaveLength(0);
  });

  test('a cancelled lot shows the cancelled notice and no bid form, even for a visitor (BR-LOT-07)', async ({ page, auctioneer }) => {
    const lot = await makeLot(auctioneer.user);
    await auctioneer.user.api.postJson(API.lotCancel(lot.id));

    await gotoRoom(page, lot.id);
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'CANCELLED');
    await expect(page.getByTestId(TID.room.cancelled)).toBeVisible();
    await expect(bidInput(page)).toHaveCount(0);
    await expect(bidSubmit(page)).toHaveCount(0);
    await expect(connection(page)).toHaveCount(0);
  });

  test('an ended lot shows the result (winner pseudonym and final amount), no bid form (BR-SETTLE-01)', async ({ page, auctioneer, bidderA, bidderB, clock }) => {
    const lot = await makeLot(auctioneer.user, { clock });
    await placeBid(bidderA.user, lot.id, 10_000);
    await placeBid(bidderB.user, lot.id, 12_000);
    const winnerPseudonym = (await bidderB.user.api.getJson<typeof lot>(API.lot(lot.id))).viewer!.pseudonym;
    await endLot(clock, lot, auctioneer.user);

    await gotoRoom(page, lot.id);
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'ENDED');
    const result = page.getByTestId(TID.room.resultPanel);
    await expect(result).toHaveAttribute('data-outcome', 'SOLD');
    await expect(result).toContainText(`Bidder ${winnerPseudonym}`);
    await expectCents(page.getByTestId(TID.room.resultAmount), 12_000);
    await expect(result).toContainText(moneyText(12_000));
    await expect(bidInput(page)).toHaveCount(0);
    await expect(bidSubmit(page)).toHaveCount(0);
    await expect(historyRows(page)).toHaveCount(2);
    await expect(bidError(page)).toHaveCount(0);
    // no receipt link for a visitor: it is the winner's
    await expect(page.getByTestId(TID.room.resultReceiptLink)).toHaveCount(0);
  });

  test('an ended lot without bids reads "ended without a winner"', async ({ page, auctioneer, clock }) => {
    const lot = await makeLot(auctioneer.user, { clock });
    await endLot(clock, lot, auctioneer.user);

    await gotoRoom(page, lot.id);
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'ENDED');
    await expect(page.getByTestId(TID.room.resultPanel)).toHaveAttribute('data-outcome', 'UNSOLD');
    await expect(bidInput(page)).toHaveCount(0);
  });
});
