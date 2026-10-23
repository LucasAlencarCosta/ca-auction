import { API } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { ROUTES, TID } from '../../support/selectors';
import { onlyPrice, uniquePrice } from '../showcase/helpers';
import { cardLocator, exactQuery, expect, freeCard, makeLot, openSearch, requireScryfall, searchCard, test, warmItem } from '../lots/kit';

/**
 * UC06 item search (BR-EXT-01, BR-EXT-03, BR-EXT-04, BR-EXT-05, BR-LOT-10).
 * Searches go to the real Scryfall API (queries pin Vintage Masters printings, so ids are stable); failures are simulated with
 * the `catalog` fixture (exclusive: those tests wait for the rest of the suite and run alone, so they are kept short).
 */
test.describe('UC06 item search: results', () => {
  test('a result shows image, title, subtitle, translated attributes, source credit and the choose action; the language switch translates them', async ({ auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page: p } = auctioneer;
    await openSearch(p);
    const result = await searchCard(p, card);

    await expect(p.getByTestId(TID.catalog.summary)).toContainText('Results: 1');
    await expect(p.getByTestId(TID.catalog.summary)).toContainText('Scryfall');
    await expect(result.locator('img')).toBeVisible();
    await expect(result.getByTestId(TID.catalog.itemTitle)).toHaveText(card.name);
    await expect(result).toContainText('Vintage Masters'); // subtitle: set · year
    await expect(result.getByTestId(`${TID.catalog.attributePrefix}rarity`)).toContainText('Rarity');
    await expect(result.getByTestId(`${TID.catalog.attributePrefix}type`)).toContainText('Type');
    await expect(result.getByTestId(TID.catalog.itemSourceLink)).toHaveAttribute('href', /^https:\/\/scryfall\.com\//);
    await expect(result.getByTestId(TID.catalog.itemSourceLink)).toHaveText('View at Scryfall');
    await expect(result.getByTestId(TID.catalog.itemChoose)).toBeEnabled();
    await expect(result.getByTestId(TID.catalog.itemChoose)).toHaveText('Choose this item');
    await expect(result.getByTestId(TID.catalog.itemInAuction)).toHaveCount(0);
    await expect(result.getByTestId(TID.catalog.itemFromPrevious)).toHaveCount(0);

    await p.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(p.getByTestId(TID.catalog.summary)).toContainText('Resultados: 1');
    await expect(result.getByTestId(`${TID.catalog.attributePrefix}rarity`)).toContainText('Raridade');
    await expect(result.getByTestId(`${TID.catalog.attributePrefix}type`)).toContainText('Tipo');
    await expect(result.getByTestId(TID.catalog.itemSourceLink)).toHaveText('Ver em Scryfall');
    await expect(result.getByTestId(TID.catalog.itemChoose)).toHaveText('Escolher este item');
    // the search stays in place after switching the language
    await expect(p.getByTestId(TID.catalog.searchInput)).toHaveValue(exactQuery(card));
  });

  test('before typing the page offers the idle state and a submit with an empty box searches nothing', async ({ auctioneer }) => {
    await requireScryfall(auctioneer.user.api);
    const { page } = auctioneer;
    const searches: string[] = [];
    page.on('request', (r) => { if (new URL(r.url()).pathname === API.catalogSearch) searches.push(r.url()); });
    await openSearch(page);
    await expect(page.getByTestId(TID.newLot.stepPrefix + 'search')).toHaveAttribute('data-state', 'current');
    await page.getByTestId(TID.catalog.searchSubmit).click();
    await expect(page.getByTestId(TID.catalog.idle)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.loading)).toHaveCount(0);
    expect(searches).toHaveLength(0);
  });

  test('no results shows the empty state naming the query, and nothing is offered to choose', async ({ auctioneer }) => {
    await requireScryfall(auctioneer.user.api);
    const { page } = auctioneer;
    await openSearch(page);
    const query = `zzqx-no-such-card-${Date.now().toString(36)}`;
    await page.getByTestId(TID.catalog.searchInput).fill(query);
    await expect(page.getByTestId(TID.catalog.empty)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.empty)).toContainText(`No results for “${query}”`);
    await expect(page.getByTestId(TID.catalog.itemCard)).toHaveCount(0);
    await expect(page.getByTestId(TID.catalog.unavailable)).toHaveCount(0);

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(page.getByTestId(TID.catalog.empty)).toContainText(`Nenhum resultado para “${query}”`);
  });

  test('typing fires ONE search after the pause, not one per key (BR-EXT-05); the search button skips the pause', async ({ auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    const searches: string[] = [];
    page.on('request', (r) => { if (new URL(r.url()).pathname === API.catalogSearch) searches.push(new URL(r.url()).searchParams.get('q') ?? ''); });
    await openSearch(page);
    const input = page.getByTestId(TID.catalog.searchInput);
    await input.pressSequentially(exactQuery(card), { delay: 30 }); // faster than the debounce
    await expect(cardLocator(page, card.id)).toBeVisible();
    expect(searches).toEqual([exactQuery(card)]);

    // the same text again, straight from the button, reuses the recent result (no second request: BR-EXT-05)
    await page.getByTestId(TID.catalog.searchSubmit).click();
    await expect(cardLocator(page, card.id)).toBeVisible();
    expect(searches).toHaveLength(1);
  });

  test('repeated searches reuse the recent result on the API (fromCache), and a bidder cannot search at all', async ({ auctioneer, bidderA, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const url = `${API.catalogSearch}?q=${encodeURIComponent(exactQuery(card))}`;
    const first = await auctioneer.user.api.get(url);
    expect(first.status).toBe(200);
    expect(first.body.items.map((i: { sourceId: string }) => i.sourceId)).toEqual([card.id]);
    const second = await auctioneer.user.api.get(url);
    expect(second.body.fromCache).toBe(true);
    expect(second.body.items[0].title).toBe(card.name);

    expect((await bidderA.user.api.get(url)).status).toBe(403);
    expect((await auctioneer.user.api.get(`${API.catalogSearch}?q=`)).status).toBe(400);
  });

  test('an item already in an active lot is listed as "In auction" and cannot be chosen (BR-LOT-10)', async ({ auctioneer, newActor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const other = await newActor({ role: 'auctioneer' });
    await makeLot(other.user, { sourceItemId: card.id });

    const { page } = auctioneer;
    await openSearch(page);
    const result = await searchCard(page, card);
    await expect(result.getByTestId(TID.catalog.itemInAuction)).toHaveText('In auction');
    const choose = result.getByTestId(TID.catalog.itemChoose);
    await expect(choose).toBeDisabled();
    await expect(choose).toHaveText('Already in auction');
    await choose.click({ force: true }); // a disabled button does nothing
    await expect(page).toHaveURL(ROUTES.sellerItems);
    await expect(page.getByTestId(TID.catalog.page)).toBeVisible();

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(result.getByTestId(TID.catalog.itemInAuction)).toHaveText('Em leilão');
    await expect(choose).toHaveText('Já em leilão');
  });
});

test.describe('UC06 item search: external API failures (BR-EXT-03, BR-EXT-04)', () => {
  test('API down: the page warns, offers the items viewed before (marked "from a previous search") and the rest of the app keeps working', async ({ catalog, page: visitor, auctioneer, visitorApi, db }) => {
    await requireScryfall(auctioneer.user.api);
    const seen = await freeCard(db);
    const lotCard = await freeCard(db, [seen.id]);
    const { page } = auctioneer;
    const price = uniquePrice();
    const lot = await makeLot(auctioneer.user, { sourceItemId: lotCard.id, startingBidCents: price });

    await openSearch(page);
    await searchCard(page, seen); // viewed while the API was fine
    await catalog.setMode('down');

    const other = await freeCard(db, [seen.id, lotCard.id]);
    await page.getByTestId(TID.catalog.searchInput).fill(exactQuery(other));
    await expect(page.getByTestId(TID.catalog.unavailable)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.unavailable)).toContainText('Item search is unavailable right now');
    await expect(page.getByTestId(TID.catalog.unavailable)).toContainText('The rest of the platform keeps working');
    const recentCard = page.getByTestId(TID.catalog.recent).locator(`[data-source-id="${seen.id}"]`);
    await expect(recentCard).toBeVisible();
    await expect(recentCard.getByTestId(TID.catalog.itemFromPrevious)).toHaveText('From a previous search');
    await expect(recentCard.getByTestId(TID.catalog.itemChoose)).toBeEnabled();
    await expect(cardLocator(page, other.id)).toHaveCount(0);

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(page.getByTestId(TID.catalog.unavailable)).toContainText('A busca de itens está indisponível');
    await expect(recentCard.getByTestId(TID.catalog.itemFromPrevious)).toHaveText('Da consulta anterior');
    await page.getByTestId(`${TID.layout.languageButtonPrefix}en`).click();

    // everything that does not search keeps working while the API is down (BR-EXT-02)
    await visitor.goto(`/lots/${lot.id}`);
    await expect(visitor.getByTestId(TID.room.title)).toHaveText(lotCard.name);
    await visitor.goto(onlyPrice(price));
    await expect(visitor.locator(`[data-testid="${TID.lotCard.card}"][data-lot-id="${lot.id}"]`)).toBeVisible();
    expect((await visitorApi.get(API.lot(lot.id))).status).toBe(200);

    // choosing a recent item continues the wizard with the cached copy
    await recentCard.getByTestId(TID.catalog.itemChoose).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.item)).toContainText(seen.name);
  });

  test('API down with nothing viewed before says so; once the API is back "Try again" shows the results', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    await catalog.setMode('down');
    await db.query('DELETE FROM catalog_item_cache');
    await openSearch(page);
    await page.getByTestId(TID.catalog.searchInput).fill(exactQuery(card));
    await expect(page.getByTestId(TID.catalog.unavailable)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.recentEmpty)).toHaveText('No recently viewed items yet.');
    await expect(page.getByTestId(TID.catalog.recent)).toHaveCount(0);

    await catalog.setMode('normal');
    await page.getByTestId(TID.catalog.retry).click();
    await expect(cardLocator(page, card.id)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.unavailable)).toHaveCount(0);
  });

  test('rate limited: the page shows the hint with the wait, locks "Try again" during it and unlocks it afterwards', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    await catalog.setMode('rate_limited');
    await openSearch(page);
    await page.getByTestId(TID.catalog.searchInput).fill(exactQuery(card));
    const banner = page.getByTestId(TID.catalog.rateLimited);
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Too many searches in a short time');
    await expect(page.getByTestId(TID.catalog.retry)).toBeDisabled();
    await expect(page.getByTestId(TID.catalog.retry)).toContainText(/Try again in \d s/);
    await expect(page.getByTestId(TID.catalog.unavailable)).toHaveCount(0);

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(banner).toContainText('Muitas buscas em pouco tempo');

    await catalog.setMode('normal');
    await expect(page.getByTestId(TID.catalog.retry)).toBeEnabled({ timeout: 10_000 }); // the wait is the countdown the API announced (5 s)
    await page.getByTestId(TID.catalog.retry).click();
    await expect(cardLocator(page, card.id)).toBeVisible();
    await expect(banner).toHaveCount(0);
  });

  test('API-level: down answers SEARCH_UNAVAILABLE with the recent items, rate limit answers SEARCH_RATE_LIMITED with the wait', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    await warmItem(auctioneer.user, card, db);
    await catalog.setMode('down');
    const down = await auctioneer.user.api.get(`${API.catalogSearch}?q=${encodeURIComponent(exactQuery(card))}`);
    expect(down.status).toBe(503);
    expect(errorCode(down)).toBe('SEARCH_UNAVAILABLE');
    expect(down.body.data.recent.map((i: { sourceId: string }) => i.sourceId)).toContain(card.id);
    expect((await auctioneer.user.api.get(API.catalogRecent)).body.items.map((i: { sourceId: string }) => i.sourceId)).toContain(card.id);

    await catalog.setMode('rate_limited');
    const limited = await auctioneer.user.api.get(`${API.catalogSearch}?q=${encodeURIComponent(exactQuery(card))}`);
    expect(limited.status).toBe(429);
    expect(errorCode(limited)).toBe('SEARCH_RATE_LIMITED');
    expect(limited.body.data.retryAfterSec).toBeGreaterThan(0);
  });

  test('item without image: the card and the next steps show the neutral fallback and the item can still be chosen (BR-EXT-04)', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    await catalog.setMode('no_image');
    await openSearch(page);
    const result = await searchCard(page, card);
    await expect(result.getByTestId(TID.catalog.imageFallback)).toBeVisible();
    await expect(result.locator('img')).toHaveCount(0);
    await expect(result.getByTestId(TID.catalog.itemTitle)).toHaveText(card.name);
    await result.getByTestId(TID.catalog.itemChoose).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.item).getByTestId(TID.catalog.imageFallback)).toBeVisible();
  });

  test('item without title is not listed: the search shows no results instead of a nameless card', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    await catalog.setMode('no_title');
    await openSearch(page);
    await page.getByTestId(TID.catalog.searchInput).fill(exactQuery(card));
    await expect(page.getByTestId(TID.catalog.empty)).toBeVisible();
    await expect(page.getByTestId(TID.catalog.itemCard)).toHaveCount(0);

    // and the API never hands out such an item to a lot: it is no longer available at the source
    const res = await auctioneer.user.api.post(API.lots, {
      source: 'scryfall', sourceItemId: card.id, startingBidCents: 10_000, minIncrementCents: 1_000, startMode: 'NOW',
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(res.status).toBe(404);
    expect(errorCode(res)).toBe('ITEM_UNAVAILABLE');
  });
});
