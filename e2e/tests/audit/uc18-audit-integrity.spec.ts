import type { LotRoom } from '@leiloes/shared';
import { API } from '@leiloes/shared';
import { WEB_URL } from '../../support/env';
import type { TamperTarget, TestDb } from '../../support/db';
import { expect, test } from '../../support/fixtures';
import { placeBid } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { centsOf, closedLotWithExtension, makeLot } from '../settlement/ui';
import { auditJson, auditRows, auditSeal, expectTamperedFrom, gotoAudit, liveLotWithBids } from './ui';

/**
 * UC18 Audit integrity (BR-AUD-01..08, BR-QA-10, US-AUD-01..13). Tampering is done straight in PostgreSQL (support/db.ts).
 * The break point is the audit SEQ (not the bid seq): in a lot without extensions both are the same, which is why the
 * tampering table runs on live lots with 4 bids (parallel-safe, no clock); the closed lot with extensions + closing owns the clock.
 */

type Tamper = (db: TestDb, lot: LotRoom, ctx: { otherBidderId: string; sellerId: string }, target: TamperTarget) => Promise<unknown>;
interface Case { name: string; target: TamperTarget; broken: number; run: Tamper }

const CASES: Case[] = [];
const add = (name: string, targets: Array<[TamperTarget, number]>, run: Tamper) => targets.forEach(([target, broken]) => CASES.push({ name, target, broken, run }));

// value (BR-AUD-03): bid 2 -> entry 2
add('changes the amount of bid 2', [['bids', 2], ['audit', 2], ['both', 2]], (db, lot, _c, t) => db.changeBidAmount(lot.id, 2, centsOf(9_999), t));
// author: bid 3 -> entry 3
add('swaps the bidder of bid 3', [['bids', 3], ['audit', 3], ['both', 3]], (db, lot, c, t) => db.swapBidder(lot.id, 3, c.otherBidderId, t));
// time: bid 2 an hour earlier
add('changes the time of bid 2', [['bids', 2], ['audit', 2], ['both', 2]], (db, lot, _c, t) => db.changeBidTime(lot.id, 2, new Date(Date.now() - 3_600_000), t));
// removal in the middle: 4 bids -> bid 2 is removed
add('deletes a middle bid', [['both', 2], ['bids', 2], ['audit', 2]], (db, lot, _c, t) => db.deleteMiddleBid(lot.id, t));
// removal of the LAST bid (BR-AUD-04): the anchors (chainHead, bidCount) still describe bid 4
add('deletes the LAST bid', [['both', 4], ['bids', 4], ['audit', 4]], (db, lot, _c, t) => db.deleteLastBid(lot.id, t));
// forged bid appended
add('inserts a forged bid', [['both', 5], ['audit', 5], ['bids', 5]], (db, lot, c, t) => db.insertBid(lot.id, { bidderId: c.sellerId, amountCents: centsOf(50_000) }, t));
// reordering
add('swaps the order of bids 1 and 2', [['both', 1], ['audit', 1], ['bids', 1]], (db, lot, _c, t) => db.swapOrder(lot.id, 1, 2, t));

