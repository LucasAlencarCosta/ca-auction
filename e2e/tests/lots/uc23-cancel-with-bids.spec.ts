import { API, type LotRoom } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { getWallet, placeBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { cardOf, onlyPrice } from '../showcase/helpers';
import { expect, makeLot, sellerRow, test } from './kit';

/** UC23 try to cancel a lot that has bids (BR-LOT-07, BR-LOT-08, BR-LOT-11): not offered in the UI, refused by the API, nothing changes. */
test.describe('UC23 cancel a lot with bids', () => {
  test('the panel shows "Cancel" disabled with the reason, in both languages; clicking does nothing', async ({ auctioneer, bidderA }) => {
    const { page } = auctioneer;
    const lot = await makeLot(auctioneer.user);
    await placeBid(bidderA.user, lot.id, 10_000);

    await page.goto(ROUTES.seller);
    const row = sellerRow(page, lot.id);
    const cancel = row.getByTestId(TID.seller.cancel);
    await expect(row.getByTestId(TID.seller.bidCount)).toHaveText('1');
    await expect(cancel).toBeDisabled();
    await expect(row.getByTestId(TID.seller.cancelReason)).toHaveText('Already received bids');
    await expect(cancel).toHaveAttribute('aria-describedby', (await row.getByTestId(TID.seller.cancelReason).getAttribute('id')) ?? '');
    await cancel.click({ force: true });
    await expect(page.getByTestId(TID.seller.cancelDialog)).toHaveCount(0);
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Live');

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(row.getByTestId(TID.seller.cancelReason)).toHaveText('Já recebeu lances');
  });

  test('a direct API call is refused with LOT_CANCEL_HAS_BIDS and nothing changes: lot, bids, audit, wallets and showcase', async ({ auctioneer, bidderA, bidderB, page: visitor, db }) => {
    const price = 20_000 + Math.floor(Math.random() * 70_000); // affordable for the bidders; the card is found by id anyway
    const lot = await makeLot(auctioneer.user, { startingBidCents: price });
    await placeBid(bidderA.user, lot.id, price);
    await placeBid(bidderB.user, lot.id, price + 1_000);
    const before = {
      bids: (await db.bids(lot.id)).length,
      audit: (await db.auditEntries(lot.id)).length,
      walletA: await getWallet(bidderA.user),
      walletB: await getWallet(bidderB.user),
      room: await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id)),
    };

    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await auctioneer.user.api.post(API.lotCancel(lot.id));
      expect(res.status).toBe(409);
      expect(errorCode(res)).toBe('LOT_CANCEL_HAS_BIDS');
      expect(res.body.data.bidCount).toBe(2);
    }

    expect((await db.lot(lot.id))?.cancelledAt).toBeNull();
    expect((await db.bids(lot.id)).length).toBe(before.bids);
    expect((await db.auditEntries(lot.id)).length).toBe(before.audit);
    expect(await getWallet(bidderA.user)).toEqual(before.walletA);
    expect(await getWallet(bidderB.user)).toEqual(before.walletB);
    const after = await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id));
    expect(after.state).toBe('LIVE');
    expect(after.currentBidCents).toBe(before.room.currentBidCents);
    expect(after.endsAt).toBe(before.room.endsAt);
    expect(after.history.map((h) => h.amountCents)).toEqual(before.room.history.map((h) => h.amountCents));

    await visitor.goto(onlyPrice(price + 1_000)); // the showcase price is the current bid
    await expect(cardOf(visitor, lot.id)).toHaveAttribute('data-state', 'LIVE');
  });

  test('a bid arrives while the confirmation is open: the confirmation is refused with the translated message and the panel refreshes (BR-LOT-11)', async ({ auctioneer, bidderA, db }) => {
    const { page } = auctioneer;
    const lot = await makeLot(auctioneer.user);
    await page.goto(ROUTES.seller);
    const row = sellerRow(page, lot.id);
    await expect(row.getByTestId(TID.seller.cancel)).toBeEnabled();
    await row.getByTestId(TID.seller.cancel).click();
    await expect(page.getByTestId(TID.seller.cancelDialog)).toBeVisible();

    await placeBid(bidderA.user, lot.id, 10_000); // the first bid wins the race
    await page.getByTestId(TID.seller.cancelConfirm).click();

    await expect(page.getByTestId(TID.seller.cancelDialog)).toHaveCount(0);
    const error = page.getByTestId(TID.seller.cancelError);
    await expect(error).toBeVisible();
    await expect(error).toContainText(`Could not cancel “${lot.title}”.`);
    await expect(error).toContainText('This lot already received 1 bid(s) and cannot be cancelled.');
    await expect(page.getByTestId(TID.toast)).toHaveCount(0);
    // the panel was refreshed: bid counted, cancel now disabled with its reason
    await expect(row.getByTestId(TID.seller.bidCount)).toHaveText('1');
    await expect(row.getByTestId(TID.seller.cancel)).toBeDisabled();
    await expect(row.getByTestId(TID.seller.cancelReason)).toBeVisible();
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Live');
    expect((await db.lot(lot.id))?.cancelledAt).toBeNull();

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(error).toContainText('Este lote já recebeu 1 lance(s) e não pode ser cancelado.');
    await page.getByTestId(TID.seller.cancelErrorDismiss).click();
    await expect(error).toHaveCount(0);
  });

  test('the bidder keeps leading and the wallet commitment stays after the refused cancellation', async ({ auctioneer, bidderA }) => {
    const lot = await makeLot(auctioneer.user);
    await placeBid(bidderA.user, lot.id, 12_000);
    expect((await auctioneer.user.api.post(API.lotCancel(lot.id))).status).toBe(409);
    const wallet = await getWallet(bidderA.user);
    expect(wallet.committedCents).toBe(12_000);
    const room = await bidderA.user.api.getJson<LotRoom>(API.lot(lot.id));
    expect(room.viewer?.status).toBe('LEADING');
  });
});
