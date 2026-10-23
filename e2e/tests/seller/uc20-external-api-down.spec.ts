import { API, type LotRoom } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { endLot, getLot, placeBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { cardOf, onlyPrice, uniquePrice } from '../showcase/helpers';
import { HOUR, MINUTE, cardLocator, exactQuery, expect, freeCard, makeLot, newestLot, publish, refreshReadPass, requireScryfall, sellerRow, test, warmItem } from '../lots/kit';

/**
 * UC20 resilience to the external API (BR-EXT-02, BR-EXT-03, BR-EXT-04, BR-AUD-08): with the catalog down, everything that works from
 * the copy stored in the lot keeps working; only the item search degrades, and recent items can still be published from the cache.
 */
test.describe('UC20 external API down', () => {
  test('showcase, room, audit and receipt keep working for visitors, and bidders can still bid', async ({ catalog, clock, auctioneer, bidderA, bidderB, page: visitor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const liveCents = 20_000 + Math.floor(Math.random() * 70_000);
    const ended = await makeLot(auctioneer.user, { durationMs: 6 * MINUTE });
    const live = await makeLot(auctioneer.user, { startingBidCents: liveCents, durationMs: HOUR });
    await placeBid(bidderA.user, ended.id, 10_000);
    await placeBid(bidderB.user, ended.id, 12_000);
    await endLot(clock, ended, auctioneer.user); // closes the first lot: receipt issued
    await refreshReadPass([visitor.context(), bidderA.context, bidderB.context, auctioneer.context]);
    const receipt = await db.receipt(ended.id);
    expect(receipt?.code).toBeTruthy();

    await catalog.setMode('down');

    // visitor: showcase, room, audit, receipt (all from the copy kept in the lot)
    await visitor.goto(onlyPrice(liveCents));
    await expect(cardOf(visitor, live.id)).toBeVisible();
    await visitor.goto(ROUTES.lot(live.id));
    await expect(visitor.getByTestId(TID.room.title)).toHaveText(live.title);
    await expect(visitor.getByTestId('auctions-room-image').or(visitor.getByTestId('stage-fallback')).first()).toBeVisible();
    await expect(visitor.getByTestId('auctions-room-source-link')).toHaveAttribute('href', /scryfall/);
    await visitor.goto(ROUTES.lot(ended.id));
    await expect(visitor.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'ENDED');
    await visitor.goto(ROUTES.audit(ended.id));
    await expect(visitor.getByTestId(TID.page.audit)).toBeVisible();
    await expect(visitor.getByTestId(TID.audit.status)).toHaveAttribute('data-status', 'INTACT');
    await visitor.goto(ROUTES.receipt(receipt!.code));
    await expect(visitor.getByTestId(TID.page.receipt)).toBeVisible();
    await expect(visitor.getByTestId('auctions-receipt-title')).toContainText(ended.title);

    // bidders keep bidding: through the UI and through the API
    await bidderA.page.goto(ROUTES.lot(live.id));
    await expect(bidderA.page.getByTestId(TID.auctions.bidInput)).toBeVisible();
    await bidderA.page.getByTestId(TID.auctions.bidSubmit).click();
    await expect(bidderA.page.getByTestId(TID.room.viewerStatus)).toHaveAttribute('data-status', 'LEADING');
    const second = await placeBid(bidderB.user, live.id, liveCents + 1_000);
    expect(second.lot.currentBidCents).toBe(liveCents + 1_000);
    expect((await getLot(bidderB.user, live.id)).bidCount).toBe(2);

    // the seller panel too (it reads the lots, not the catalog)
    await auctioneer.page.goto(ROUTES.seller);
    await expect(sellerRow(auctioneer.page, live.id).getByTestId(TID.seller.bidCount)).toHaveText('2');
  });

  test('only the item search degrades: the page warns, offers recent items and a recent item can still be published from the cached copy', async ({ catalog, auctioneer, page: visitor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const recent = await freeCard(db);
    const never = await freeCard(db, [recent.id]);
    await warmItem(auctioneer.user, recent, db); // viewed while the API was fine
    await db.query('DELETE FROM catalog_item_cache WHERE "sourceId" = $1', [never.id]);
    await catalog.setMode('down');

    const { page } = auctioneer;
    await page.goto(ROUTES.sellerItems);
    await page.getByTestId(TID.catalog.searchInput).fill(exactQuery(never));
    await expect(page.getByTestId(TID.catalog.unavailable)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.unavailable)).toContainText('The rest of the platform keeps working as usual');
    const cached = page.getByTestId(TID.catalog.recent).locator(`[data-source-id="${recent.id}"]`);
    await expect(cached).toBeVisible();
    await expect(cached.getByTestId(TID.catalog.itemFromPrevious)).toBeVisible();
    await expect(cardLocator(page, never.id)).toHaveCount(0);

    // wizard from the cached copy
    const price = uniquePrice();
    await cached.getByTestId(TID.catalog.itemChoose).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.item)).toContainText(recent.name);
    await page.getByTestId(TID.newLot.startingBid).fill((price / 100).toFixed(2));
    await page.getByTestId(TID.newLot.minIncrement).fill('10.00');
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.reviewLot);
    await expect(page.getByTestId(TID.review.item)).toContainText(recent.name);
    await publish(page);

    const lot = await newestLot(auctioneer.user);
    expect(lot.title).toBe(recent.name);
    expect(lot.state).toBe('LIVE');
    const room = await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id));
    expect(room.attributes.length).toBeGreaterThan(0);
    expect(room.sourceUrl).toMatch(/scryfall/);
    await visitor.goto(onlyPrice(price));
    await expect(cardOf(visitor, lot.id)).toBeVisible();

    // an item that was never viewed cannot be published without the source: ITEM_UNAVAILABLE, no lot
    const res = await auctioneer.user.api.post(API.lots, {
      source: 'scryfall', sourceItemId: never.id, startingBidCents: 10_000, minIncrementCents: 1_000, startMode: 'NOW',
      endsAt: new Date(Date.now() + HOUR).toISOString(),
    });
    expect(errorCode(res)).toBe('ITEM_UNAVAILABLE');
    expect(await db.count('lots', '"sourceItemId" = $1 AND "sellerId" = $2', [never.id, auctioneer.user.id])).toBe(0);
  });

  test('the image has a neutral fallback when the external image address fails (BR-EXT-04)', async ({ auctioneer, page: visitor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const lot = await makeLot(auctioneer.user, { sourceItemId: (await freeCard(db)).id, startingBidCents: 20_000 + Math.floor(Math.random() * 70_000) });
    await visitor.route(/cards\.scryfall\.io/, (route) => route.abort());
    await visitor.goto(ROUTES.lot(lot.id));
    await expect(visitor.getByTestId(TID.room.title)).toHaveText(lot.title);
    await expect(visitor.getByTestId('stage-fallback').first()).toBeVisible();
    await visitor.goto(onlyPrice(lot.startingBidCents));
    await expect(cardOf(visitor, lot.id)).toBeVisible();
    await expect(cardOf(visitor, lot.id).getByTestId('stage-fallback')).toBeVisible();
  });
});
