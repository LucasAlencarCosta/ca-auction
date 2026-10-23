import type { Page } from '@playwright/test';
import { RULES } from '@leiloes/shared';
import { test } from '../../support/fixtures';
import { getLot, placeBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { cancelUntouchedLots, expect, makeLot, SHORT_LOT_MS } from '../room/ui';

test.afterEach(cancelUntouchedLots);

const row = (page: Page, lotId: string) => page.locator(`[data-testid="${TID.myBids.row}"][data-lot-id="${lotId}"]`);
const tab = (page: Page, id: 'participating' | 'history') => page.getByTestId(`${TID.myBids.tabPrefix}${id}`);
const openMyBids = async (page: Page, which: 'participating' | 'history' = 'participating') => {
  await page.goto(which === 'history' ? `${ROUTES.myBids}?tab=history` : ROUTES.myBids);
  await expect(page.getByTestId(TID.page.myBids)).toBeVisible();
  await expect(page.getByTestId(TID.myBids.panel)).toHaveAttribute('data-tab', which);
};

test.describe('UC16 my bids: participating', () => {
  test('lists the lots I bid on as winning / outbid with rank, and flips a row live when I am outbid (BR-BID-11)', async ({ auctioneer, bidderA, bidderB }) => {
    const [lot1, lot2] = [await makeLot(auctioneer.user), await makeLot(auctioneer.user)];
    await placeBid(bidderA.user, lot1.id, 10_000);
    await placeBid(bidderA.user, lot2.id, 10_000);
    await placeBid(bidderB.user, lot2.id, 11_000);
    const { page } = bidderA;
    await openMyBids(page);

    await expect(page.getByTestId(TID.myBids.row)).toHaveCount(2);
    await expect(row(page, lot1.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'LEADING');
    await expect(row(page, lot1.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-rank', '1');
    await expect(row(page, lot1.id).getByTestId(TID.myBids.status)).toHaveText(/winning.*#1/i);
    await expect(row(page, lot2.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'OUTBID');
    await expect(row(page, lot2.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-rank', '2');
    await expect(row(page, lot2.id).getByTestId(TID.myBids.status)).toHaveText(/outbid.*#2/i);
    await expect(row(page, lot1.id)).toContainText(lot1.title);
    await expect(tab(page, 'participating')).toContainText('2');

    // B outbids on lot1 while A is looking at the list: the row flips without reload
    await page.evaluate(() => { (window as unknown as { __kept?: boolean }).__kept = true; });
    await placeBid(bidderB.user, lot1.id, 11_000);
    await expect(row(page, lot1.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'OUTBID');
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);

    // the row links to the room
    await row(page, lot2.id).getByTestId(TID.myBids.title).click();
    await expect(page).toHaveURL(new RegExp(`/lots/${lot2.id}$`));
    await expect(page.getByTestId(TID.room.title)).toHaveText(lot2.title);
  });

  test('someone who never bid sees both lists empty, with a way to browse the auctions', async ({ newActor }) => {
    const rookie = await newActor({ role: 'bidder', balanceCents: 50_000 });
    await openMyBids(rookie.page);
    await expect(rookie.page.getByTestId(TID.myBids.empty)).toHaveAttribute('data-tab', 'participating');
    await expect(rookie.page.getByTestId(TID.myBids.row)).toHaveCount(0);
    await expect(rookie.page.getByTestId('auctions-my-bids-browse')).toBeVisible();

    await tab(rookie.page, 'history').click();
    await expect(rookie.page.getByTestId(TID.myBids.panel)).toHaveAttribute('data-tab', 'history');
    await expect(rookie.page.getByTestId(TID.myBids.empty)).toHaveAttribute('data-tab', 'history');
  });

  test('more lots than a page: 12 per page, the second page holds the rest and every lot shows up once', async ({ auctioneer, bidderA }) => {
    const total = RULES.PAGE_SIZE + 1;
    const lots = await Promise.all(Array.from({ length: total }, () => makeLot(auctioneer.user, { durationMs: SHORT_LOT_MS })));
    for (const lot of lots) await placeBid(bidderA.user, lot.id, 10_000);
    const { page } = bidderA;
    await openMyBids(page);

    await expect(page.getByTestId(TID.myBids.row)).toHaveCount(RULES.PAGE_SIZE);
    await expect(tab(page, 'participating')).toContainText(String(total));
    const first = await page.getByTestId(TID.myBids.row).evaluateAll((els) => els.map((e) => e.getAttribute('data-lot-id')));

    await page.getByTestId(`${TID.myBids.pagination}-next`).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByTestId(TID.myBids.row)).toHaveCount(1);
    const second = await page.getByTestId(TID.myBids.row).evaluateAll((els) => els.map((e) => e.getAttribute('data-lot-id')));
    expect([...first, ...second].sort()).toEqual(lots.map((l) => l.id).sort());

    await page.getByTestId(`${TID.myBids.pagination}-prev`).click();
    await expect(page.getByTestId(TID.myBids.row)).toHaveCount(RULES.PAGE_SIZE);
  });
});

test.describe('UC16 my bids: history', () => {
  test('after closing: the winner gets a receipt link, the loser an audit link, and the lists move from "participating" to "history" (BR-SETTLE-06)', async ({ clock, auctioneer, bidderA, bidderB, db }) => {
    const [won, lost, others] = [await makeLot(auctioneer.user, { clock }), await makeLot(auctioneer.user, { clock }), await makeLot(auctioneer.user, { clock })];
    await placeBid(bidderA.user, won.id, 10_000);
    await placeBid(bidderA.user, lost.id, 10_000);
    await placeBid(bidderB.user, lost.id, 11_000);
    await placeBid(bidderB.user, others.id, 10_000);

    const lastEnd = Math.max(...[won, lost, others].map((l) => new Date(l.endsAt).getTime()));
    await clock.setNow(new Date(lastEnd + 1_000));
    await clock.runCloser();

    const { page } = bidderA;
    await openMyBids(page, 'history');
    await expect(page.getByTestId(TID.myBids.row)).toHaveCount(2); // lot "others" was never mine
    await expect(row(page, won.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'WON');
    await expect(row(page, lost.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'LOST');
    await expect(row(page, others.id)).toHaveCount(0);
    await expect(row(page, won.id)).toContainText(/sold for/i);
    await expect(row(page, lost.id)).toContainText(/your highest bid/i);

    // won: receipt link to the real receipt; lost: no receipt, an audit link instead
    const receiptCode = ((await db.receipt(won.id)) as { code: string }).code;
    const receiptLink = row(page, won.id).getByTestId(TID.myBids.receipt);
    await expect(receiptLink).toHaveAttribute('href', ROUTES.receipt(receiptCode));
    await expect(row(page, lost.id).getByTestId(TID.myBids.receipt)).toHaveCount(0);
    await expect(row(page, lost.id).getByTestId(TID.myBids.auditLink)).toHaveAttribute('href', ROUTES.audit(lost.id));

    await receiptLink.click();
    await expect(page).toHaveURL(new RegExp(`/receipts/${receiptCode}$`));
    await expect(page.getByTestId(TID.receipt.card)).toBeVisible();
    await expect(page.getByTestId(TID.receipt.code)).toContainText(receiptCode);

    // nothing left in "participating"
    await openMyBids(page, 'participating');
    await expect(page.getByTestId(TID.myBids.empty)).toHaveAttribute('data-tab', 'participating');
    await expect(tab(page, 'history')).toContainText('2');

    // the other bidder sees the mirror image: lost lot "won", plus the lot only they bid on
    await openMyBids(bidderB.page, 'history');
    await expect(row(bidderB.page, lost.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'WON');
    await expect(row(bidderB.page, others.id).getByTestId(TID.myBids.status)).toHaveAttribute('data-status', 'WON');
    await expect(row(bidderB.page, won.id)).toHaveCount(0);
    expect((await getLot(bidderB.user, lost.id)).state).toBe('ENDED');
  });
});
