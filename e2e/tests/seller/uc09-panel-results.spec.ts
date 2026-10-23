import { API, type SellerPanel } from '@leiloes/shared';
import { endLot, placeBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { HOUR, MINUTE, centsOf, expect, makeLot, refreshReadPass, sellerRow, test } from '../lots/kit';

/** UC09 the auctioneer's panel: lots by state, results of ended lots and the total received (BR-SETTLE-07, BR-WALLET-08, BR-SETTLE-05). */
test.describe('UC09 seller panel', () => {
  test('a brand-new auctioneer sees the empty state with zeros and a way to create the first lot; it follows the language', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await page.goto(ROUTES.seller);
    await expect(page.getByTestId(TID.page.sellerPanel)).toBeVisible();
    await expect(page.getByTestId(TID.seller.empty)).toContainText('You have no lots yet');
    await expect(centsOf(page.getByTestId(TID.seller.statReceived))).toHaveAttribute('data-cents', '0');
    for (const stat of [TID.seller.statLive, TID.seller.statScheduled, TID.seller.statEnded]) await expect(page.getByTestId(stat)).toContainText('0');
    await expect(page.getByTestId(TID.seller.table)).toHaveCount(0);
    await expect(page.getByTestId(TID.seller.tabs)).toHaveCount(0);

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(page.getByTestId(TID.seller.empty)).toContainText('Você ainda não tem lotes');
    await expect(page.getByTestId(TID.seller.emptyCreate)).toHaveText('Criar o primeiro lote');
    await page.getByTestId(TID.seller.emptyCreate).click();
    await expect(page).toHaveURL(ROUTES.sellerItems);
  });

  test('counts per state and the tabs list only the auctioneer\'s own lots; each tab filters; labels follow the language', async ({ auctioneer, newActor }) => {
    const { page } = auctioneer;
    const live1 = await makeLot(auctioneer.user);
    const live2 = await makeLot(auctioneer.user);
    const scheduled = await makeLot(auctioneer.user, { startsInMs: 2 * HOUR });
    const cancelled = await makeLot(auctioneer.user);
    await auctioneer.user.api.postJson(API.lotCancel(cancelled.id));
    const other = await newActor({ role: 'auctioneer' });
    const foreign = await makeLot(other.user);

    await page.goto(ROUTES.seller);
    await expect(page.getByTestId(TID.seller.statLive)).toContainText('2');
    await expect(page.getByTestId(TID.seller.statScheduled)).toContainText('1');
    await expect(page.getByTestId(TID.seller.statEnded)).toContainText('0');
    const tab = (id: string) => page.getByTestId(`${TID.seller.tabPrefix}${id}`);
    await expect(tab('all')).toContainText('(4)');
    await expect(tab('live')).toContainText('(2)');
    await expect(tab('scheduled')).toContainText('(1)');
    await expect(tab('ended')).toContainText('(0)');
    await expect(tab('cancelled')).toContainText('(1)');
    await expect(tab('all')).toHaveAttribute('aria-selected', 'true');

    await expect(page.getByTestId(TID.seller.row)).toHaveCount(4);
    await expect(sellerRow(page, foreign.id)).toHaveCount(0);
    await expect(sellerRow(page, live1.id).getByTestId(TID.seller.state)).toHaveText('Live');
    await expect(sellerRow(page, scheduled.id).getByTestId(TID.seller.state)).toHaveText('Scheduled');
    await expect(sellerRow(page, scheduled.id).getByTestId(TID.seller.result)).toContainText('Opens');
    await expect(sellerRow(page, cancelled.id).getByTestId(TID.seller.state)).toHaveText('Cancelled');
    await expect(sellerRow(page, live1.id).getByTestId(TID.seller.lotLink)).toHaveAttribute('href', `/lots/${live1.id}`);
    await expect(sellerRow(page, live1.id).getByTestId(TID.seller.audit)).toHaveAttribute('href', `/lots/${live1.id}/audit`);

    await tab('live').click();
    await expect(tab('live')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId(TID.seller.row)).toHaveCount(2);
    await expect(sellerRow(page, live2.id)).toBeVisible();
    await tab('scheduled').click();
    await expect(page.getByTestId(TID.seller.row)).toHaveCount(1);
    await expect(sellerRow(page, scheduled.id)).toBeVisible();
    await tab('ended').click();
    await expect(page.getByTestId(TID.seller.row)).toHaveCount(0);
    await expect(page.getByTestId(TID.seller.emptyTab)).toHaveText('No lots in this state.');
    await tab('cancelled').click();
    await expect(page.getByTestId(TID.seller.row)).toHaveCount(1);
    await expect(sellerRow(page, cancelled.id)).toBeVisible();

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(tab('all')).toContainText('Todos');
    await expect(tab('live')).toContainText('Ao vivo');
    await expect(tab('cancelled')).toContainText('Cancelados');
    await expect(sellerRow(page, cancelled.id).getByTestId(TID.seller.state)).toHaveText('Cancelado');
    await expect(page.getByTestId(TID.seller.statReceived)).toContainText('Total recebido');
    await tab('ended').click();
    await expect(page.getByTestId(TID.seller.emptyTab)).toHaveText('Nenhum lote neste estado.');
  });

  test('bid count and current bid follow the bids while the panel is open', async ({ auctioneer, bidderA, bidderB }) => {
    const { page } = auctioneer;
    const lot = await makeLot(auctioneer.user, { startingBidCents: 10_000 });
    await page.goto(ROUTES.seller);
    const row = sellerRow(page, lot.id);
    await expect(row.getByTestId(TID.seller.bidCount)).toHaveText('0');
    await expect(row).toContainText('(starting)');

    await placeBid(bidderA.user, lot.id, 10_000);
    await placeBid(bidderB.user, lot.id, 12_500);
    // the panel refreshes by itself (every 10 s); no reload
    await expect(row.getByTestId(TID.seller.bidCount)).toHaveText('2', { timeout: 20_000 });
    await expect(centsOf(row)).toHaveAttribute('data-cents', '12500');
    await expect(row).not.toContainText('(starting)');
    await expect(row.getByTestId(TID.seller.cancel)).toBeDisabled();
  });

  test('ended lots show the result (sold for X / no winner) and the total received is the sum of the own sold lots (BR-SETTLE-07, BR-WALLET-08)', async ({ clock, auctioneer, newActor, bidderA, bidderB, db }) => {
    const { page } = auctioneer;
    const short = { durationMs: 6 * MINUTE };
    const soldA = await makeLot(auctioneer.user, short);
    const soldB = await makeLot(auctioneer.user, short);
    const unsold = await makeLot(auctioneer.user, short);
    const stillLive = await makeLot(auctioneer.user, { durationMs: 3 * HOUR });
    const scheduled = await makeLot(auctioneer.user, { startsInMs: 2 * HOUR });
    const cancelled = await makeLot(auctioneer.user);
    await auctioneer.user.api.postJson(API.lotCancel(cancelled.id));
    const other = await newActor({ role: 'auctioneer' });
    const foreign = await makeLot(other.user, short);

    await placeBid(bidderA.user, soldA.id, 12_000);
    await placeBid(bidderB.user, soldA.id, 15_500); // sold for 15,500
    await placeBid(bidderA.user, soldB.id, 20_000); // sold for 20,000
    await placeBid(bidderA.user, stillLive.id, 11_000);
    await placeBid(bidderB.user, foreign.id, 30_000); // somebody else's sale: not counted here

    const lastEnd = new Date(Math.max(...[soldA, soldB, unsold, foreign].map((l) => new Date(l.endsAt).getTime()))).toISOString();
    await endLot(clock, { id: soldA.id, endsAt: lastEnd }, auctioneer.user);
    await refreshReadPass([auctioneer.context, other.context]);

    await page.goto(ROUTES.seller);
    await expect(centsOf(page.getByTestId(TID.seller.statReceived))).toHaveAttribute('data-cents', '35500');
    await expect(page.getByTestId(TID.seller.statEnded)).toContainText('3');
    await expect(page.getByTestId(TID.seller.statLive)).toContainText('1');
    await expect(page.getByTestId(TID.seller.statScheduled)).toContainText('1');
    await expect(page.getByTestId(`${TID.seller.tabPrefix}all`)).toContainText('(6)');

    await page.getByTestId(`${TID.seller.tabPrefix}ended`).click();
    await expect(page.getByTestId(TID.seller.row)).toHaveCount(3);
    const resultOf = (id: string) => sellerRow(page, id).getByTestId(TID.seller.result);
    await expect(resultOf(soldA.id)).toContainText('Sold');
    await expect(centsOf(resultOf(soldA.id))).toHaveAttribute('data-cents', '15500');
    await expect(centsOf(resultOf(soldB.id))).toHaveAttribute('data-cents', '20000');
    await expect(resultOf(unsold.id)).toContainText('No winner');
    await expect(resultOf(unsold.id)).not.toContainText('Sold');
    await expect(sellerRow(page, soldA.id).getByTestId(TID.seller.bidCount)).toHaveText('2');
    await expect(sellerRow(page, unsold.id).getByTestId(TID.seller.bidCount)).toHaveText('0');
    await expect(page.getByTestId(TID.seller.cancel)).toHaveCount(0);

    await page.getByTestId(`${TID.seller.tabPrefix}live`).click();
    await expect(sellerRow(page, stillLive.id).getByTestId(TID.seller.bidCount)).toHaveText('1');
    await expect(centsOf(sellerRow(page, stillLive.id))).toHaveAttribute('data-cents', '11000');

    // the total is the money the auctioneer actually received (ledger/wallet) and excludes other auctioneers' sales
    expect((await db.wallet(auctioneer.user.id))?.totalCents).toBe(35_500);
    const mine = await auctioneer.user.api.getJson<SellerPanel>(API.lotsMine);
    expect(mine.totalReceivedCents).toBe(35_500);
    const theirs = await other.user.api.getJson<SellerPanel>(API.lotsMine);
    expect(theirs.totalReceivedCents).toBe(30_000);
    expect(mine.counts).toEqual({ live: 1, scheduled: 1, ended: 3, cancelled: 1 });

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await page.getByTestId(`${TID.seller.tabPrefix}ended`).click();
    await expect(resultOf(soldA.id)).toContainText('Arrematado');
    await expect(resultOf(unsold.id)).toContainText('Sem vencedor');
    await expect(page.getByTestId(TID.seller.statEnded)).toContainText('Encerrados');

    // the item of an ended lot is free again (BR-LOT-10)
    const relist = await makeLot(auctioneer.user, { sourceItemId: (await db.lot(soldA.id))!.sourceItemId });
    expect(relist.state).toBe('LIVE');
    void scheduled;
  });
});