test.describe('UC18 audit: intact history and visibility', () => {
  test('a visitor with no login sees an INTACT seal and every bid by pseudonym, for a live lot (BR-AUD-01/02)', async ({ page, auctioneer, bidderA, bidderB, visitorApi }) => {
    const lot = await liveLotWithBids(auctioneer.user, bidderA.user, bidderB.user);
    await gotoAudit(page, lot.id); // `page` is anonymous
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();

    await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');
    await expect(auditSeal(page)).not.toHaveAttribute('data-first-broken-seq', /.+/);
    await expect(page.getByTestId(TID.audit.sealText)).toContainText('4');
    await expect(auditRows(page)).toHaveCount(4);
    await expect(page.getByTestId(TID.audit.entryChip)).toHaveCount(4);
    for (const chip of await page.getByTestId(TID.audit.entryChip).all()) await expect(chip).toHaveAttribute('data-verified', 'true');
    await expect(page.getByTestId(TID.audit.firstBroken)).toHaveCount(0);
    await expect(page.getByTestId(TID.audit.entryAmount).first()).toHaveAttribute('data-cents', String(centsOf(100)));
    await expect(page.getByTestId(TID.audit.entryAmount).nth(3)).toHaveAttribute('data-cents', String(centsOf(130)));
    await expect(page.getByTestId(TID.audit.liveNote)).toBeVisible(); // live lot: refreshes by itself
    await expect(page.getByTestId(TID.audit.result)).toHaveAttribute('data-state', 'LIVE');
    await expect(page.getByTestId(TID.audit.verifiedAt)).toBeVisible();

    // the same through the API, without a session
    const view = await auditJson(visitorApi, lot.id);
    expect(view).toMatchObject({ status: 'INTACT', firstBrokenSeq: null });
    expect(view.entries.map((e) => [e.seq, e.type, e.amountCents, e.ok])).toEqual([
      [1, 'BID', 10_000, true], [2, 'BID', 11_000, true], [3, 'BID', 12_000, true], [4, 'BID', 13_000, true],
    ]);
    // A and B alternate: seq 1 and 3 share a pseudonym, seq 2 and 4 another one
    expect(view.entries[0].pseudonym).toBe(view.entries[2].pseudonym);
    expect(view.entries[1].pseudonym).toBe(view.entries[3].pseudonym);
    expect(view.entries[0].pseudonym).not.toBe(view.entries[1].pseudonym);
  });

  test('a lot with bids, two extensions and the closing is INTACT in order BID/EXTENSION/CLOSED and in both languages (BR-AUD-07)', async ({ browser, clock, page, auctioneer, bidderA, bidderB, visitorApi }) => {
    const { lot } = await closedLotWithExtension(clock, auctioneer.user, bidderA.user, bidderB.user);
    await gotoAudit(page, lot.id);

    await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');
    const types = page.getByTestId(TID.audit.eventLabel);
    await expect(types).toHaveCount(7);
    await expect.poll(async () => (await types.all()).length && Promise.all((await types.all()).map((l) => l.getAttribute('data-type')))).toEqual(['BID', 'BID', 'BID', 'EXTENSION', 'BID', 'EXTENSION', 'CLOSED']);
    await expect(types.nth(3)).toContainText('+2 min');
    await expect(types.nth(6)).toContainText(/sold to Bidder [0-9A-F]{4}/);
    await expect(page.getByTestId(TID.audit.result)).toHaveAttribute('data-outcome', 'SOLD');
    await expect(page.getByTestId(TID.audit.liveNote)).toHaveCount(0); // ended: no refresh note
    await expect(page.getByTestId(TID.audit.sealText)).toContainText('7');
    expect((await auditJson(visitorApi, lot.id)).status).toBe('INTACT');

    // the Portuguese page says the same thing
    const ctx = await browser.newContext({ baseURL: WEB_URL, locale: 'pt-BR' });
    const pt = await ctx.newPage();
    await gotoAudit(pt, lot.id);
    await expect(auditSeal(pt)).toHaveAttribute('data-status', 'INTACT');
    await expect(auditSeal(pt)).toContainText('Histórico íntegro');
    await expect(pt.getByTestId(TID.audit.eventLabel).nth(3)).toContainText('Prorrogação de +2 min');
    await expect(pt.getByTestId(TID.audit.eventLabel).nth(6)).toContainText(/arrematado por Licitante [0-9A-F]{4}/);
    await ctx.close();
  });

  test('a cancelled lot keeps an INTACT history with the CANCELLED event (BR-AUD-07)', async ({ page, auctioneer, db }) => {
    const lot = await makeLot(auctioneer.user);
    expect((await auctioneer.user.api.post(API.lotCancel(lot.id))).ok).toBe(true);
    await gotoAudit(page, lot.id);
    await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');
    await expect(page.getByTestId(TID.audit.eventLabel)).toHaveCount(1);
    await expect(page.getByTestId(TID.audit.eventLabel)).toHaveAttribute('data-type', 'CANCELLED');
    await expect(page.getByTestId(TID.audit.result)).toHaveAttribute('data-state', 'CANCELLED');
    expect((await db.auditEntries(lot.id)).map((e) => e.type)).toEqual(['CANCELLED']);
  });

  test('an unknown lot shows "not found", not a seal (LOT_NOT_FOUND)', async ({ page }) => {
    await page.goto(ROUTES.audit('does-not-exist'));
    await expect(page.getByTestId(TID.audit.notFound)).toBeVisible();
    await expect(auditSeal(page)).toHaveCount(0);
  });
});

