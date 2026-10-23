import { API } from '@leiloes/shared';
import { expect, person, signInContext, step, test } from './kit';
import { ROUTES, TID } from '../support/selectors';
import { placeBid } from '../support/scenarios';

/** Flow 04 - UC04 deposit, UC05 wallet and ledger. BR-WALLET-01..04, BR-WALLET-07, BR-WALLET-08. */
test('04 wallet: deposit, validation, ledger', async ({ page, context }) => {
  const bidder = await person('bidder', 'Marina Costa');
  await signInContext(context, bidder);
  const input = page.getByTestId(TID.payments.depositInput);
  const submit = page.getByTestId(TID.payments.depositSubmit);
  const fieldError = page.getByTestId(TID.payments.depositFieldError);

  await page.goto(ROUTES.wallet);
  await expect(page.getByTestId(TID.payments.total)).toBeVisible();
  await step(page, 'Flow 04: the wallet. Money is simulated; a new bidder starts with R$ 0.00 in all three balances.', 'Fluxo 04: a carteira. O dinheiro é simulado; um licitante novo começa com R$ 0,00 nos três saldos.');
  await step(page, 'Total = what you deposited. Committed = locked by bids you are leading. Available = total - committed (BR-WALLET-01).', 'Total = o que você depositou. Comprometido = travado por lances que você lidera. Disponível = total - comprometido (BR-WALLET-01).', { at: 'top' });

  // ---- validation errors first
  await step(page, 'Deposits are validated before anything is sent. Zero is refused...', 'Depósitos são validados antes de qualquer envio. Zero é recusado...', { holdMs: 1_400 });
  await input.fill('0');
  await submit.click();
  await expect(fieldError).toBeVisible();
  await step(page, 'The amount must be greater than zero.', 'O valor precisa ser maior que zero.', { at: 'top', holdMs: 2_000 });
  await input.fill('-5,00');
  await submit.click();
  await expect(fieldError).toBeVisible();
  await step(page, 'Negative amounts are refused too.', 'Valores negativos também são recusados.', { at: 'top', holdMs: 2_000 });
  await input.fill('10.005');
  await submit.click();
  await expect(fieldError).toBeVisible();
  await step(page, 'So are amounts with more than two decimal places: money is kept in whole cents.', 'Assim como valores com mais de duas casas decimais: o dinheiro é guardado em centavos inteiros.', { at: 'top' });
  await input.fill('2000000.00');
  await submit.click();
  await expect(fieldError).toBeVisible();
  await step(page, 'And there is a maximum per deposit.', 'E há um valor máximo por depósito.', { at: 'top', holdMs: 2_000 });

  // ---- valid deposits
  await input.fill('500.00');
  await submit.click();
  await expect(page.getByTestId(TID.payments.total)).toHaveAttribute('data-cents', '50000');
  await step(page, 'A valid deposit of R$ 500.00 is credited at once: total 500, committed 0, available 500 (BR-WALLET-02).', 'Um depósito válido de R$ 500,00 é creditado na hora: total 500, comprometido 0, disponível 500 (BR-WALLET-02).');
  await page.getByTestId(`${TID.payments.quickPrefix}10000`).click();
  await expect(input).toHaveValue('100.00');
  await submit.click();
  await expect(page.getByTestId(TID.payments.total)).toHaveAttribute('data-cents', '60000');
  await step(page, 'Quick buttons fill in common amounts. Every movement lands in the ledger below, newest first (BR-WALLET-07).', 'Os botões rápidos somam valores comuns. Cada movimento vai para o extrato abaixo, do mais novo ao mais antigo (BR-WALLET-07).');
  await page.getByTestId(TID.payments.ledger).scrollIntoViewIfNeeded();
  await expect(page.getByTestId(TID.payments.ledgerRow)).toHaveCount(2);

  // ---- a bid commits money
  await page.getByTestId(TID.payments.total).scrollIntoViewIfNeeded();
  const lots = await bidder.api.getJson<{ items: { id: string; title: string }[] }>(`${API.lots}?area=live&q=Lightning`);
  const lot = lots.items[0];
  await step(page, 'Now the same bidder leads "Lightning Bolt" with R$ 200.00, placed in another tab. Watch the wallet.', 'Agora o mesmo licitante lidera "Lightning Bolt" com R$ 200,00, dado em outra aba. Observe a carteira.', { at: 'top', holdMs: 1_500 });
  await placeBid(bidder, lot.id, 20_000);
  await expect(page.getByTestId(TID.payments.committed)).toHaveAttribute('data-cents', '20000', { timeout: 20_000 });
  await expect(page.getByTestId(TID.payments.available)).toHaveAttribute('data-cents', '40000');
  await step(page, 'Committed R$ 200.00 (locked while leading), available R$ 400.00, with no reload: the wallet updates in real time.', 'Comprometido R$ 200,00 (travado enquanto lidera), disponível R$ 400,00, sem recarregar: a carteira atualiza em tempo real.', { at: 'top' });
  await page.getByTestId(TID.payments.ledger).scrollIntoViewIfNeeded();
  await step(page, 'The ledger records the lock too. If someone outbids this bidder, the amount is released automatically (BR-WALLET-03, BR-WALLET-04).', 'O extrato registra a trava também. Se alguém cobrir o lance, o valor é liberado automaticamente (BR-WALLET-03, BR-WALLET-04).');
  await step(page, 'End of the wallet flow.', 'Fim do fluxo da carteira.', { holdMs: 1_800 });
});
