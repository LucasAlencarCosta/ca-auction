import type { Page } from '@playwright/test';
import { API, type LotRoom } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { postLot } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { advanceKeepingPass, cardOf, onlyPrice, uniquePrice } from '../showcase/helpers';
import {
  HOUR, MINUTE, chooseCard, expect, fillConditions, freeCard, goToReview, makeLot, newestLot, publish, reachReview, readClock, requireScryfall,
  sellerRow, test, centsOf, type PoolCard,
} from './kit';

/**
 * UC07 create a lot (BR-LOT-01..04, BR-LOT-09, BR-LOT-10, BR-EXT-02, BR-EXT-03). Search -> conditions -> review -> publish, through the UI.
 * Tests that move the clock or the catalog mode use the exclusive fixtures and stay short; the rest run in parallel.
 */
const serverMs = async () => (await readClock.now()).getTime();
const reviewError = (page: Page) => page.getByTestId(TID.review.error);

async function startWizard(page: Page, card: PoolCard) {
  await chooseCard(page, card);
}

test.describe('UC07 create a lot: happy paths', () => {
  test('start now: search, conditions, review and publish; the lot is LIVE in the seller panel and in the showcase with a full copy of the item', async ({ auctioneer, page: visitor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    const price = uniquePrice();

    await chooseCard(page, card);
    await expect(page.getByTestId(`${TID.newLot.stepPrefix}conditions`)).toHaveAttribute('data-state', 'current');
    await expect(page.getByTestId(TID.newLot.item)).toContainText(card.name);
    await expect(page.getByTestId(TID.newLot.timezoneNote)).toContainText('Times use your time zone');
    await fillConditions(page, { startingBidCents: price, minIncrementCents: 2_500, mode: 'NOW', description: 'Near mint, kept in a binder.' });
    await goToReview(page);

    const summary = page.getByTestId(TID.review.summary);
    await expect(page.getByTestId(`${TID.newLot.stepPrefix}review`)).toHaveAttribute('data-state', 'current');
    await expect(summary.getByTestId(TID.review.item)).toContainText(card.name);
    await expect(centsOf(summary.getByTestId(TID.review.startingBid))).toHaveAttribute('data-cents', String(price));
    await expect(centsOf(summary.getByTestId(TID.review.minIncrement))).toHaveAttribute('data-cents', '2500');
    await expect(summary.getByTestId(TID.review.startsAt)).toContainText('Right after publishing');
    await expect(summary.getByTestId(TID.review.duration)).toContainText('2 h');
    await expect(summary.getByTestId(TID.review.description)).toContainText('Near mint');
    // times carry an explicit time zone (BR-LOT-04)
    const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    await expect(summary.getByTestId(TID.review.endsAt)).toContainText(`(${zone})`);

    await publish(page);
    await expect(page.getByTestId(TID.toast)).toContainText(`“${card.name}” was published.`);
    const lot = await newestLot(auctioneer.user);
    expect(lot.title).toBe(card.name);
    expect(lot.state).toBe('LIVE');
    const row = sellerRow(page, lot.id);
    await expect(row).toBeVisible();
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Live');
    await expect(row.getByTestId(TID.seller.bidCount)).toHaveText('0');
    await expect(page.getByTestId(TID.seller.statLive)).toContainText('1');
    await expect(page.getByTestId(`${TID.seller.tabPrefix}live`)).toContainText('(1)');
    await expect(row.getByTestId(TID.seller.cancel)).toBeEnabled();

    // the showcase (a visitor) lists it as live, priced at the starting bid
    await visitor.goto(onlyPrice(price, { area: 'live' }));
    await expect(cardOf(visitor, lot.id)).toBeVisible();
    await expect(cardOf(visitor, lot.id)).toHaveAttribute('data-state', 'LIVE');
    await expect(centsOf(cardOf(visitor, lot.id))).toHaveAttribute('data-cents', String(price));

    // the lot keeps a full copy of the item (BR-LOT-01) and the description
    const room = await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id));
    expect(room.title).toBe(card.name);
    expect(room.imageUrl).toMatch(/^https:\/\//);
    expect(room.attributes.length).toBeGreaterThan(2);
    expect(room.source).toBe('scryfall');
    expect(room.description).toBe('Near mint, kept in a binder.');
    expect(room.minIncrementCents).toBe(2_500);
    expect(new Date(room.endsAt).getTime() - new Date(room.startsAt).getTime()).toBeGreaterThan(HOUR);
    await visitor.goto(ROUTES.lot(lot.id));
    await expect(visitor.getByTestId(TID.room.title)).toHaveText(card.name);
    await expect(visitor.getByTestId('auctions-room-description')).toHaveText('Near mint, kept in a binder.');
  });

  test('scheduled: the lot appears under Scheduled, opens by itself when the clock passes its start and the showcase moves it to Live', async ({ clock, auctioneer, page: visitor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    const price = uniquePrice();
    const now = (await clock.now()).getTime();

    await reachReview(page, card, { startingBidCents: price, minIncrementCents: 1_000, mode: 'SCHEDULED', startsAt: now + 90 * MINUTE, endsAt: now + 150 * MINUTE });
    await expect(page.getByTestId(TID.review.startsAt)).not.toContainText('Right after publishing');
    await expect(page.getByTestId(TID.review.duration)).toContainText('1 h');
    await publish(page);

    const lot = await newestLot(auctioneer.user);
    expect(lot.state).toBe('SCHEDULED');
    await expect(page.getByTestId(TID.seller.statScheduled)).toContainText('1');
    await page.getByTestId(`${TID.seller.tabPrefix}scheduled`).click();
    const row = sellerRow(page, lot.id);
    await expect(row.getByTestId(TID.seller.state)).toHaveText('Scheduled');
    await expect(row.getByTestId(TID.seller.result)).toContainText('Opens');
    await expect(row.getByTestId(TID.seller.cancel)).toBeEnabled();

    await visitor.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(cardOf(visitor, lot.id)).toBeVisible();
    await visitor.goto(onlyPrice(price, { area: 'live' }));
    await expect(visitor.getByTestId(TID.showcase.empty)).toBeVisible();

    await advanceKeepingPass(clock, 91 * MINUTE, [auctioneer.context, visitor.context()]);
    await visitor.goto(onlyPrice(price, { area: 'live' }));
    await expect(cardOf(visitor, lot.id)).toHaveAttribute('data-state', 'LIVE');
    await visitor.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(visitor.getByTestId(TID.showcase.empty)).toBeVisible();

    await page.reload();
    await page.getByTestId(`${TID.seller.tabPrefix}live`).click();
    await expect(sellerRow(page, lot.id).getByTestId(TID.seller.state)).toHaveText('Live');
    await expect(page.getByTestId(TID.seller.statLive)).toContainText('1');
    await expect(page.getByTestId(TID.seller.statScheduled)).toContainText('0');
  });

  test('the review warns that a published lot cannot be edited; "Back and adjust" keeps the values; the published lot has no edit action (BR-LOT-09)', async ({ auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    const price = uniquePrice();
    await reachReview(page, card, { startingBidCents: price, minIncrementCents: 1_000, description: 'First wording' });

    const warning = page.getByTestId(TID.review.warning);
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('Once published, the lot cannot be edited');
    await expect(warning).toContainText('cancel it (only if it has no bids yet)');
    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(warning).toContainText('Depois de publicado, o lote não pode ser editado');
    await page.getByTestId(`${TID.layout.languageButtonPrefix}en`).click();

    await page.getByTestId(TID.review.back).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.startingBid)).toHaveValue((price / 100).toFixed(2));
    await expect(page.getByTestId(TID.newLot.description)).toHaveValue('First wording');
    await page.getByTestId(TID.newLot.description).fill('Second wording');
    await goToReview(page);
    await expect(page.getByTestId(TID.review.description)).toContainText('Second wording');

    // the draft survives a reload of the tab
    await page.reload();
    await expect(page.getByTestId(TID.review.summary)).toBeVisible();
    await publish(page);
    const lot = await newestLot(auctioneer.user);
    const row = sellerRow(page, lot.id);
    await expect(row.getByRole('button')).toHaveCount(1); // only "Cancel": no edit action
    await expect(row.getByTestId(TID.seller.cancel)).toBeVisible();
    for (const method of ['put', 'patch'] as const) {
      const res = method === 'put' ? await auctioneer.user.api.put(API.lot(lot.id), { startingBidCents: 5 }) : await auctioneer.user.api.request('PATCH', API.lot(lot.id), { body: { startingBidCents: 5 } });
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
    const unchanged = await auctioneer.user.api.getJson<LotRoom>(API.lot(lot.id));
    expect(unchanged.description).toBe('Second wording');
    expect(unchanged.startingBidCents).toBe(price);
  });

  test('opening a wizard step without the previous one sends the user back to it', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await page.goto(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.missing)).toBeVisible();
    await page.getByTestId('auctions-new-lot-missing-action').click();
    await expect(page).toHaveURL(ROUTES.sellerItems);
    await page.goto(ROUTES.reviewLot);
    await expect(page.getByTestId(TID.newLot.missing)).toBeVisible();
  });
});

