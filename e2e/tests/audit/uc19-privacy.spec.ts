import { API, type AuditView, type LotRoom, type ReceiptView } from '@leiloes/shared';
import { expect, test } from '../../support/fixtures';
import { getLot, placeBid, uniqueId } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { centsOf, closedLotWithExtension, expectJsonWithoutPersonalData, expectNoPersonalData, gotoRoomLive, historyRows, makeLot, personalData } from '../settlement/ui';
import { auditJson, auditRows, gotoAudit } from './ui';

/**
 * UC19 Privacy (BR-PRIV-01..04, US-AUD-13..16). Bidders get unusual display names so a leak is unmistakable.
 * Pseudonyms are 4 hex digits (a 1-in-65536 collision between two bidders of the same lot is possible by design, see
 * docs/engineering/audit-integrity.md limitation 5); the assertions below only compare the same person across lots, or two people in one lot.
 */
const uniqueName = (base: string) => `${base} ${uniqueId()}`;

test.describe('UC19 privacy', () => {
  test('a pseudonym is stable within a lot and different across lots; the word You is only for the viewer (BR-PRIV-02/03)', async ({ page, auctioneer, newActor }) => {
    const a = await newActor({ role: 'bidder', balanceCents: centsOf(10_000), displayName: uniqueName('Quirina Zanzibar') });
    const b = await newActor({ role: 'bidder', balanceCents: centsOf(10_000), displayName: uniqueName('Teodoro Ximenes') });
    const lot1 = await makeLot(auctioneer.user, { startingBidCents: centsOf(100), minIncrementCents: centsOf(10) });
    const lot2 = await makeLot(auctioneer.user, { startingBidCents: centsOf(100), minIncrementCents: centsOf(10) });
    for (const lot of [lot1, lot2]) {
      await placeBid(a.user, lot.id, centsOf(100));
      await placeBid(b.user, lot.id, centsOf(110));
      await placeBid(a.user, lot.id, centsOf(120));
    }

    const pseudonyms = async (lot: LotRoom, viewer: typeof a) => {
      const room = await getLot(viewer.user, lot.id);
      const bySeq = new Map(room.history.map((h) => [h.seq, h.pseudonym]));
      return { mine: room.viewer!.pseudonym, first: bySeq.get(1)!, second: bySeq.get(2)!, third: bySeq.get(3)! };
    };
    const a1 = await pseudonyms(lot1, a);
    const a2 = await pseudonyms(lot2, a);
    const b1 = await pseudonyms(lot1, b);
    const b2 = await pseudonyms(lot2, b);

    // stable within a lot: A's bids 1 and 3 share a pseudonym, equal to the one the server tells A is theirs; B has another
    expect(a1.first).toBe(a1.third);
    expect(a1.first).toBe(a1.mine);
    expect(a1.second).toBe(b1.mine);
    expect(a1.first).not.toBe(a1.second);
    // the viewer sees the same history whoever looks at it
    expect([a1.first, a1.second, a1.third]).toEqual([b1.first, b1.second, b1.third]);
    // different across lots, for the same person
    expect(a2.mine).not.toBe(a1.mine);
    expect(b2.mine).not.toBe(b1.mine);
    // and the audit page of each lot agrees with the room
    const audit1 = await auditJson(auctioneer.user.api, lot1.id);
    expect(audit1.entries.map((e) => e.pseudonym)).toEqual([a1.first, a1.second, a1.third]);

    // UI, bidder A: own rows read 'You', B's row reads "Bidder <code>", and A's own code is never printed
    await gotoRoomLive(a.page, lot1.id);
    await expect(historyRows(a.page)).toHaveCount(3);
    await expect(historyRows(a.page).filter({ hasText: 'You' })).toHaveCount(2);
    await expect(historyRows(a.page).filter({ hasText: `Bidder ${b1.mine}` })).toHaveCount(1);
    await expect(a.page.getByTestId(TID.room.historyRow).locator('[data-pseudonym]')).toHaveCount(1);
    await expect(a.page.locator('body')).not.toContainText(`Bidder ${a1.mine}`);

    // UI, bidder B on the same lot: the mirror image
    await gotoRoomLive(b.page, lot1.id);
    await expect(historyRows(b.page).filter({ hasText: 'You' })).toHaveCount(1);
    await expect(historyRows(b.page).filter({ hasText: `Bidder ${a1.mine}` })).toHaveCount(2);
    await expect(b.page.locator('body')).not.toContainText(`Bidder ${b1.mine}`);

    // a visitor never sees 'You': all three rows are pseudonyms
    await page.goto(ROUTES.lot(lot1.id));
    await expect(historyRows(page)).toHaveCount(3);
    await expect(historyRows(page).filter({ hasText: 'You' })).toHaveCount(0);
    await expect(historyRows(page).filter({ hasText: `Bidder ${a1.mine}` })).toHaveCount(2);

    // the audit page is public by design: a signed-in bidder sees pseudonyms there too, not 'You'
    await gotoAudit(a.page, lot1.id);
    await expect(auditRows(a.page)).toHaveCount(3);
    await expect(a.page.getByTestId(TID.audit.entryTable)).not.toContainText('You');
    await expect(a.page.getByTestId(TID.audit.eventLabel).first()).toHaveAttribute('data-pseudonym', a1.mine);

    // the same bidder on the other lot has a different code on screen
    await gotoRoomLive(a.page, lot2.id);
    await expect(historyRows(a.page).filter({ hasText: `Bidder ${b2.mine}` })).toHaveCount(1);
  });

  test('audit page and lot JSON carry no name, e-mail or id of bidders or auctioneer, even when tampered (BR-PRIV-01)', async ({ page, auctioneer, newActor, db, visitorApi }) => {
    const a = await newActor({ role: 'bidder', balanceCents: centsOf(10_000), displayName: uniqueName('Quirina Zanzibar') });
    const b = await newActor({ role: 'bidder', balanceCents: centsOf(10_000), displayName: uniqueName('Teodoro Ximenes') });
    const lot = await makeLot(auctioneer.user, { startingBidCents: centsOf(100), minIncrementCents: centsOf(10) });
    await placeBid(a.user, lot.id, centsOf(100));
    await placeBid(b.user, lot.id, centsOf(110));
    await placeBid(a.user, lot.id, centsOf(120));
    const forbidden = [...personalData(a.user, b.user), auctioneer.user.id, auctioneer.user.email];

    await gotoAudit(page, lot.id);
    await expect(auditRows(page)).toHaveCount(3);
    await expectNoPersonalData(page, forbidden);
    expectJsonWithoutPersonalData(await auditJson(visitorApi, lot.id), forbidden);

    // the public room (visitor) too: history by pseudonym, the auctioneer by display name only (BR-PRIV-04)
    const room = await visitorApi.getJson<LotRoom>(API.lot(lot.id));
    expectJsonWithoutPersonalData(room, forbidden);
    expect(room.sellerName).toBe(auctioneer.user.displayName);
    await page.goto(ROUTES.lot(lot.id));
    await expect(historyRows(page)).toHaveCount(3);
    await expectNoPersonalData(page, forbidden);
    await expect(page.locator('body')).toContainText(auctioneer.user.displayName);

    // tampering with the author (swap the bidder) does not make the audit reveal the real identity
    await db.swapBidder(lot.id, 2, auctioneer.user.id, 'bids');
    await gotoAudit(page, lot.id);
    await expect(page.getByTestId(TID.audit.seal)).toHaveAttribute('data-status', 'TAMPERED');
    await expectNoPersonalData(page, forbidden);
    const tampered: AuditView = await auditJson(visitorApi, lot.id);
    expect(tampered.status).toBe('TAMPERED');
    expectJsonWithoutPersonalData(tampered, forbidden);
  });

  test('closed lot: audit, receipt and room show the winner only as the same pseudonym, never by name, e-mail or id (BR-PRIV-01/02/04)', async ({ clock, page, auctioneer, newActor, visitorApi }) => {
    const a = await newActor({ role: 'bidder', balanceCents: centsOf(10_000), displayName: uniqueName('Quirina Zanzibar') });
    const b = await newActor({ role: 'bidder', balanceCents: centsOf(10_000), displayName: uniqueName('Teodoro Ximenes') });
    const { lot, receiptCode } = await closedLotWithExtension(clock, auctioneer.user, a.user, b.user);
    const forbidden = [...personalData(a.user, b.user), auctioneer.user.id, auctioneer.user.email];
    const winnerPseudonym = (await getLot(b.user, lot.id)).viewer!.pseudonym;

    // receipt
    await page.goto(ROUTES.receipt(receiptCode));
    await expect(page.getByTestId(TID.receipt.winner)).toHaveText(`Bidder ${winnerPseudonym}`);
    await expect(page.getByTestId(TID.receipt.seller)).toHaveText(auctioneer.user.displayName);
    await expectNoPersonalData(page, forbidden);
    const receipt = await visitorApi.getJson<ReceiptView>(API.receipt(receiptCode));
    expect(receipt.winnerPseudonym).toBe(winnerPseudonym);
    expectJsonWithoutPersonalData(receipt, forbidden);

    // audit: the CLOSED line names the same pseudonym; nothing personal anywhere
    await gotoAudit(page, lot.id);
    await expect(page.getByTestId(TID.audit.eventLabel).last()).toContainText(`Bidder ${winnerPseudonym}`);
    await expect(page.getByTestId(TID.audit.result)).toContainText(`Bidder ${winnerPseudonym}`);
    await expectNoPersonalData(page, forbidden);
    expectJsonWithoutPersonalData(await auditJson(visitorApi, lot.id), forbidden);

    // the public room of the ended lot (visitor): winner by pseudonym only, no receipt code
    const room = await visitorApi.getJson<LotRoom>(API.lot(lot.id));
    expect(room.winnerPseudonym).toBe(winnerPseudonym);
    expect(room.receiptCode).toBeNull();
    expectJsonWithoutPersonalData(room, forbidden);
    await page.goto(ROUTES.lot(lot.id));
    await expect(page.getByTestId(TID.room.resultPanel)).toContainText(`Bidder ${winnerPseudonym}`);
    await expectNoPersonalData(page, forbidden);
  });
});
