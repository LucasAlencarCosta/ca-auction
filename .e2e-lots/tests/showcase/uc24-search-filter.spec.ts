import { ClockControl } from '../../support/clock';
import { expect, test } from '../../support/fixtures';
import { HOUR, MINUTE, createLot, placeBid, uniqueId } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { cardOf, cards, onlyPrice, shownLotIds, showcaseApi, showcaseUrl, tab, uniquePrice } from './helpers';

// UC24 (optional O1): text search, price range, "ends within", shareable URL state.
// Lots created here share one unique price (or a narrow unique band) and the URL filters on it, so parallel tests never interfere.
const clock = new ClockControl(); // only reads the server time to compute lot dates

const search = (page: import('@playwright/test').Page) => page.getByTestId(TID.showcase.search);
const minInput = (page: import('@playwright/test').Page) => page.getByTestId(TID.showcase.min);
const maxInput = (page: import('@playwright/test').Page) => page.getByTestId(TID.showcase.max);
const within = (page: import('@playwright/test').Page) => page.getByTestId(TID.showcase.within);
const reais = (cents: number) => (cents / 100).toFixed(2);

test.describe('UC24 text search', () => {
  test('typing a lot title finds it (case-insensitive), narrows the URL, and the other lots disappear', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price });
    await page.goto(onlyPrice(price));
    await expect(cardOf(page, lot.id)).toBeVisible();

    // restrict by title only (price band removed) to prove the text filter itself
    await page.goto(showcaseUrl({ area: 'live' }));
    await search(page).fill(lot.title.toUpperCase());
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(lot.title.toUpperCase());
    await expect(cardOf(page, lot.id)).toBeVisible();
    // every card shown contains the text, none of the non-matching lots remain
    const titles = await cards(page).getByTestId(TID.lotCard.title).allInnerTexts();
    expect(titles.length).toBeGreaterThan(0);
    for (const t of titles) expect(t.toLowerCase()).toContain(lot.title.toLowerCase());
    const all = await showcaseApi(auctioneer.user.api, 'area=live');
    expect(await cards(page).count()).toBeLessThan(all.total);
  });

  test('a partial word matches, and the tab counter follows the filter', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price });
    const fragment = lot.title.slice(0, Math.max(3, Math.min(5, lot.title.length)));
    await page.goto(showcaseUrl({ area: 'live', minCents: price, maxCents: price }));
    await search(page).fill(fragment.toLowerCase());
    await expect(page).toHaveURL(/q=/);
    await expect(cardOf(page, lot.id)).toBeVisible();
    const api = await showcaseApi(auctioneer.user.api, `area=live&q=${encodeURIComponent(fragment)}&minCents=${price}&maxCents=${price}`);
    await expect(tab(page, 'live')).toContainText(`(${api.counts.live})`);
    await expect(page.getByTestId(TID.showcase.total)).toHaveAttribute('data-total', String(api.total));
  });

  test('no match: friendly "no lots match" state with a clear button that restores the list', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live' }));
    await expect(cards(page).first()).toBeVisible();
    await search(page).fill(`zz-no-such-card-${uniqueId()}`);
    const empty = page.getByTestId(TID.showcase.empty);
    await expect(empty).toContainText('No lots match your filters');
    await expect(cards(page)).toHaveCount(0);
    await expect(tab(page, 'live')).toContainText('(0)');
    await expect(page.getByTestId(TID.showcase.pagination)).toHaveCount(0);

    await empty.getByRole('button', { name: 'Clear filters' }).click();
    await expect(cards(page).first()).toBeVisible();
    await expect(search(page)).toHaveValue('');
    await expect(page).not.toHaveURL(/q=/);
  });

  test('the clear-filters button resets every filter at once', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live', q: 'a', minCents: 100, maxCents: 99_999_999, endsWithinMin: 1440 }));
    await expect(search(page)).toHaveValue('a');
    await expect(minInput(page)).toHaveValue('1.00');
    await expect(within(page)).toHaveValue('1440');
    await page.getByTestId(TID.showcase.clear).click();
    await expect(page).toHaveURL(/\/auctions\?area=live$/);
    await expect(search(page)).toHaveValue('');
    await expect(minInput(page)).toHaveValue('');
    await expect(maxInput(page)).toHaveValue('');
    await expect(within(page)).toHaveValue('');
    await expect(page.getByTestId(TID.showcase.clear)).toHaveCount(0); // nothing left to clear
  });

  test('the header search box sends the visitor to the showcase with ?q=', async ({ page, auctioneer }) => {
    const lot = await createLot({ seller: auctioneer.user, clock });
    await page.goto(ROUTES.home);
    await page.getByTestId(TID.layout.search).fill(lot.title);
    await page.getByTestId(TID.layout.search).press('Enter');
    await expect(page).toHaveURL(/\/auctions\?q=/);
    await expect(search(page)).toHaveValue(lot.title);
    await expect(cardOf(page, lot.id)).toBeVisible();
  });

  test('searching works on the scheduled and ended tabs too', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, startsInMs: 3 * HOUR, durationMs: HOUR });
    await page.goto(showcaseUrl({ area: 'scheduled', q: lot.title }));
    await expect(cardOf(page, lot.id)).toBeVisible();
    await tab(page, 'ended').click();
    await expect(page).toHaveURL(/area=ended/);
    await expect(page).toHaveURL(/q=/); // the text filter is kept when switching tabs
    await expect(cardOf(page, lot.id)).toHaveCount(0);
  });
});

