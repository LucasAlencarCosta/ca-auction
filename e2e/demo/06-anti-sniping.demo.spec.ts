import { RULES } from '@leiloes/shared';
import { amountText, clock, expect, leaveRemaining, MINUTE, person, signInContext, step, test, waitForSocket } from './kit';
import { ROUTES, TID } from '../support/selectors';
import { createLot, placeBid } from '../support/scenarios';

/** Flow 06 - UC14 anti-sniping extension up to the cap. BR-TIME-01..04, BR-BID-01, BR-AUD-07. Uses the controllable server clock. */
test('06 anti-sniping: extensions up to the 10-minute cap', async ({ page, context }) => {
  const seller = await person('auctioneer', 'Vintage Gallery');
  const marina = await person('bidder', 'Marina Costa', 1_000_000);
  const rafael = await person('bidder', 'Rafael Lima', 1_000_000);
  const lot = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 10 * MINUTE });
  const original = new Date(lot.endsAt).getTime();
  await signInContext(context, marina);

  const badge = page.getByTestId(TID.room.extensionBadge);
  const price = page.getByTestId(TID.room.priceCurrent).locator('[data-cents]');
  const status = page.getByTestId(TID.room.viewerStatus);
  let current = lot;
  let amount = 10_000;
  const nextAmount = () => { const a = amount; amount += 1_000; return a; };
  /** Moves the test clock so `ms` remain, then Rafael bids through the API. */
  const rafaelBids = async (ms: number) => {
    await leaveRemaining(context, current.endsAt, ms);
    const res = await placeBid(rafael, lot.id, nextAmount());
    current = res.lot;
  };
  const marinaBidsInUi = async (ms: number) => {
    await leaveRemaining(context, current.endsAt, ms);
    const a = nextAmount();
    await page.getByTestId(TID.auctions.bidInput).fill(amountText(a));
    await page.getByTestId(TID.auctions.bidSubmit).click();
    await expect(status).toHaveAttribute('data-status', 'LEADING');
    await expect(price).toHaveAttribute('data-cents', String(a));
    current = await marina.api.getJson(`/api/lots/${lot.id}`);
  };

  await page.goto(ROUTES.lot(lot.id));
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
  await waitForSocket(page);
  await step(page, 'Flow 06: anti-sniping. This lot lasts 10 minutes. A bid in the last 2 minutes extends the end by 2 minutes (BR-TIME-01).', 'Fluxo 06: anti-sniping. Este lote dura 10 minutos. Um lance nos últimos 2 minutos prorroga o fim em 2 minutos (BR-TIME-01).', { at: 'top' });
  await step(page, 'To save time the demo moves the server clock (test mode); no real waiting. Rafael opens at R$ 100.00.', 'Para poupar tempo a demo move o relógio do servidor (modo de teste); sem espera real. Rafael abre com R$ 100,00.', { at: 'top' });
  await rafaelBids(5 * MINUTE);
  await expect(price).toHaveAttribute('data-cents', '10000');

  // ---- outside the window: no extension
  await page.reload();
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
  await waitForSocket(page);
  await step(page, 'With about 5 minutes left (outside the 2-minute window) a bid does NOT extend the lot...', 'Com cerca de 5 minutos restantes (fora da janela de 2 minutos) um lance NÃO prorroga o lote...', { at: 'top', holdMs: 1_500 });
  await marinaBidsInUi(5 * MINUTE);
  await expect(badge).toHaveCount(0);
  await step(page, '...Marina bids R$ 110.00 and the timer keeps its end. No badge, no notice.', '...Marina dá R$ 110,00 e o cronômetro mantém o fim. Sem etiqueta, sem aviso.', { at: 'top' });

  // ---- inside the window: extension 1
  await step(page, 'Now the clock moves to 90 seconds before the end and Rafael bids R$ 120.00.', 'Agora o relógio vai para 90 segundos antes do fim e Rafael dá R$ 120,00.', { at: 'top', holdMs: 1_600 });
  await rafaelBids(90_000);
  await expect(badge).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId(TID.room.extendedTotal)).toContainText('2 min');
  await step(page, 'Extended in real time: the "+2 min" badge appears on the timer, a notice is shown, and the end moved from the CURRENT end (BR-TIME-03).', 'Prorrogado em tempo real: a etiqueta "+2 min" aparece no cronômetro, há um aviso, e o fim andou a partir do fim ATUAL (BR-TIME-03).', { at: 'top' });
  expect(new Date(current.endsAt).getTime()).toBe(original + RULES.EXTENSION_STEP_MS);

  // ---- extension 2 (Marina through the UI)
  await marinaBidsInUi(60_000);
  await expect(page.getByTestId(TID.room.extendedTotal)).toContainText('4 min');
  await step(page, 'Marina bids again with 1 minute left and extends it again: 4 minutes in total.', 'Marina dá outro lance com 1 minuto restante e prorroga de novo: 4 minutos no total.', { at: 'top' });

  // ---- extensions 3..5 (API) until the cap, alternating bidders
  let lastBidder = marina;
  const other = () => (lastBidder === marina ? rafael : marina);
  const lateBid = async (ms: number) => {
    const who = other();
    await leaveRemaining(context, current.endsAt, ms);
    current = (await placeBid(who, lot.id, nextAmount())).lot;
    lastBidder = who;
  };
  await lateBid(60_000);
  await expect(page.getByTestId(TID.room.extendedTotal)).toContainText('6 min', { timeout: 20_000 });
  await step(page, 'Rafael extends to 6 minutes, and the extensions continue as long as bids keep arriving at the last instant.', 'Rafael prorroga para 6 minutos, e as prorrogações continuam enquanto chegarem lances no último instante.', { at: 'top' });
  while (current.extendedMs < RULES.MAX_TOTAL_EXTENSION_MS) await lateBid(60_000);
  expect(new Date(current.endsAt).getTime()).toBe(original + RULES.MAX_TOTAL_EXTENSION_MS);
  await expect(page.getByTestId(TID.room.extendedTotal)).toContainText('10 min', { timeout: 20_000 });
  await step(page, 'Cap reached: 10 extra minutes in total (BR-TIME-02). The end can never move again.', 'Teto atingido: 10 minutos extras no total (BR-TIME-02). O fim nunca mais se move.', { at: 'top' });

  // ---- one more bid inside the window: accepted, end unchanged
  const endBefore = current.endsAt;
  await leaveRemaining(context, endBefore, 45_000);
  const last = await placeBid(other(), lot.id, nextAmount());
  expect(last.lot.endsAt).toBe(endBefore);
  await expect(page.getByTestId(TID.room.capNote)).toBeVisible({ timeout: 20_000 });
  await step(page, 'A late bid after the cap is still accepted, but the end stays fixed and the room explains why. The audit trail records every extension (BR-AUD-07).', 'Um lance tardio após o teto ainda é aceito, mas o fim fica fixo e a sala explica o motivo. A auditoria registra cada prorrogação (BR-AUD-07).', { at: 'top' });
  await step(page, 'End of the anti-sniping flow.', 'Fim do fluxo de anti-sniping.', { holdMs: 1_800 });
});
