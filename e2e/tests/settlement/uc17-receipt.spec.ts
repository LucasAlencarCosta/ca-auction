import type { BrowserContext, Page } from '@playwright/test';
import { API, type LotRoom, type ReceiptView } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { WEB_URL } from '../../support/env';
import { expect, test } from '../../support/fixtures';
import { getLot } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { closedLotWithExtension, centsOf, expectJsonWithoutPersonalData, expectNoPersonalData, personalData } from './ui';

/**
 * UC17 Receipt (BR-SETTLE-06, BR-PRIV-01/04, BR-AUD-04, BR-EXT-02/04, US-SET-06..09, US-AUD-12/13/16).
 * The receipt is PUBLIC: it is always opened in a fresh browser context without any cookie or session.
 */

/** A fresh anonymous browser context (no session, no read pass): what "a private window" is. */
async function anonymous(browser: import('@playwright/test').Browser, locale: 'en-US' | 'pt-BR' = 'en-US'): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: WEB_URL, locale });
  return { context, page: await context.newPage() };
}

test.describe('UC17 receipt', () => {
  test('the winner copies the link and anyone opens it in a private window: item, value, auctioneer, pseudonym, bids and fingerprint, no personal data (BR-SETTLE-06, BR-PRIV-01)', async ({ browser, clock, auctioneer, bidderA, bidderB, db }) => {
    const { lot, receiptCode } = await closedLotWithExtension(clock, auctioneer.user, bidderA.user, bidderB.user);
    const winnerRoom = await getLot(bidderB.user, lot.id);
    expect(winnerRoom.viewer?.status).toBe('WON');

    // 1) the winner copies the link from the room's result panel
    await bidderB.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB_URL });
    await bidderB.page.goto(ROUTES.lot(lot.id));
    await expect(bidderB.page.getByTestId(TID.room.resultPanel)).toHaveAttribute('data-won', 'true');
    await bidderB.page.getByTestId(TID.receipt.resultCopyLink).click();
    const link = await bidderB.page.evaluate(() => navigator.clipboard.readText());
    expect(link).toBe(`${WEB_URL}${ROUTES.receipt(receiptCode)}`);

    // the same link is offered in "My bids" (history) and on the receipt page itself
    await bidderB.page.goto(`${ROUTES.myBids}`);
    await bidderB.page.getByTestId(`${TID.myBids.tabPrefix}history`).click();
    const row = bidderB.page.locator(`[data-testid="${TID.myBids.row}"][data-status="WON"]`).first();
    await expect(row).toBeVisible();
    await bidderB.page.evaluate(() => navigator.clipboard.writeText(''));
    await row.getByTestId(TID.receipt.myBidCopyLink).click();
    expect(await bidderB.page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    // 2) a fresh anonymous window opens it: no login screen, the receipt is there
    const { context, page } = await anonymous(browser);
    await page.goto(link);
    await expect(page.getByTestId(TID.receipt.card)).toBeVisible();
    await expect(page).toHaveURL(link);
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible(); // still a visitor

    await expect(page.getByTestId(TID.receipt.title)).toHaveText(lot.title);
    await expect(page.getByTestId(TID.receipt.code)).toHaveText(receiptCode);
    await expect(page.getByTestId(TID.receipt.amount)).toHaveAttribute('data-cents', String(centsOf(130)));
    await expect(page.getByTestId(TID.receipt.seller)).toHaveText(auctioneer.user.displayName); // BR-PRIV-04
    await expect(page.getByTestId(TID.receipt.winner)).toHaveText(`Bidder ${winnerRoom.viewer!.pseudonym}`);
    await expect(page.getByTestId(TID.receipt.bidCount)).toHaveText('4');
    await expect(page.getByTestId(TID.receipt.issuedAt)).toBeVisible();
    await expect(page.getByTestId(TID.receipt.privacy)).toBeVisible();

    // the fingerprint is the hash of the CLOSED entry (BR-AUD-04), also stored in the receipt row
    const entries = await db.auditEntries(lot.id);
    const closed = entries[entries.length - 1];
    expect(closed.type).toBe('CLOSED');
    expect((await db.receipt(lot.id)).chainHead).toBe(closed.hash);
    await expect(page.getByTestId(TID.receipt.fingerprint)).toHaveAttribute('data-full', closed.hash);

    // 3) nothing personal anywhere: DOM, HTML and the JSON the page was built from
    // (the auctioneer's display name IS public, BR-PRIV-04; only the winner's and the other bidder's identity are secret, plus every e-mail and id)
    const forbidden = [...personalData(bidderA.user, bidderB.user), auctioneer.user.id, auctioneer.user.email];
    await expectNoPersonalData(page, forbidden);
    const view = await bidderA.user.api.getJson<ReceiptView>(API.receipt(receiptCode)); // any client, any session
    expectJsonWithoutPersonalData(view, forbidden);
    expect(Object.keys(view).sort()).toEqual(['bidCount', 'chainHead', 'code', 'finalCents', 'imageUrl', 'issuedAt', 'lotId', 'sellerName', 'source', 'subtitle', 'title', 'winnerPseudonym']);

    // 4) the receipt links to the audit page, which is intact
    await page.getByTestId(TID.receipt.auditLink).click();
    await expect(page).toHaveURL(new RegExp(`/lots/${lot.id}/audit$`));
    await expect(page.getByTestId(TID.audit.seal)).toHaveAttribute('data-status', 'INTACT');
    await context.close();
  });

  test('an unknown receipt code shows "not found" in the page and RECEIPT_NOT_FOUND in the API, for visitors and signed-in users', async ({ page, visitorApi, bidderA }) => {
    const code = 'ZZZZ-no-such-code';
    const res = await visitorApi.get(API.receipt(code));
    expect(res.status).toBe(404);
    expect(errorCode(res)).toBe('RECEIPT_NOT_FOUND');

    await page.goto(ROUTES.receipt(code));
    await expect(page.getByTestId(TID.receipt.notFound)).toBeVisible();
    await expect(page.getByTestId(TID.receipt.card)).toHaveCount(0);
    await expect(page.getByTestId(TID.receipt.notFound)).toContainText(/receipt not found/i);

    await bidderA.page.goto(ROUTES.receipt(code));
    await expect(bidderA.page.getByTestId(TID.receipt.notFound)).toBeVisible();
    await bidderA.page.getByTestId('auctions-receipt-back').click();
    await expect(bidderA.page).toHaveURL(/\/auctions/);
  });

  test('the receipt page reads in English and in Brazilian Portuguese, with the same facts (BR-I18N)', async ({ browser, clock, auctioneer, bidderA, bidderB }) => {
    const { receiptCode } = await closedLotWithExtension(clock, auctioneer.user, bidderA.user, bidderB.user);

    const en = await anonymous(browser, 'en-US');
    await en.page.goto(ROUTES.receipt(receiptCode));
    await expect(en.page.getByTestId(TID.receipt.card)).toContainText('Purchase receipt');
    await expect(en.page.getByTestId(TID.receipt.card)).toContainText('Winning bidder');
    await expect(en.page.getByTestId(TID.receipt.winner)).toHaveText(/^Bidder [0-9A-F]{4}$/);
    await expect(en.page.getByTestId(TID.receipt.copy)).toHaveText('Copy link');
    await expect(en.page.getByTestId(TID.receipt.privacy)).toContainText('does not show the winner');

    const pt = await anonymous(browser, 'pt-BR');
    await pt.page.goto(ROUTES.receipt(receiptCode));
    await expect(pt.page.getByTestId(TID.receipt.card)).toContainText('Comprovante de arremate');
    await expect(pt.page.getByTestId(TID.receipt.card)).toContainText('Arrematante');
    await expect(pt.page.getByTestId(TID.receipt.winner)).toHaveText(/^Licitante [0-9A-F]{4}$/);
    await expect(pt.page.getByTestId(TID.receipt.copy)).toHaveText('Copiar link');
    await expect(pt.page.getByTestId(TID.receipt.privacy)).toContainText('não exibe nome, e-mail');
    // amounts follow the language (R$ 130,00 in pt-BR, R$130.00 in en) while the data is the same
    await expect(pt.page.getByTestId(TID.receipt.amount)).toHaveText(/130,00/);
    await expect(en.page.getByTestId(TID.receipt.amount)).toHaveText(/130\.00/);
    await expect(pt.page.getByTestId(TID.receipt.amount)).toHaveAttribute('data-cents', '13000');
    await expect(en.page.getByTestId(TID.receipt.code)).toHaveText(await pt.page.getByTestId(TID.receipt.code).innerText());

    // not found, translated
    await pt.page.goto(ROUTES.receipt('nope-nope'));
    await expect(pt.page.getByTestId(TID.receipt.notFound)).toContainText('Comprovante não encontrado');
    await en.context.close();
    await pt.context.close();
  });

  test('the receipt stays readable when the external catalog is down: it uses only the copy stored in the lot (BR-EXT-02)', async ({ browser, clock, catalog, auctioneer, bidderA, bidderB }) => {
    const { lot, receiptCode } = await closedLotWithExtension(clock, auctioneer.user, bidderA.user, bidderB.user);
    await catalog.setMode('down');

    const { context, page } = await anonymous(browser);
    await page.goto(ROUTES.receipt(receiptCode));
    await expect(page.getByTestId(TID.receipt.card)).toBeVisible();
    await expect(page.getByTestId(TID.receipt.title)).toHaveText(lot.title);
    await expect(page.getByTestId(TID.receipt.amount)).toHaveAttribute('data-cents', '13000');
    await expect(page.getByTestId(TID.receipt.error)).toHaveCount(0);
    await context.close();
    expect((await bidderA.user.api.getJson<LotRoom>(API.lot(lot.id))).state).toBe('ENDED'); // and the room still loads
  });
});