test.describe('UC24 price filter (current bid, or the starting bid while there are no bids)', () => {
  test('min and max narrow the list; both together select one lot; the URL carries the cents', async ({ page, auctioneer }) => {
    const base = uniquePrice();
    const [a, b, c] = [base, base + 10_000, base + 20_000];
    const idOf: Record<number, string> = {};
    for (const price of [c, a, b]) idOf[price] = (await createLot({ seller: auctioneer.user, clock, startingBidCents: price })).id;
    const ours = new Set(Object.values(idOf));
    const shownOurs = async () => (await shownLotIds(page)).filter((id) => ours.has(id)).sort();

    // a narrow, unique band keeps other tests' lots out of the way
    await page.goto(showcaseUrl({ area: 'live', minCents: a, maxCents: c }));
    await expect.poll(shownOurs).toEqual([idOf[a]!, idOf[b]!, idOf[c]!].sort());

    await minInput(page).fill(reais(b));
    await expect(page).toHaveURL(new RegExp(`minCents=${b}`));
    await expect.poll(shownOurs).toEqual([idOf[b]!, idOf[c]!].sort());
    await expect(cardOf(page, idOf[a]!)).toHaveCount(0);

    await maxInput(page).fill(reais(b));
    await expect(page).toHaveURL(new RegExp(`maxCents=${b}`));
    await expect(cards(page)).toHaveCount(1);
    await expect(cardOf(page, idOf[b]!)).toBeVisible();
  });

  test('bounds are inclusive: a lot priced exactly at min and at max is included', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price });
    await page.goto(onlyPrice(price)); // min = max = price
    await expect(cardOf(page, lot.id)).toBeVisible();
    const q = encodeURIComponent(lot.title);
    expect((await showcaseApi(auctioneer.user.api, `area=live&minCents=${price}&q=${q}`)).items.map((l) => l.id)).toContain(lot.id);
    expect((await showcaseApi(auctioneer.user.api, `area=live&maxCents=${price}&q=${q}`)).items.map((l) => l.id)).toContain(lot.id);
    expect((await showcaseApi(auctioneer.user.api, `area=live&minCents=${price + 1}&q=${q}`)).items.map((l) => l.id)).not.toContain(lot.id);
    expect((await showcaseApi(auctioneer.user.api, `area=live&maxCents=${price - 1}&q=${q}`)).items.map((l) => l.id)).not.toContain(lot.id);
  });

  test('the price compared is the CURRENT bid once there are bids', async ({ page, auctioneer, bidderA }) => {
    const start = 100_000 + Math.floor(Math.random() * 500_000);
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: start });
    await placeBid(bidderA.user, lot.id, start + 40_000); // current bid is now start + 40,000

    // max below the current bid (but above the starting bid) must NOT include it
    const withMax = await showcaseApi(auctioneer.user.api, `area=live&maxCents=${start + 10_000}&minCents=${start}`);
    expect(withMax.items.map((l) => l.id)).not.toContain(lot.id);
    await page.goto(showcaseUrl({ area: 'live', minCents: start + 40_000, maxCents: start + 40_000 }));
    await expect(cardOf(page, lot.id)).toBeVisible();
    await expect(cardOf(page, lot.id).getByTestId(TID.lotCard.bid)).toHaveAttribute('data-cents', String(start + 40_000));
    await page.goto(showcaseUrl({ area: 'live', minCents: start, maxCents: start + 10_000 }));
    await expect(cards(page).first().or(page.getByTestId(TID.showcase.empty))).toBeVisible();
    await expect(cardOf(page, lot.id)).toHaveCount(0);
  });

  test('min greater than max is not an error: it simply matches nothing', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live', minCents: 900_000, maxCents: 100_000 }));
    await expect(page.getByTestId(TID.showcase.empty)).toContainText('No lots match your filters');
    await expect(page.getByTestId(TID.showcase.error)).toHaveCount(0);
  });

  test('typing a money value in either notation is understood (1.234,56 and 1234.56)', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live' }));
    await minInput(page).fill('1.234,56');
    await expect(page).toHaveURL(/minCents=123456(&|$)/);
    await minInput(page).fill('1234.56');
    await expect(page).toHaveURL(/minCents=123456(&|$)/);
    await minInput(page).fill('');
    await expect(page).not.toHaveURL(/minCents=/);
  });
});