test.describe('UC18 audit: tampering is detected and located (BR-AUD-03/04/05, BR-QA-10)', () => {
  for (const c of CASES) {
    test(`${c.name} in ${c.target === 'both' ? 'bids AND the chain' : c.target === 'bids' ? 'the bids table only' : 'the audit chain only'} -> TAMPERED from #${c.broken}`, async ({ page, auctioneer, bidderA, bidderB, db, visitorApi }) => {
      const lot = await liveLotWithBids(auctioneer.user, bidderA.user, bidderB.user);
      await gotoAudit(page, lot.id);
      await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');

      await c.run(db, lot, { otherBidderId: bidderB.user.id, sellerId: auctioneer.user.id }, c.target);

      // the verdict is recomputed on every load: reload shows it, no cache
      await page.reload();
      await expectTamperedFrom(page, c.broken);
      const view = await auditJson(visitorApi, lot.id);
      expect(view.status).toBe('TAMPERED');
      expect(view.firstBrokenSeq).toBe(c.broken);
      for (const e of view.entries) expect(e.ok, `entry #${e.seq}`).toBe(e.seq < c.broken);
      // BR-PRIV-01: even tampered, the public view exposes no id/e-mail/name
      const text = JSON.stringify(view);
      for (const f of [bidderA.user.id, bidderB.user.id, bidderA.user.email, bidderB.user.email, auctioneer.user.id]) expect(text.includes(f)).toBe(false);
    });
  }

  test('the flagged row marks the break and is the first untrusted one (when the entry exists)', async ({ page, auctioneer, bidderA, bidderB, db }) => {
    const lot = await liveLotWithBids(auctioneer.user, bidderA.user, bidderB.user);
    await db.changeBidAmount(lot.id, 3, centsOf(1), 'bids');
    await gotoAudit(page, lot.id);
    await expectTamperedFrom(page, 3);
    await expect(page.getByTestId(TID.audit.firstBroken)).toHaveCount(1);
    await expect(auditRows(page).filter({ has: page.getByTestId(TID.audit.firstBroken) }).getByTestId(TID.audit.entrySeq)).toHaveText('#3');
    // rows 1-2 are fine, rows 3-4 are not
    await expect(page.locator(`[data-testid="${TID.audit.entryChip}"][data-verified="true"]`)).toHaveCount(2);
    await expect(page.locator(`[data-testid="${TID.audit.entryChip}"][data-verified="false"]`)).toHaveCount(2);
  });

  test('the live page notices new bids and, later, tampering, on its own (no reload) (BR-AUD-01/02)', async ({ page, auctioneer, bidderA, bidderB, db }) => {
    test.setTimeout(60_000);
    const lot = await makeLot(auctioneer.user, { startingBidCents: centsOf(100), minIncrementCents: centsOf(10) });
    await placeBid(bidderA.user, lot.id, centsOf(100));
    await placeBid(bidderB.user, lot.id, centsOf(110));
    await gotoAudit(page, lot.id);
    await page.evaluate(() => { (window as unknown as { __noReload?: boolean }).__noReload = true; });
    await expect(auditRows(page)).toHaveCount(2);
    await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');

    // a new bid arrives: the poll (5 s) brings it in
    await placeBid(bidderA.user, lot.id, centsOf(120));
    await expect(auditRows(page)).toHaveCount(3, { timeout: 15_000 });
    await expect(auditSeal(page)).toHaveAttribute('data-status', 'INTACT');

    // someone edits the database while the page is open: the next poll flips the seal
    await db.changeBidAmount(lot.id, 2, centsOf(999), 'bids');
    await expect(auditSeal(page)).toHaveAttribute('data-status', 'TAMPERED', { timeout: 15_000 });
    await expect(auditSeal(page)).toHaveAttribute('data-first-broken-seq', '2');
    expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload === true)).toBe(true);
  });
});

test.describe('UC18 audit: closed lots (clock)', () => {
  test('removing the CLOSED entry (the tail) is detected through the anchors, and removing the last BID of a closed lot too (BR-AUD-04)', async ({ clock, page, auctioneer, bidderA, bidderB, db, visitorApi }) => {
    const one = await closedLotWithExtension(clock, auctioneer.user, bidderA.user, bidderB.user);
    const two = await closedLotWithExtension(clock, auctioneer.user, bidderA.user, bidderB.user);
    for (const s of [one, two]) expect((await auditJson(visitorApi, s.lot.id)).status).toBe('INTACT');

    // (a) the CLOSED entry (seq 7) disappears; every other row is internally valid, only lots.chainHead/receipts.chainHead say otherwise
    await db.query(`DELETE FROM audit_entries WHERE "lotId" = $1 AND type = 'CLOSED'`, [one.lot.id]);
    await gotoAudit(page, one.lot.id);
    await expect(auditSeal(page)).toHaveAttribute('data-status', 'TAMPERED');
    await expect(auditSeal(page)).toHaveAttribute('data-first-broken-seq', '7'); // the next expected entry: it is missing
    await expect(auditRows(page)).toHaveCount(6);
    const view = await auditJson(visitorApi, one.lot.id);
    expect(view.firstBrokenSeq).toBe(7);

    // (b) the last bid (audit seq 5, bid seq 4) is deleted from bids and chain; EXTENSION(6) and CLOSED(7) remain
    const removedBid = await db.deleteLastBid(two.lot.id, 'both');
    expect(removedBid).toBe(4);
    await gotoAudit(page, two.lot.id);
    await expectTamperedFrom(page, 5);
  });
});