test.describe('UC07 create a lot: field validation in the form (BR-LOT-02, BR-LOT-03)', () => {
  test.beforeEach(async ({ auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    await startWizard(auctioneer.page, await freeCard(db));
  });

  /** Nothing may be sent to the API while the form is invalid. */
  const watchPublishes = (page: Page) => {
    const sent: string[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === API.lots) sent.push(r.url()); });
    return sent;
  };

  test('missing fields: empty starting bid and increment are refused with a message on each field', async ({ auctioneer }) => {
    const { page } = auctioneer;
    const sent = watchPublishes(page);
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.banner)).toHaveText('Fix the highlighted fields to continue.');
    await expect(page.getByTestId(TID.newLot.startingBidError)).toHaveText('Enter a valid amount, with up to two decimal places.');
    await expect(page.getByTestId(TID.newLot.minIncrementError)).toHaveText('Enter a valid amount, with up to two decimal places.');
    await expect(page.getByTestId(TID.newLot.startsAtError)).toHaveCount(0);
    expect(sent).toHaveLength(0);

    // the messages follow the language and disappear as each field is fixed
    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(page.getByTestId(TID.newLot.startingBidError)).toContainText('Informe um valor válido');
    await page.getByTestId(TID.newLot.startingBid).fill('100.00');
    await expect(page.getByTestId(TID.newLot.startingBidError)).toHaveCount(0);
    await expect(page.getByTestId(TID.newLot.minIncrementError)).toBeVisible();
    await page.getByTestId(TID.newLot.minIncrement).fill('10.00');
    await expect(page.getByTestId(TID.newLot.banner)).toHaveCount(0);
  });

  test('zero values: a starting bid or increment of zero is refused', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await fillConditions(page, { startingBidCents: 0, minIncrementCents: 0 });
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.startingBidError)).toHaveText('Enter a value greater than zero.');
    await expect(page.getByTestId(TID.newLot.minIncrementError)).toHaveText('Enter a value greater than zero.');

    await fillConditions(page, { startingBidCents: 10_000 });
    await expect(page.getByTestId(TID.newLot.startingBidError)).toHaveCount(0);
    await expect(page.getByTestId(TID.newLot.minIncrementError)).toBeVisible(); // only the increment is still wrong
  });

  test('more than two decimal places and negative amounts are not valid money', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await page.getByTestId(TID.newLot.startingBid).fill('10.1234');
    await page.getByTestId(TID.newLot.minIncrement).fill('-5');
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page.getByTestId(TID.newLot.startingBidError)).toHaveText('Enter a valid amount, with up to two decimal places.');
    await expect(page.getByTestId(TID.newLot.minIncrementError)).toHaveText('Enter a valid amount, with up to two decimal places.');
    await expect(page).toHaveURL(ROUTES.newLot);
  });

  test('end before start (scheduled) is refused on the end field', async ({ auctioneer }) => {
    const { page } = auctioneer;
    const now = await serverMs();
    await fillConditions(page, { startingBidCents: 10_000, minIncrementCents: 1_000, mode: 'SCHEDULED', startsAt: now + 2 * HOUR, endsAt: now + HOUR });
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveText('The end must be after the start.');
    await expect(page.getByTestId(TID.newLot.startsAtError)).toHaveCount(0);

    // end equal to start is refused too, and fixing the end clears the error
    await fillConditions(page, { endsAt: now + 2 * HOUR });
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveText('The end must be after the start.');
    await fillConditions(page, { endsAt: now + 3 * HOUR });
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveCount(0);
    await goToReview(page);
  });

  test('end before start when starting now (the end is already in the past) is refused', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await fillConditions(page, { startingBidCents: 10_000, minIncrementCents: 1_000, mode: 'NOW', endsAt: (await serverMs()) - 30 * MINUTE });
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveText('The end must be after the start.');
    await expect(page).toHaveURL(ROUTES.newLot);
  });

  test('a start in the past is refused on the start field ("start now" is the way to open immediately)', async ({ auctioneer }) => {
    const { page } = auctioneer;
    const now = await serverMs();
    await fillConditions(page, { startingBidCents: 10_000, minIncrementCents: 1_000, mode: 'SCHEDULED', startsAt: now - HOUR, endsAt: now + HOUR });
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.startsAtError)).toHaveText('The start cannot be in the past. Choose a later time or start now.');

    await fillConditions(page, { startsAt: now + 30 * MINUTE });
    await expect(page.getByTestId(TID.newLot.startsAtError)).toHaveCount(0);
    await goToReview(page);
  });

  test('a duration under 5 minutes is refused; exactly 5 minutes is accepted', async ({ auctioneer }) => {
    const { page } = auctioneer;
    const start = Math.ceil(((await serverMs()) + HOUR) / MINUTE) * MINUTE;
    await fillConditions(page, { startingBidCents: 10_000, minIncrementCents: 1_000, mode: 'SCHEDULED', startsAt: start, endsAt: start + 4 * MINUTE });
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveText('The end must be at least 5 minutes after the start.');

    await fillConditions(page, { endsAt: start + 5 * MINUTE });
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveCount(0);
    await expect(page.getByTestId(TID.newLot.duration)).toHaveText('Duration: 5 min');
    await goToReview(page);
    await expect(page.getByTestId(TID.review.duration)).toContainText('5 min');
  });

  test('missing dates: a scheduled lot needs a start date and every lot needs an end date', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await fillConditions(page, { startingBidCents: 10_000, minIncrementCents: 1_000, mode: 'SCHEDULED' });
    await page.getByTestId(TID.newLot.startDate).fill('');
    await page.getByTestId(TID.newLot.endTime).fill('');
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.startsAtError)).toHaveText('Choose a valid start date and time.');
    await expect(page.getByTestId(TID.newLot.endsAtError)).toHaveText('Choose a valid end date and time.');
    await expect(page.getByTestId(TID.newLot.duration)).toContainText('at least 5 minutes');
  });

  test('a description over 1,000 characters is refused', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await fillConditions(page, { startingBidCents: 10_000, minIncrementCents: 1_000, description: 'x'.repeat(1_001) });
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId('auctions-new-lot-description-field-error')).toHaveText('Use at most 1000 characters.');
  });

  test('choosing another item restarts the conditions', async ({ auctioneer, db }) => {
    const { page } = auctioneer;
    await fillConditions(page, { startingBidCents: 12_300, minIncrementCents: 1_000 });
    await page.getByTestId(TID.newLot.back).click();
    await expect(page).toHaveURL(ROUTES.sellerItems);
    const other = await freeCard(db);
    await chooseCard(page, other);
    await expect(page.getByTestId(TID.newLot.startingBid)).toHaveValue('');
    await expect(page.getByTestId(TID.newLot.item)).toContainText(other.name);
  });
});