test.describe('UC24 "ends within" filter (live tab only)', () => {
  test('each option keeps only lots ending inside the window', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const make = (durationMs: number) => createLot({ seller: auctioneer.user, clock, startingBidCents: price, durationMs });
    const ten = await make(10 * MINUTE);
    const fifty = await make(50 * MINUTE);
    const fiveH = await make(5 * HOUR);
    const twentyH = await make(20 * HOUR);
    const threeD = await make(72 * HOUR);
    const everyone = [ten, fifty, fiveH, twentyH, threeD].map((l) => l.id);

    await page.goto(onlyPrice(price, { area: 'live' }));
    await expect(cards(page)).toHaveCount(5);
    const expectShown = async (shown: string[]) => {
      await expect(cards(page)).toHaveCount(shown.length);
      expect(await shownLotIds(page)).toEqual(everyone.filter((id) => shown.includes(id))); // nearest end first
    };

    await within(page).selectOption('15');
    await expect(page).toHaveURL(/endsWithinMin=15/);
    await expectShown([ten.id]);
    await within(page).selectOption('60');
    await expectShown([ten.id, fifty.id]);
    await within(page).selectOption('360');
    await expectShown([ten.id, fifty.id, fiveH.id]);
    await within(page).selectOption('1440');
    await expectShown([ten.id, fifty.id, fiveH.id, twentyH.id]);
    await expect(tab(page, 'live')).toContainText('(4)'); // the counter honours the filter
    await within(page).selectOption('');
    await expectShown(everyone);
    await expect(page).not.toHaveURL(/endsWithinMin/);
  });

  test('"time left" is only offered on the live tab and is dropped from the URL on the other tabs', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live', endsWithinMin: 60 }));
    await expect(within(page)).toHaveValue('60');
    await tab(page, 'scheduled').click();
    await expect(page).toHaveURL(/area=scheduled/);
    await expect(page).not.toHaveURL(/endsWithinMin/);
    await expect(within(page)).toHaveCount(0);
    await tab(page, 'live').click();
    await expect(within(page)).toBeVisible();
  });

  test('the API ignores nothing silently: an invalid endsWithinMin is a VALIDATION_FAILED, not an unfiltered list', async ({ auctioneer }) => {
    const bad = await auctioneer.user.api.get('/api/lots?area=live&endsWithinMin=0');
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
  });
});

