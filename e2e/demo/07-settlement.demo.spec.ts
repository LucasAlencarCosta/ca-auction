import { clock, expect, jumpTo, MINUTE, person, signInContext, step, test, waitForSocket } from './kit';
import { ROUTES, TID } from '../support/selectors';
import { createLot, placeBid } from '../support/scenarios';

/** Flow 07 - UC15 closing and settlement, UC17 receipt, UC09 seller total, UC19 privacy. BR-SETTLE-01..07, BR-WALLET-08, BR-PRIV-01, BR-PRIV-04, BR-TIME-05. */
test('07 closing, settlement and public receipt', async ({ page, context }) => {
  const seller = await person('auctioneer', 'Vintage Gallery');
  const marina = await person('bidder', 'Marina Costa', 50_000);
  const rafael = await person('bidder', 'Rafael Lima', 50_000);
  const lot = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 10 * MINUTE });
  await placeBid(marina, lot.id, 10_000);
  await placeBid(rafael, lot.id, 12_000);
  await signInContext(context, marina);

  await page.goto(ROUTES.lot(lot.id));
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
  await waitForSocket(page);
  const bid = page.getByTestId(TID.auctions.bidInput);
  await bid.fill('150.00');
  await page.getByTestId(TID.auctions.bidSubmit).click();
  await expect(page.getByTestId(TID.room.viewerStatus)).toHaveAttribute('data-status', 'LEADING');
  await step(page, 'Flow 07: closing. Marina leads with R$ 150.00 and R$ 150.00 is committed in her wallet (she had R$ 500.00).', 'Fluxo 07: encerramento. Marina lidera com R$ 150,00 e R$ 150,00 estão comprometidos na carteira (ela tinha R$ 500,00).', { at: 'top' });
  await step(page, 'Nobody has to be connected for the lot to close: the server closes it on time by itself (BR-TIME-05). The demo moves the test clock to the end.', 'Ninguém precisa estar conectado para o lote encerrar: o servidor o fecha na hora (BR-TIME-05). A demo move o relógio de teste até o fim.', { at: 'top' });

  const end = new Date((await marina.api.getJson<{ endsAt: string }>(`/api/lots/${lot.id}`)).endsAt).getTime();
  await jumpTo(context, end + 1_000);
  await clock.runCloser();

  const panel = page.getByTestId(TID.room.resultPanel);
  await expect(panel).toHaveAttribute('data-won', 'true', { timeout: 20_000 });
  await expect(page.getByTestId(TID.auctions.bidInput)).toHaveCount(0);
  await step(page, 'The room flips to "Ended" in real time: Marina won at R$ 150.00. The bid form is gone.', 'A sala muda para "Encerrado" em tempo real: Marina venceu por R$ 150,00. O formulário de lance desapareceu.', { at: 'top' });
  await panel.scrollIntoViewIfNeeded();
  await step(page, 'The winner panel links to the receipt. Closing, debit, credit and receipt happen in one transaction (BR-SETTLE-01..04).', 'O painel do vencedor leva ao comprovante. Encerramento, débito, crédito e comprovante acontecem em uma só transação (BR-SETTLE-01..04).', { at: 'top' });

  // ---- wallet
  await page.getByTestId(`${TID.layout.navPrefix}wallet`).click();
  await expect(page.getByTestId(TID.payments.total)).toHaveAttribute('data-cents', '35000');
  await expect(page.getByTestId(TID.payments.committed)).toHaveAttribute('data-cents', '0');
  await step(page, 'Wallet: total fell from R$ 500.00 to R$ 350.00 and nothing is committed any more (BR-SETTLE-01).', 'Carteira: o total caiu de R$ 500,00 para R$ 350,00 e nada mais está comprometido (BR-SETTLE-01).', { at: 'top' });
  await page.getByTestId(TID.payments.ledger).scrollIntoViewIfNeeded();
  await step(page, 'The ledger shows the purchase debit.', 'O extrato mostra o débito da compra.');

  // ---- receipt
  await page.getByTestId(`${TID.layout.navPrefix}my-bids`).click();
  await page.getByTestId(`${TID.myBids.tabPrefix}history`).click();
  const row = page.locator(`[data-testid="${TID.myBids.row}"][data-status="WON"]`).first();
  await expect(row).toBeVisible();
  await step(page, 'My bids > History lists the won lot with its receipt.', 'Meus lances > Histórico lista o lote vencido com o comprovante.', { at: 'top' });
  await row.getByTestId(TID.myBids.receipt).click();
  await expect(page.getByTestId(TID.receipt.card)).toBeVisible();
  const receiptUrl = page.url();
  await step(page, 'The receipt: item, final amount, auctioneer, winner pseudonym, number of bids and the history fingerprint (BR-SETTLE-06).', 'O comprovante: item, valor final, leiloeiro, pseudônimo do vencedor, número de lances e a impressão digital do histórico (BR-SETTLE-06).', { at: 'bottom' });

  // ---- visitor opens the link
  await page.getByTestId(TID.layout.userMenu).click();
  await page.getByTestId(TID.layout.signOut).click();
  await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
  await step(page, 'Marina signs out and shares the link. Anyone can open it with no account.', 'Marina sai e compartilha o link. Qualquer pessoa abre sem conta.', { at: 'top', holdMs: 1_800 });
  await page.goto(receiptUrl);
  await expect(page.getByTestId(TID.receipt.card)).toBeVisible();
  await expect(page.getByTestId(TID.receipt.winner)).toContainText('Bidder');
  await expect(page.getByTestId(TID.receipt.card)).not.toContainText('Marina');
  await expect(page.getByTestId(TID.receipt.card)).not.toContainText('Rafael');
  await step(page, 'As a visitor: the winner appears only as a pseudonym ("Bidder XXXX"). No name, e-mail or id is exposed (BR-PRIV-01). The auctioneer\'s public name is shown (BR-PRIV-04).', 'Como visitante: o vencedor aparece só como pseudônimo ("Bidder XXXX"). Nenhum nome, e-mail ou id é exposto (BR-PRIV-01). O nome público do leiloeiro aparece (BR-PRIV-04).', { at: 'bottom' });

  // ---- auctioneer panel
  await page.goto(`${ROUTES.login}?next=${encodeURIComponent(ROUTES.seller)}`);
  await page.getByTestId(TID.auth.loginForm).waitFor();
  await page.getByTestId(TID.auth.loginEmail).fill(seller.email);
  await page.getByTestId(TID.auth.loginPassword).fill(seller.password);
  await page.getByTestId(TID.auth.loginSubmit).click();
  await expect(page.getByTestId(TID.page.sellerPanel)).toBeVisible();
  await expect(page.getByTestId(TID.seller.statReceived).locator('[data-cents]')).toHaveAttribute('data-cents', '15000');
  await step(page, 'Auctioneer panel: the lot is Ended with its result, and "Total received" is R$ 150.00: 100% of the price, no commission (BR-SETTLE-05, BR-WALLET-08).', 'Painel do leiloeiro: o lote está Encerrado com seu resultado, e "Total recebido" é R$ 150,00: 100% do preço, sem comissão (BR-SETTLE-05, BR-WALLET-08).', { at: 'top' });
  await page.getByTestId(`${TID.seller.tabPrefix}ended`).click();
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(1);
  await step(page, 'End of the closing flow.', 'Fim do fluxo de encerramento.', { holdMs: 1_800 });
});