test.describe('UC07 create a lot: refusals by the API (BR-LOT-03)', () => {
  const cases: { name: string; durationMs?: number; override: Record<string, unknown>; field: string }[] = [
    { name: 'starting bid of zero', override: { startingBidCents: 0 }, field: 'startingBidCents' },
    { name: 'increment of zero', override: { minIncrementCents: 0 }, field: 'minIncrementCents' },
    { name: 'end equal to start', durationMs: 0, override: {}, field: 'endsAt' },
    { name: 'end before start', durationMs: -HOUR, override: {}, field: 'endsAt' },
    { name: 'duration of 4 minutes', durationMs: 4 * MINUTE, override: {}, field: 'endsAt' },
    { name: 'start in the past', override: { startMode: 'SCHEDULED', startsAt: new Date(Date.now() - HOUR).toISOString() }, field: 'startsAt' },
    { name: 'scheduled without a start', override: { startMode: 'SCHEDULED', startsAt: undefined }, field: 'startsAt' },
  ];
  for (const c of cases) {
    test(`${c.name} -> VALIDATION_FAILED on ${c.field} and no lot is created`, async ({ auctioneer }) => {
      const res = await postLot({ seller: auctioneer.user, clock: readClock, durationMs: c.durationMs ?? HOUR, override: c.override });
      expect(res.status).toBe(400);
      expect(errorCode(res)).toBe('VALIDATION_FAILED');
      expect(JSON.stringify(res.body)).toContain(c.field);
      const mine = await auctioneer.user.api.getJson<{ lots: { total: number } }>(API.lotsMine);
      expect(mine.lots.total).toBe(0);
    });
  }

  test('a bidder cannot create lots (403) and a visitor is not signed in (401)', async ({ bidderA, visitorApi }) => {
    const body = { source: 'scryfall', sourceItemId: 'x', startingBidCents: 100, minIncrementCents: 100, startMode: 'NOW', endsAt: new Date(Date.now() + HOUR).toISOString() };
    expect((await bidderA.user.api.post(API.lots, body)).status).toBe(403);
    expect((await visitorApi.post(API.lots, body)).status).toBe(401);
  });
});