test.describe('UC24 shareable URL state', () => {
  test('a URL with all filters opens another browser with the same inputs filled and the same results', async ({ browser, auctioneer, baseURL }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, durationMs: 45 * MINUTE });
    await createLot({ seller: auctioneer.user, clock, startingBidCents: price, durationMs: 4 * HOUR }); // outside "ends within 60"
    const url = showcaseUrl({ area: 'live', q: lot.title.slice(0, 4), minCents: price, maxCents: price, endsWithinMin: 60 });

    const friend = await browser.newContext({ baseURL, locale: 'en-US' });
    try {
      const p = await friend.newPage();
      await p.goto(url);
      await expect(search(p)).toHaveValue(lot.title.slice(0, 4));
      await expect(minInput(p)).toHaveValue(reais(price));
      await expect(maxInput(p)).toHaveValue(reais(price));
      await expect(within(p)).toHaveValue('60');
      await expect(tab(p, 'live')).toHaveAttribute('aria-selected', 'true');
      await expect(cards(p)).toHaveCount(1);
      await expect(cardOf(p, lot.id)).toBeVisible();
    } finally {
      await friend.close();
    }
  });

  test('changing a filter on page 2 goes back to page 1 and drops ?page=', async ({ page, auctioneer }) => {
    const lot = await createLot({ seller: auctioneer.user, clock });
    await page.goto(showcaseUrl({ area: 'live', page: 2 }));
    await expect(page).toHaveURL(/page=2/);
    await search(page).fill(lot.title);
    await expect(page).toHaveURL(/q=/);
    await expect(page).not.toHaveURL(/page=/);
    await expect(cardOf(page, lot.id)).toBeVisible();
  });

  test('filter edits replace the history entry, tab changes add one (back returns to the previous tab)', async ({ page }) => {
    await page.goto(showcaseUrl({ area: 'live' }));
    await tab(page, 'ended').click();
    await expect(page).toHaveURL(/area=ended/);
    await search(page).fill('zz-whatever');
    await expect(page).toHaveURL(/q=zz-whatever/);
    await page.goBack(); // skips the filter edit: straight back to the live tab
    await expect(page).toHaveURL(/area=live/);
    await expect(tab(page, 'live')).toHaveAttribute('aria-selected', 'true');
  });

  test('malformed filter values in the URL are ignored instead of breaking the page', async ({ page }) => {
    await page.goto('/auctions?area=live&minCents=abc&maxCents=-5&endsWithinMin=1.5&page=0');
    await expect(cards(page).first()).toBeVisible();
    await expect(minInput(page)).toHaveValue('');
    await expect(maxInput(page)).toHaveValue('');
    await expect(within(page)).toHaveValue('');
    await expect(page.getByTestId(TID.showcase.error)).toHaveCount(0);
  });

  test('typing is debounced: one burst of keystrokes produces one narrowed URL, not one per key', async ({ page }) => {
    const queries: string[] = [];
    page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname === '/api/lots') queries.push(u.search); });
    await page.goto(showcaseUrl({ area: 'live' }));
    await expect(cards(page).first()).toBeVisible();
    const before = queries.length;
    await search(page).pressSequentially('zzqx', { delay: 30 });
    await expect(page).toHaveURL(/q=zzqx/);
    await expect(page.getByTestId(TID.showcase.empty)).toBeVisible();
    const withText = queries.slice(before).filter((q) => q.includes('q='));
    expect(withText.every((q) => q.includes('q=zzqx'))).toBe(true); // never q=z, q=zz...
  });
});
