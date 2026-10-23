import { amountText, clock, expect, person, signInContext, step, test, waitForSocket } from './kit';
import { TID } from '../support/selectors';
import { createLot, placeBid } from '../support/scenarios';
import { ROUTES } from '../support/selectors';

/** Flow 05 - UC12 place a bid, UC13 lead and be outbid, UC21 realtime. BR-BID-01..11, BR-WALLET-03..06, BR-PRIV-03. */
test('05 live bidding: refusals, accepted bid, outbid in real time, lead again', async ({ page, context }) => {
  const seller = await person('auctioneer', 'Vintage Gallery');
  const marina = await person('bidder', 'Marina Costa', 50_000); // R$ 500.00
  const rafael = await person('bidder', 'Rafael Lima', 500_000);
  const lot = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 60 * 60_000 });
  await placeBid(rafael, lot.id, 10_000); // Rafael opens the bidding at R$ 100.00
  await signInContext(context, marina);

  const input = page.getByTestId(TID.auctions.bidInput);
  const submit = page.getByTestId(TID.auctions.bidSubmit);
  const error = page.getByTestId(TID.room.bidError);
  const status = page.getByTestId(TID.room.viewerStatus);
  const price = page.getByTestId(TID.room.priceCurrent).locator('[data-cents]');
  const bid = async (cents: number) => { await input.fill(amountText(cents)); await submit.click(); };

  await page.goto(ROUTES.lot(lot.id));
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
  await waitForSocket(page);
  await expect(price).toHaveAttribute('data-cents', '10000');
  await step(page, 'Flow 05: live bidding. Marina has R$ 500.00 available. Rafael opened this lot at R$ 100.00.', 'Fluxo 05: lances ao vivo. Marina tem R$ 500,00 disponíveis. Rafael abriu este lote com R$ 100,00.');
  await step(page, 'Signed-in bidders get a live connection: the room updates with no reload. The history shows pseudonyms, not names (BR-PRIV-03).', 'Licitantes logados têm conexão ao vivo: a sala atualiza sem recarregar. O histórico mostra pseudônimos, não nomes (BR-PRIV-03).', { at: 'top' });

  // ---- refusals
  await bid(10_500);
  await expect(error).toHaveAttribute('data-code', 'BID_BELOW_MINIMUM');
  await step(page, 'Refusal 1: below the minimum. The next valid bid is R$ 110.00 (current + increment), and the reason is explicit (BR-BID-02).', 'Recusa 1: abaixo do mínimo. O próximo lance válido é R$ 110,00 (atual + incremento), com o motivo explícito (BR-BID-02).', { at: 'top' });
  await bid(70_000);
  await expect(error).toHaveAttribute('data-code', 'BID_INSUFFICIENT_BALANCE');
  await step(page, 'Refusal 2: R$ 700.00 is more than the available balance. Nothing is committed (BR-BID-03, BR-WALLET-05).', 'Recusa 2: R$ 700,00 é mais que o saldo disponível. Nada é comprometido (BR-BID-03, BR-WALLET-05).', { at: 'top' });

  // ---- accepted
  await bid(11_000);
  await expect(status).toHaveAttribute('data-status', 'LEADING');
  await expect(price).toHaveAttribute('data-cents', '11000');
  await step(page, 'Accepted: R$ 110.00. Marina is "Leading", the bid appears in the history as "You", and R$ 110.00 is committed in her wallet.', 'Aceito: R$ 110,00. Marina está "Liderando", o lance aparece no histórico como "Você" e R$ 110,00 ficam comprometidos na carteira.', { at: 'top' });
  await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', '39000');
  await step(page, 'The header balance dropped to R$ 390.00 available (500 - 110).', 'O saldo no cabeçalho caiu para R$ 390,00 disponíveis (500 - 110).', { at: 'top', holdMs: 2_200 });

  // ---- outbid in realtime
  await step(page, 'Now Rafael, on another computer, bids R$ 150.00. Watch this screen.', 'Agora Rafael, em outro computador, dá R$ 150,00. Observe esta tela.', { at: 'top', holdMs: 1_800 });
  await placeBid(rafael, lot.id, 15_000);
  await expect(status).toHaveAttribute('data-status', 'OUTBID', { timeout: 20_000 });
  await expect(price).toHaveAttribute('data-cents', '15000');
  await step(page, 'Outbid, in real time, with no reload: new price, notice, status "Outbid", and Marina\'s R$ 110.00 is released back to her balance (BR-BID-11).', 'Superada em tempo real, sem recarregar: novo preço, aviso, status "Superado", e os R$ 110,00 de Marina voltam ao saldo (BR-BID-11).', { at: 'top' });
  await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', '50000');

  // ---- lead again, then try to bid on top of herself
  await bid(16_000);
  await expect(status).toHaveAttribute('data-status', 'LEADING');
  await expect(price).toHaveAttribute('data-cents', '16000');
  await step(page, 'Marina answers with R$ 160.00 and leads again. Only the leader\'s bid is committed.', 'Marina responde com R$ 160,00 e volta a liderar. Só o lance do líder fica comprometido.', { at: 'top' });
  await expect(page.getByTestId(TID.room.bidBlocked)).toBeVisible();
  await expect(submit).toBeDisabled();
  await step(page, 'While leading, the form is disabled with an explanation: you cannot outbid yourself (BR-BID-04).', 'Enquanto lidera, o formulário fica desabilitado com uma explicação: não dá para cobrir o próprio lance (BR-BID-04).', { at: 'top' });
  await page.getByTestId(TID.room.historySection).scrollIntoViewIfNeeded();
  await step(page, 'The history lists every accepted bid in order, with "You" for Marina and pseudonyms for everyone else.', 'O histórico lista cada lance aceito em ordem, com "Você" para Marina e pseudônimos para os outros.');
  await step(page, 'End of the bidding flow.', 'Fim do fluxo de lances.', { holdMs: 1_800 });
});