test.describe('UC07 create a lot: the start passes while the form is open', () => {
  test('a scheduled start that passes between the review and the publish sends the user back to the conditions with the error; correcting it publishes', async ({ clock, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    const now = (await clock.now()).getTime();
    await reachReview(page, card, { startingBidCents: uniquePrice(), minIncrementCents: 1_000, mode: 'SCHEDULED', startsAt: now + 10 * MINUTE, endsAt: now + 70 * MINUTE });

    await advanceKeepingPass(clock, 15 * MINUTE, [auctioneer.context]);
    await page.getByTestId(TID.review.publish).click();

    await expect(page).toHaveURL(ROUTES.newLot);
    await expect(page.getByTestId(TID.newLot.startsAtError)).toBeVisible();
    await expect(page.getByTestId(TID.newLot.banner)).toHaveText('Some values were not accepted. Review the highlighted fields and try again.');
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL AND "closedAt" IS NULL', [card.id])).toBe(0);
    await expect(page.getByTestId(TID.newLot.item)).toContainText(card.name); // the item is still chosen

    const later = (await clock.now()).getTime();
    await fillConditions(page, { startsAt: later + 30 * MINUTE, endsAt: later + 90 * MINUTE });
    await goToReview(page);
    await publish(page);
    const lot = await newestLot(auctioneer.user);
    expect(lot.state).toBe('SCHEDULED');
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL AND "closedAt" IS NULL', [card.id])).toBe(1);
  });

  test('a start that passes while the user is back on the conditions is caught when they continue (the form follows the server clock)', async ({ clock, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const { page } = auctioneer;
    const now = (await clock.now()).getTime();
    await reachReview(page, await freeCard(db), { startingBidCents: uniquePrice(), minIncrementCents: 1_000, mode: 'SCHEDULED', startsAt: now + 10 * MINUTE, endsAt: now + 70 * MINUTE });
    await page.getByTestId(TID.review.back).click();
    await expect(page).toHaveURL(ROUTES.newLot);
    await advanceKeepingPass(clock, 15 * MINUTE, [auctioneer.context]);
    await page.reload(); // re-syncs the server clock on the page; the draft keeps the typed values
    await expect(page.getByTestId(TID.newLot.form)).toBeVisible();
    await page.getByTestId(TID.newLot.submit).click();
    await expect(page.getByTestId(TID.newLot.startsAtError)).toHaveText('The start cannot be in the past. Choose a later time or start now.');
    await expect(page).toHaveURL(ROUTES.newLot);
  });
});

test.describe('UC07 create a lot: the item is taken (BR-LOT-10)', () => {
  test('another auctioneer publishes the same item first: the publish is refused with the translated message and only "Choose another item" is offered', async ({ auctioneer, newActor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    await reachReview(page, card, { startingBidCents: uniquePrice(), minIncrementCents: 1_000 });

    const rival = await newActor({ role: 'auctioneer' });
    const first = await makeLot(rival.user, { sourceItemId: card.id });

    await page.getByTestId(TID.review.publish).click();
    await expect(reviewError(page)).toBeVisible();
    await expect(reviewError(page)).toHaveAttribute('data-code', 'LOT_ITEM_ALREADY_AUCTIONED');
    await expect(reviewError(page)).toHaveText('This item is already in another active lot.');
    await expect(page.getByTestId(TID.review.publish)).toHaveCount(0);
    await expect(page).toHaveURL(ROUTES.reviewLot);
    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(reviewError(page)).toContainText('Este item já está em outro lote ativo');
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL', [card.id])).toBe(1);
    expect((await db.lot(first.id))?.sellerId).toBe(rival.user.id);

    await page.getByTestId(TID.review.chooseAnother).click();
    await expect(page).toHaveURL(ROUTES.sellerItems);
    await page.reload(); // search results are reused for a minute on the page; reload to see the fresh "In auction" flag
    const taken = page.locator(`[data-testid="${TID.catalog.itemCard}"][data-source-id="${card.id}"]`);
    await page.getByTestId(TID.catalog.searchInput).fill(`!"${card.name}" set:vma`);
    await expect(taken.getByTestId(TID.catalog.itemInAuction)).toBeVisible();
  });

  test('a second tab of the same auctioneer publishes the item first: the first tab is refused too', async ({ auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page, context } = auctioneer;
    await reachReview(page, card, { startingBidCents: uniquePrice(), minIncrementCents: 1_000 });

    const tab2 = await context.newPage();
    await reachReview(tab2, card, { startingBidCents: uniquePrice(), minIncrementCents: 1_000 });
    await publish(tab2);

    await page.getByTestId(TID.review.publish).click();
    await expect(reviewError(page)).toHaveAttribute('data-code', 'LOT_ITEM_ALREADY_AUCTIONED');
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL AND "closedAt" IS NULL', [card.id])).toBe(1);
  });

  test('two simultaneous publishes of the same item: exactly one wins (UI)', async ({ auctioneer, newActor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const rival = await newActor({ role: 'auctioneer' });
    const conditions = { startingBidCents: uniquePrice(), minIncrementCents: 1_000 };
    await Promise.all([reachReview(auctioneer.page, card, conditions), reachReview(rival.page, card, conditions)]);

    await Promise.all([auctioneer.page.getByTestId(TID.review.publish).click(), rival.page.getByTestId(TID.review.publish).click()]);

    const pages = [auctioneer.page, rival.page];
    // each page ends either on the panel (winner) or on the review with the refusal (loser)
    await expect.poll(async () => (await Promise.all(pages.map((p) => reviewError(p).count()))).reduce((a, b) => a + b, 0)).toBe(1);
    const winners = pages.filter((p) => new URL(p.url()).pathname === ROUTES.seller);
    expect(winners).toHaveLength(1);
    const loser = pages.find((p) => p !== winners[0])!;
    await expect(reviewError(loser)).toHaveAttribute('data-code', 'LOT_ITEM_ALREADY_AUCTIONED');
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL', [card.id])).toBe(1);
  });

  test('API: simultaneous creations of the same item by several auctioneers produce one lot and LOT_ITEM_ALREADY_AUCTIONED for the rest', async ({ auctioneer, newActor, db }) => {
    const card = await freeCard(db);
    const others = await Promise.all([newActor({ role: 'auctioneer', signedIn: false }), newActor({ role: 'auctioneer', signedIn: false }), newActor({ role: 'auctioneer', signedIn: false })]);
    const sellers = [auctioneer.user, ...others.map((o) => o.user)];
    const results = await Promise.all(sellers.flatMap((seller) => [0, 1].map(() => postLot({ seller, clock: readClock, sourceItemId: card.id, durationMs: HOUR }))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok)) {
      expect(r.status).toBe(409);
      expect(errorCode(r)).toBe('LOT_ITEM_ALREADY_AUCTIONED');
    }
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL', [card.id])).toBe(1);
  });

  test('the item is free again once the lot is cancelled: the search stops saying "In auction" and a new lot can be created', async ({ auctioneer, newActor, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const first = await makeLot(auctioneer.user, { sourceItemId: card.id });
    const other = await newActor({ role: 'auctioneer' });
    const blocked = await postLot({ seller: other.user, clock: readClock, sourceItemId: card.id });
    expect(errorCode(blocked)).toBe('LOT_ITEM_ALREADY_AUCTIONED');

    const { page } = other;
    await page.goto(ROUTES.sellerItems);
    await page.getByTestId(TID.catalog.searchInput).fill(`!"${card.name}" set:vma`);
    const result = page.locator(`[data-testid="${TID.catalog.itemCard}"][data-source-id="${card.id}"]`);
    await expect(result.getByTestId(TID.catalog.itemInAuction)).toBeVisible();

    await auctioneer.user.api.postJson(API.lotCancel(first.id));
    await page.reload();
    await page.getByTestId(TID.catalog.searchInput).fill(`!"${card.name}" set:vma`);
    await expect(result).toBeVisible();
    await expect(result.getByTestId(TID.catalog.itemInAuction)).toHaveCount(0);
    await expect(result.getByTestId(TID.catalog.itemChoose)).toBeEnabled();

    await reachReview(page, card, { startingBidCents: uniquePrice(), minIncrementCents: 1_000 });
    await publish(page);
    const lot = await newestLot(other.user);
    expect(lot.title).toBe(card.name);
    expect(lot.id).not.toBe(first.id);
  });
});

test.describe('UC07 create a lot: the item disappears at the source (BR-EXT-03)', () => {
  test('the item vanishes between the search and the publish: ITEM_UNAVAILABLE, no lot is created and the user is sent to pick another item', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    const { page } = auctioneer;
    await reachReview(page, card, { startingBidCents: uniquePrice(), minIncrementCents: 1_000 });

    await catalog.vanish(card.id);
    await page.getByTestId(TID.review.publish).click();
    await expect(reviewError(page)).toHaveAttribute('data-code', 'ITEM_UNAVAILABLE');
    await expect(reviewError(page)).toHaveText('This item is no longer available at the source.');
    await expect(page.getByTestId(TID.review.publish)).toHaveCount(0);
    expect(await db.count('lots', '"sourceItemId" = $1 AND "cancelledAt" IS NULL AND "closedAt" IS NULL', [card.id])).toBe(0);

    await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
    await expect(reviewError(page)).toContainText('Este item não está mais disponível na fonte');
    await page.getByTestId(TID.review.chooseAnother).click();
    await expect(page).toHaveURL(ROUTES.sellerItems);
  });

  test('API: a vanished item is refused even when its copy is cached; an unknown source or id is refused too', async ({ catalog, auctioneer, db }) => {
    await requireScryfall(auctioneer.user.api);
    const card = await freeCard(db);
    await auctioneer.user.api.get(API.catalogItem('scryfall', card.id)); // cached copy exists
    await catalog.vanish(card.id);
    const gone = await postLot({ seller: auctioneer.user, clock: readClock, sourceItemId: card.id });
    expect(gone.status).toBe(404);
    expect(errorCode(gone)).toBe('ITEM_UNAVAILABLE');

    await catalog.reset();
    const wrongSource = await postLot({ seller: auctioneer.user, clock: readClock, source: 'ebay', sourceItemId: 'abc' });
    expect(errorCode(wrongSource)).toBe('ITEM_UNAVAILABLE');
    const unknown = await postLot({ seller: auctioneer.user, clock: readClock, sourceItemId: '00000000-0000-4000-8000-000000000000' });
    expect(errorCode(unknown)).toBe('ITEM_UNAVAILABLE');
    expect(await db.count('lots', '"sellerId" = $1', [auctioneer.user.id])).toBe(0);
  });
});
