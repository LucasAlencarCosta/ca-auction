import type { Browser, BrowserContext, Page } from '@playwright/test';
import { API, type LotRoom } from '@leiloes/shared';
import { WEB_URL } from '../../support/env';
import { expect, test } from '../../support/fixtures';
import { ApiClient } from '../../support/api';
import { ROUTES, TID } from '../../support/selectors';
import { auditRows, auditSeal, gotoAudit } from '../audit/ui';
import {
  amountText, bidInput, bidSubmit, bidThroughUi, connection, expectNoPersonalData, gotoRoom, gotoRoomLive, priceCurrent, renewReadPass, resultPanel,
  viewerStatus, walletAvailable, walletCommitted, walletTotal, gotoWallet,
} from '../settlement/ui';

/**
 * UC22 First access of the evaluator: the README "How to evaluate" tour, step by step, with the SEEDED demo users
 * (bidder1@demo.test, bidder2@demo.test, auctioneer@demo.test, password Demo@12345).
 *
 * WHY THIS FILE IS SPECIAL (and how it stays safe next to the parallel groups)
 *  - Every other test creates its own users and lots. This one needs the README seed, i.e. `POST /api/test/reset`, which WIPES the database.
 *  - It therefore asks for the `clock` fixture: that takes the EXCLUSIVE gate (support/gate.ts), so no other test is running while the
 *    database is wiped, reseeded and moved around in time, and none starts until the fixture releases the gate.
 *  - The whole tour is ONE test (steps via `test.step`) so the gate is never released between steps; it stays short (the gate waits at most
 *    120 s for the exclusive holder) and it reseeds again in `finally`, so the next test finds a clean base seed, never a tampered one.
 *  - Set E2E_SKIP_EVALUATOR=1 to skip it (e.g. when another suite runs against the same API at the same time).
 */
test.skip(process.env.E2E_SKIP_EVALUATOR === '1', 'E2E_SKIP_EVALUATOR=1');
test.describe.configure({ mode: 'serial' });

const PASSWORD = 'Demo@12345';
const reais = (n: number) => Math.round(n * 100);

async function signInThroughForm(page: Page, email: string) {
  await expect(page.getByTestId(TID.auth.loginForm)).toBeVisible();
  await page.getByTestId(TID.auth.loginEmail).fill(email);
  await page.getByTestId(TID.auth.loginPassword).fill(PASSWORD);
  await page.getByTestId(TID.auth.loginSubmit).click();
  await expect(page.getByTestId(TID.layout.userMenu)).toBeVisible();
}

async function windowOf(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: WEB_URL, locale: 'en-US', viewport: { width: 1280, height: 800 } });
  return { context, page: await context.newPage() };
}

const t0 = Date.now();
/** Named step; prints its start so a slow run shows where the time goes (the whole tour holds the exclusive gate, keep it short). */
const step = <T>(name: string, body: () => Promise<T>) => test.step(name, async () => { if (process.env.E2E_VERBOSE) console.log(`[uc22 +${Math.round((Date.now() - t0) / 1000)}s] ${name}`); return body(); });

