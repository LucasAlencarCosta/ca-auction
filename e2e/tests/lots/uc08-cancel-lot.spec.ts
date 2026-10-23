import { API, type AuditView, type LotRoom } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { endLot, placeBid, tryBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { cardOf, onlyPrice, uniquePrice } from '../showcase/helpers';
import { HOUR, MINUTE, expect, makeLot, refreshReadPass, sellerRow, test } from './kit';

/**
 * UC08 cancel a lot (BR-LOT-06, BR-LOT-07, BR-LOT-08, BR-LOT-11, BR-AUD-07).
 * Only the owner cancels, only while Scheduled/Live and without bids; a cancelled lot leaves the showcase but its link says "cancelled".
 */
test.describe('UC08 cancel a lot without bids', () => {
  test('the owner cancels from the panel after confirming: the lot leaves the showcase, the link says cancelled, the audit records it and the item is free again', async ({ auctioneer, page: visitor, bidderA, db }) => {
    const { page } = auctioneer;
    const price = uniquePrice();
    const lot = await makeLot(auctioneer.user, { startingBidCents: price });

    await page.goto(ROUTES.seller);
    const row = sellerRow(page, lot.id);
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Live');
    await row.getByTestId(TID.seller.cancel).click();

    const dialog = page.getByTestId(TID.seller.cancelDialog);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`Cancel ${lot.title}?`);
    await expect(dialog).toContainText('Once cancelled, the lot does not come back');
    // keeping the lot changes nothing
    await page.getByTestId(TID.seller.cancelKeep).click();
    await expect(dialog).toHaveCount(0);
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Live');
    expect((await db.lot(lot.id))?.cancelledAt).toBeNull();

    await row.getByTestId(TID.seller.cancel).click();
    await page.getByTestId(TID.seller.cancelConfirm).click();
    await expect(page.getByTestId(TID.toast)).toContainText(`“${lot.title}” was cancelled.`);
    await expect(dialog).toHaveCount(0);
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Cancelled');
    await expect(row.getByTestId(TID.seller.cancel)).toHaveCount(0);
    await expect(page.getByTestId(TID.seller.statLive)).toContainText('0');
    await page.getByTestId(`${TID.seller.tabPrefix}cancelled`).click();
    await expect(sellerRow(page, lot.id)).toBeVisible();
    await page.getByTestId(`${TID.seller.tabPrefix}live`).click();
    await expect(sellerRow(page, lot.id)).toHaveCount(0);
    expect((await db.lot(lot.id))?.cancelledAt).not.toBeNull();

    // out of the showcase (BR-LOT-06) ...
    await visitor.goto(onlyPrice(price));
    await expect(visitor.getByTestId(TID.showcase.empty)).toBeVisible();
    await expect(cardOf(visitor, lot.id)).toHaveCount(0);
    // ... but the direct link answers "cancelled"
    await visitor.goto(ROUTES.lot(lot.id));
    await expect(visitor.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'CANCELLED');
    await expect(visitor.getByTestId(TID.room.cancelled)).toContainText('Lot cancelled');
    await expect(visitor.getByTestId(TID.room.title)).toHaveText(lot.title);
    await visitor.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(visitor.getByTestId(TID.room.cancelled)).toContainText('Lote cancelado');

    // the audit trail has a CANCELLED entry (BR-AUD-07)
    await visitor.goto(ROUTES.audit(lot.id));
    await expect(visitor.getByTestId('audit-event-label')).toHaveCount(1);
    await expect(visitor.getByTestId('audit-event-label')).toHaveAttribute('data-type', 'CANCELLED');
    const audit = await auctioneer.user.api.getJson<AuditView>(API.lotAudit(lot.id));
    expect(audit.status).toBe('INTACT');
    expect(audit.entries.map((e) => e.type)).toEqual(['CANCELLED']);

    // nobody can bid on it, and the item can be auctioned again
    const bid = await tryBid(bidderA.user, lot.id, price);
    expect(bid.status).toBe(409);
    expect(errorCode(bid)).toBe('BID_LOT_CANCELLED');
    const again = await makeLot(auctioneer.user, { sourceItemId: (await db.lot(lot.id))!.sourceItemId });
    expect(again.id).not.toBe(lot.id);
  });

  test('a scheduled lot can be cancelled too', async ({ auctioneer, page: visitor }) => {
    const { page } = auctioneer;
    const price = uniquePrice();
    const lot = await makeLot(auctioneer.user, { startingBidCents: price, startsInMs: 2 * HOUR });
    await visitor.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(cardOf(visitor, lot.id)).toBeVisible();

    await page.goto(ROUTES.seller);
    await page.getByTestId(`${TID.seller.tabPrefix}scheduled`).click();
    await sellerRow(page, lot.id).getByTestId(TID.seller.cancel).click();
    await page.getByTestId(TID.seller.cancelConfirm).click();
    await expect(page.getByTestId(TID.toast)).toContainText('was cancelled');
    await expect(sellerRow(page, lot.id)).toHaveCount(0);
    await expect(page.getByTestId(TID.seller.statScheduled)).toContainText('0');

    await visitor.reload();
    await expect(cardOf(visitor, lot.id)).toHaveCount(0);
  });

  test('cancelling twice is harmless and does not add a second audit entry', async ({ auctioneer }) => {
    const lot = await makeLot(auctioneer.user);
    const first = await auctioneer.user.api.post<LotRoom>(API.lotCancel(lot.id));
    const second = await auctioneer.user.api.post<LotRoom>(API.lotCancel(lot.id));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.state).toBe('CANCELLED');
    const audit = await auctioneer.user.api.getJson<AuditView>(API.lotAudit(lot.id));
    expect(audit.entries.filter((e) => e.type === 'CANCELLED')).toHaveLength(1);
  });
});

