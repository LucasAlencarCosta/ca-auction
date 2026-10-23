import type { Page } from '@playwright/test';
import { API, type AuditView, type LotRoom } from '@leiloes/shared';
import type { ApiClient } from '../../support/api';
import { expect } from '../../support/fixtures';
import { placeBid, type TestUser } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { centsOf, makeLot } from '../settlement/ui';

/** Lot that is still live with 4 bids: A 100, B 110, A 120, B 130. Audit chain: BID(1) BID(2) BID(3) BID(4); bid seq == audit seq. */
export async function liveLotWithBids(seller: TestUser, a: TestUser, b: TestUser): Promise<LotRoom> {
  const lot = await makeLot(seller, { startingBidCents: centsOf(100), minIncrementCents: centsOf(10) });
  await placeBid(a, lot.id, centsOf(100));
  await placeBid(b, lot.id, centsOf(110));
  await placeBid(a, lot.id, centsOf(120));
  await placeBid(b, lot.id, centsOf(130));
  return lot;
}

export const auditSeal = (page: Page) => page.getByTestId(TID.audit.seal);
export const auditRows = (page: Page) => page.getByTestId(TID.audit.entryRow);

export async function gotoAudit(page: Page, lotId: string) {
  await page.goto(ROUTES.audit(lotId));
  await expect(page.getByTestId(TID.page.audit)).toBeVisible();
  await expect(auditSeal(page)).toBeVisible();
}

export const auditJson = (api: ApiClient, lotId: string) => api.getJson<AuditView>(API.lotAudit(lotId));

/**
 * Asserts the page shows TAMPERED from `brokenSeq`: seal attribute and text, and every rendered row flagged
 * "not trustworthy" exactly when its seq is >= brokenSeq (BR-AUD-05).
 */
export async function expectTamperedFrom(page: Page, brokenSeq: number) {
  await expect(auditSeal(page)).toHaveAttribute('data-status', 'TAMPERED');
  await expect(auditSeal(page)).toHaveAttribute('data-first-broken-seq', String(brokenSeq));
  await expect(page.getByTestId(TID.audit.sealText)).toContainText(`#${brokenSeq}`);
  const rows = auditRows(page);
  const n = await rows.count();
  for (let i = 0; i < n; i++) {
    const seq = Number((await rows.nth(i).getByTestId(TID.audit.entrySeq).innerText()).replace('#', ''));
    await expect(rows.nth(i).getByTestId(TID.audit.entryChip), `row #${seq}`).toHaveAttribute('data-verified', seq < brokenSeq ? 'true' : 'false');
  }
}