test('the README evaluation tour works end to end with the seeded demo users (UC22)', async ({ browser, clock, db }) => {
  test.setTimeout(150_000);
  await clock.resetAll(); // base seed, times relative to NOW (clock fixture already restored real time)
  try {
    const idOf = async (title: string) => (await db.one<{ id: string }>('SELECT id FROM lots WHERE title = $1', [title]))!.id;
    const [blackLotus, lightning, solRing] = [await idOf('Black Lotus'), await idOf('Lightning Bolt'), await idOf('Sol Ring')];

    const visitor = await windowOf(browser);
    const first = await windowOf(browser); // "the first window": bidder1
    const second = await windowOf(browser); // "the private window": bidder2

    await step('1. Showcase as a visitor: 13 live lots in two pages, 2 scheduled, 2 ended, the cancelled one hidden', async () => {
      const { page } = visitor;
      await page.goto(`${ROUTES.showcase}?area=live`);
      await expect(page.getByTestId(TID.showcase.total)).toHaveAttribute('data-total', '13');
      await expect(page.getByTestId(TID.lotCard.card)).toHaveCount(12); // page size 12
      await page.goto(`${ROUTES.showcase}?area=scheduled`);
      await expect(page.getByTestId(TID.showcase.total)).toHaveAttribute('data-total', '2');
      await page.goto(`${ROUTES.showcase}?area=ended`);
      await expect(page.getByTestId(TID.showcase.total)).toHaveAttribute('data-total', '2');
      await expect(page.getByTestId(TID.lotCard.card).filter({ hasText: 'Demonic Tutor' })).toHaveCount(0);
    });

    await step('1b. Black Lotus as a visitor: read-only room (polling); trying to bid goes to sign-in and comes back with the amount', async () => {
      const { page } = first;
      await gotoRoom(page, blackLotus);
      await expect(connection(page)).toHaveAttribute('data-state', 'polling');
      await expect(page.getByTestId(TID.room.priceMin).locator('[data-cents]')).toHaveAttribute('data-cents', String(reais(8_250)));
      await bidInput(page).fill(amountText(reais(8_250)));
      await bidSubmit(page).click();
      await expect(page).toHaveURL(/\/sign-in\?next=/);
      // 2. sign in as the seeded bidder1
      await signInThroughForm(page, 'bidder1@demo.test');
      await expect(page).toHaveURL(new RegExp(`/lots/${blackLotus}\\?amount=`));
      await expect(bidInput(page)).toHaveValue(amountText(reais(8_250)));
    });

    await step('3. Wallet of bidder1: R$ 20,000.00 total, R$ 150.00 committed (leads Lightning Bolt); deposit R$ 500.00 shows up at once', async () => {
      const { page } = first;
      await gotoWallet(page);
      await expect(walletTotal(page)).toHaveAttribute('data-cents', String(reais(20_000)));
      await expect(walletCommitted(page)).toHaveAttribute('data-cents', String(reais(150)));
      await page.getByTestId(`${TID.payments.quickPrefix}50000`).click();
      await page.getByTestId(TID.payments.depositSubmit).click();
      await expect(walletTotal(page)).toHaveAttribute('data-cents', String(reais(20_500)));
      await expect(walletAvailable(page)).toHaveAttribute('data-cents', String(reais(20_500 - 150)));
      await expect(page.getByTestId(TID.payments.ledgerType).first()).toHaveAttribute('data-type', 'DEPOSIT');
    });

    await step('4. Bid the next minimum (R$ 8,250.00) on Black Lotus: leading, committed, and shown as "You"', async () => {
      const { page } = first;
      await gotoRoomLive(page, blackLotus);
      await expect(priceCurrent(page)).toHaveAttribute('data-cents', String(reais(8_000)));
      await bidThroughUi(page, reais(8_250));
      await expect(page.getByTestId(TID.room.historyRow).first()).toContainText('You');
      // the leader cannot cover their own bid: the form is blocked with ONE clear reason (BR-BID-04)
      await expect(bidInput(page)).toBeDisabled();
      await expect(page.getByTestId(TID.room.bidBlocked)).toBeVisible();
      await gotoWallet(page);
      await expect(walletCommitted(page)).toHaveAttribute('data-cents', String(reais(150 + 8_250)));
    });

    await step('5. A second window as bidder2 outbids; the first window is told and the committed amount is released, without a reload', async () => {
      await gotoRoomLive(first.page, blackLotus);
      await first.page.evaluate(() => { (window as unknown as { __noReload?: boolean }).__noReload = true; });
      await second.page.goto(ROUTES.login);
      await signInThroughForm(second.page, 'bidder2@demo.test');
      await gotoRoomLive(second.page, blackLotus);
      await bidThroughUi(second.page, reais(8_500));

      await expect(viewerStatus(first.page)).toHaveAttribute('data-status', 'OUTBID');
      await expect(priceCurrent(first.page)).toHaveAttribute('data-cents', String(reais(8_500)));
      await expect(first.page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', String(reais(20_500 - 150)));
      expect(await first.page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload === true)).toBe(true);
    });

    let lightningLot!: LotRoom;
    await step('6. Anti-sniping on Lightning Bolt (clock moved, as the README suggests): a bid in the last 2 minutes extends the end by 2 minutes', async () => {
      const bolt = await new ApiClient().getJson<LotRoom>(API.lot(lightning));
      expect(bolt).toMatchObject({ state: 'LIVE', bidCount: 4, currentBidCents: reais(150) });
      await clock.setNow(new Date(new Date(bolt.endsAt).getTime() - 90_000));
      await renewReadPass(first, second);
      await gotoRoomLive(second.page, lightning);
      await bidThroughUi(second.page, reais(160));
      await expect(second.page.getByTestId(TID.room.extensionBadge)).toBeVisible();
      lightningLot = await new ApiClient().getJson<LotRoom>(API.lot(lightning));
      expect(new Date(lightningLot.endsAt).getTime()).toBe(new Date(bolt.endsAt).getTime() + 2 * 60_000);
    });

    await step('7. Closing: Lightning Bolt closes by itself at the new end; bidder2 sees "You won" and the receipt; the seeded Sol Ring receipt opens in a private window without names', async () => {
      await clock.setNow(new Date(new Date(lightningLot.endsAt).getTime() - 2_000)); // just before the end: renew passes first
      await renewReadPass(first, second);
      await clock.setNow(new Date(new Date(lightningLot.endsAt).getTime() + 1_000));
      await clock.runCloser();
      await expect(resultPanel(second.page)).toHaveAttribute('data-won', 'true');
      await expect(second.page.getByTestId(TID.room.resultAmount)).toHaveAttribute('data-cents', String(reais(160)));
      await second.page.getByTestId(TID.room.resultReceiptLink).click();
      await expect(second.page.getByTestId(TID.receipt.amount)).toHaveAttribute('data-cents', String(reais(160)));

      // bidder1's history holds the seeded Sol Ring receipt (R$ 1,750.00); open it anonymously
      await first.page.goto(ROUTES.myBids);
      await first.page.getByTestId(`${TID.myBids.tabPrefix}history`).click();
      const solRingRow = first.page.locator(`[data-testid="${TID.myBids.row}"][data-lot-id="${solRing}"]`);
      await expect(solRingRow).toBeVisible();
      const href = await solRingRow.getByTestId(TID.myBids.receipt).getAttribute('href');
      expect(href).toMatch(/^\/receipts\/[A-Za-z0-9]+$/);
      await visitor.page.goto(href!);
      await expect(visitor.page.getByTestId(TID.receipt.amount)).toHaveAttribute('data-cents', String(reais(1_750)));
      await expect(visitor.page.getByTestId(TID.receipt.winner)).toHaveText(/^Bidder [0-9A-F]{4}$/);
      await expect(visitor.page.getByTestId(TID.receipt.bidCount)).toHaveText('6');
      await expect(visitor.page.getByTestId(TID.receipt.seller)).toHaveText('Vintage Gallery');
      await expectNoPersonalData(visitor.page, ['Marina Costa', 'Rafael Lima', 'bidder1@demo.test', 'bidder2@demo.test', 'auctioneer@demo.test']);
    });

    await step('8. Audit of Sol Ring without login: INTACT, 6 bids, 3 extensions and the closing', async () => {
      const { page } = visitor;
      await gotoAudit(page, solRing);
      await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');
      await expect(auditRows(page)).toHaveCount(10);
      await expect(page.locator(`[data-testid="${TID.audit.eventLabel}"][data-type="BID"]`)).toHaveCount(6);
      await expect(page.locator(`[data-testid="${TID.audit.eventLabel}"][data-type="EXTENSION"]`)).toHaveCount(3);
      await expect(page.locator(`[data-testid="${TID.audit.eventLabel}"][data-type="CLOSED"]`)).toHaveCount(1);
      await gotoAudit(page, blackLotus);
      await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT'); // 8 seeded bids + the two made in this tour
      await expect(auditRows(page)).toHaveCount(10);
    });

    await step('9. Tamper and detect (README walkthrough): amount of bid 3 of Black Lotus, a chain entry of Lightning Bolt, the LAST entry of Sol Ring', async () => {
      const { page } = visitor;
      // 1) alter a bid amount in `bids`: TAMPERED from seq 3
      const bid3 = (await db.bids(blackLotus)).find((b) => b.seq === 3)!;
      await db.changeBidAmount(blackLotus, 3, bid3.amountCents + 100, 'bids');
      await gotoAudit(page, blackLotus);
      await expect(auditSeal(page)).toHaveAttribute('data-status', 'TAMPERED');
      await expect(auditSeal(page)).toHaveAttribute('data-first-broken-seq', '3');
      await expect(page.getByTestId(TID.audit.firstBroken)).toBeVisible();

      // 2) rewrite the audit entry itself: TAMPERED from seq 2
      await db.query(`UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '1') WHERE "lotId" = $1 AND seq = 2`, [lightning]);
      await gotoAudit(page, lightning);
      await expect(auditSeal(page)).toHaveAttribute('data-status', 'TAMPERED');
      await expect(auditSeal(page)).toHaveAttribute('data-first-broken-seq', '2');

      // 3) remove the LAST entry (the closing) of Sol Ring: TAMPERED, the first missing seq is reported
      const last = (await db.auditEntries(solRing)).at(-1)!;
      expect(last.type).toBe('CLOSED');
      await db.query('DELETE FROM audit_entries WHERE id = $1', [(await db.one<{ id: string }>('SELECT id FROM audit_entries WHERE "lotId" = $1 AND seq = $2', [solRing, last.seq]))!.id]);
      await gotoAudit(page, solRing);
      await expect(auditSeal(page)).toHaveAttribute('data-status', 'TAMPERED');
      await expect(auditSeal(page)).toHaveAttribute('data-first-broken-seq', String(last.seq));
      await expect(auditRows(page)).toHaveCount(last.seq - 1);
    });

    await step('10. Seller view: the auctioneer panel shows the total received (Sol Ring R$ 1,750.00 + Lightning Bolt R$ 160.00)', async () => {
      const { page } = visitor;
      await page.goto(ROUTES.login);
      await signInThroughForm(page, 'auctioneer@demo.test');
      await page.goto(ROUTES.seller);
      await expect(page.getByTestId(TID.seller.statReceived).locator('[data-cents]')).toHaveAttribute('data-cents', String(reais(1_750 + 160)));
    });

    for (const w of [visitor, first, second]) await w.context.close();
  } finally {
    await clock.reset();
    await clock.resetAll(); // leave the clean base seed behind, never a tampered one
  }
});