test.describe('UC08 cancel a lot: refusals', () => {
  test('a lot with bids cannot be cancelled: LOT_CANCEL_HAS_BIDS with the bid count, nothing changes (BR-LOT-08)', async ({ auctioneer, bidderA, db }) => {
    const lot = await makeLot(auctioneer.user);
    await placeBid(bidderA.user, lot.id, 10_000);
    const res = await auctioneer.user.api.post(API.lotCancel(lot.id));
    expect(res.status).toBe(409);
    expect(errorCode(res)).toBe('LOT_CANCEL_HAS_BIDS');
    expect(res.body.data.bidCount).toBe(1);
    expect((await db.lot(lot.id))?.cancelledAt).toBeNull();
    expect(await db.bids(lot.id)).toHaveLength(1);
    expect((await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id))).state).toBe('LIVE');
  });

  test("another auctioneer's lot cannot be cancelled: LOT_NOT_OWNED, and it is not in their panel", async ({ auctioneer, newActor, db }) => {
    const lot = await makeLot(auctioneer.user);
    const other = await newActor({ role: 'auctioneer' });
    const res = await other.user.api.post(API.lotCancel(lot.id));
    expect(res.status).toBe(403);
    expect(errorCode(res)).toBe('LOT_NOT_OWNED');
    expect((await db.lot(lot.id))?.cancelledAt).toBeNull();

    await other.page.goto(ROUTES.seller);
    await expect(other.page.getByTestId(TID.seller.empty)).toBeVisible();
    await expect(sellerRow(other.page, lot.id)).toHaveCount(0);
  });

  test('unknown lot, bidder and visitor: LOT_NOT_FOUND (404), 403 and 401', async ({ auctioneer, bidderA, visitorApi }) => {
    const lot = await makeLot(auctioneer.user);
    const missing = await auctioneer.user.api.post(API.lotCancel('00000000-0000-4000-8000-000000000000'));
    expect(missing.status).toBe(404);
    expect(errorCode(missing)).toBe('LOT_NOT_FOUND');
    expect((await bidderA.user.api.post(API.lotCancel(lot.id))).status).toBe(403);
    expect((await visitorApi.post(API.lotCancel(lot.id))).status).toBe(401);
    expect((await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id))).state).toBe('LIVE');
  });

  test('a bidder does not see any cancel action and cannot reach the seller panel', async ({ bidderA, auctioneer }) => {
    const lot = await makeLot(auctioneer.user);
    await bidderA.page.goto(ROUTES.lot(lot.id));
    await expect(bidderA.page.getByTestId(TID.room.title)).toBeVisible();
    await expect(bidderA.page.getByTestId(TID.seller.cancel)).toHaveCount(0);
    await bidderA.page.goto(ROUTES.seller);
    await expect(bidderA.page.getByTestId(TID.page.forbidden)).toBeVisible();
  });

  test('an ended lot cannot be cancelled: LOT_CANCEL_ENDED, with or without bids, and the panel offers no cancel action', async ({ clock, auctioneer, bidderA }) => {
    const quiet = await makeLot(auctioneer.user, { durationMs: 6 * MINUTE });
    const busy = await makeLot(auctioneer.user, { durationMs: 6 * MINUTE });
    await placeBid(bidderA.user, busy.id, 10_000);
    const lastEnd = Math.max(new Date(quiet.endsAt).getTime(), new Date(busy.endsAt).getTime());
    await endLot(clock, { id: busy.id, endsAt: new Date(lastEnd).toISOString() }, auctioneer.user);

    for (const lot of [quiet, busy]) {
      const res = await auctioneer.user.api.post(API.lotCancel(lot.id));
      expect(res.status).toBe(409);
      expect(errorCode(res)).toBe('LOT_CANCEL_ENDED');
      expect((await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id))).state).toBe('ENDED');
    }

    await refreshReadPass([auctioneer.context]);
    await auctioneer.page.goto(ROUTES.seller);
    await auctioneer.page.getByTestId(`${TID.seller.tabPrefix}ended`).click();
    await expect(sellerRow(auctioneer.page, quiet.id)).toBeVisible();
    await expect(sellerRow(auctioneer.page, busy.id)).toBeVisible();
    await expect(auctioneer.page.getByTestId(TID.seller.cancel)).toHaveCount(0);
  });

  test('cancellation and first bid at the same time: whichever arrives first wins and the loser is refused (BR-LOT-11)', async ({ auctioneer, bidderA, bidderB, db }) => {
    const outcomes: string[] = [];
    for (let round = 0; round < 3; round++) {
      const lot = await makeLot(auctioneer.user, { startingBidCents: 10_000 });
      const [cancel, bid] = await Promise.all([auctioneer.user.api.post(API.lotCancel(lot.id)), tryBid(round % 2 ? bidderA.user : bidderB.user, lot.id, 10_000)]);
      const row = await db.lot(lot.id);
      if (cancel.ok) {
        expect(bid.status).toBe(409);
        expect(errorCode(bid)).toBe('BID_LOT_CANCELLED');
        expect(row?.cancelledAt).not.toBeNull();
        expect(await db.bids(lot.id)).toHaveLength(0);
        outcomes.push('cancelled');
      } else {
        expect(errorCode(cancel)).toBe('LOT_CANCEL_HAS_BIDS');
        expect(bid.ok).toBe(true);
        expect(row?.cancelledAt).toBeNull();
        expect(await db.bids(lot.id)).toHaveLength(1);
        outcomes.push('bid');
      }
    }
    expect(outcomes).toHaveLength(3);
    // no lot is ever both cancelled and with bids
    expect(await db.count('lots', '"sellerId" = $1 AND "cancelledAt" IS NOT NULL AND "bidCount" > 0', [auctioneer.user.id])).toBe(0);
  });
});
