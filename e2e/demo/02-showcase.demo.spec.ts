import { expect, step, test } from './kit';
import { ROUTES, TID } from '../support/selectors';

/** Flow 02 - UC10 showcase, UC24 search and filters, UC11 visitor room entry. BR-LOT-05, BR-LOT-06, BR-PERF-04, BR-TIME-05. */
test('02 showcase tour as a visitor', async ({ page }) => {
  const total = page.getByTestId(TID.showcase.total);
  const cards = page.getByTestId(TID.lotCard.card);

  await page.goto(ROUTES.home);
  await expect(page.getByTestId(TID.page.home)).toBeVisible();
  await step(page, 'Flow 02: the public showcase. No account is needed to look around.', 'Fluxo 02: a vitrine pública. Não é preciso conta para olhar.');
  await page.getByTestId(TID.home.hero).scrollIntoViewIfNeeded();
  await step(page, 'Home: a featured lot (the one ending soonest) and a strip of live lots.', 'Início: um lote em destaque (o que termina primeiro) e uma faixa de lotes ao vivo.', { at: 'top' });
  await page.getByTestId(`${TID.layout.navPrefix}auctions`).click();
  await expect(page.getByTestId(TID.page.showcase)).toBeVisible();
  await expect(cards.first()).toBeVisible();

  await step(page, 'Live tab: 13 lots, sorted by nearest end. The red badge is a countdown driven by the server clock.', 'Aba Ao vivo: 13 lotes, ordenados pelo fim mais próximo. A etiqueta vermelha é a contagem regressiva do relógio do servidor.');
  await expect(total).toHaveAttribute('data-total', '13');
  await page.getByTestId(TID.showcase.pagination).scrollIntoViewIfNeeded();
  await step(page, 'The page shows 12 lots; the rest are on page 2 (BR-PERF-04).', 'Cada página mostra 12 lotes; o resto fica na página 2 (BR-PERF-04).');
  await page.getByTestId(`${TID.showcase.pagination}-next`).click();
  await expect(page.getByTestId(`${TID.showcase.pagination}-page-2`)).toHaveAttribute('aria-current', 'page');
  await expect(cards).toHaveCount(1);
  await step(page, 'Page 2 has the remaining lot. The page number lives in the URL, so the view can be shared.', 'A página 2 tem o lote restante. O número da página fica na URL, então a visão pode ser compartilhada.');
  await page.getByTestId(`${TID.showcase.pagination}-prev`).click();
  await expect(cards).toHaveCount(12);

  // ---- tabs
  await page.getByTestId(`${TID.showcase.tabPrefix}scheduled`).scrollIntoViewIfNeeded();
  await page.getByTestId(`${TID.showcase.tabPrefix}scheduled`).click();
  await expect(total).toHaveAttribute('data-total', '2');
  await step(page, 'Scheduled tab: lots that have not opened yet. They open by themselves at the announced time.', 'Aba Agendados: lotes que ainda não abriram. Abrem sozinhos no horário anunciado.', { at: 'top' });
  await page.getByTestId(`${TID.showcase.tabPrefix}ended`).click();
  await expect(total).toHaveAttribute('data-total', '2');
  await step(page, 'Ended tab: one lot was sold and one closed with no bids. The result shows on each card; cancelled lots are never listed (BR-LOT-06).', 'Aba Encerrados: um lote foi vendido e outro fechou sem lances. O resultado aparece no cartão; lotes cancelados nunca aparecem (BR-LOT-06).', { at: 'top' });

  // ---- filters
  await page.getByTestId(`${TID.showcase.tabPrefix}live`).click();
  await expect(total).toHaveAttribute('data-total', '13');
  await step(page, 'Back to Live. Filters: text search by name or collection...', 'De volta a Ao vivo. Filtros: busca por nome ou coleção...', { holdMs: 1_500 });
  await page.getByTestId(TID.showcase.search).fill('Mox');
  await expect(total).toHaveAttribute('data-total', '2');
  await step(page, '...matches "Mox": two lots. The filters are part of the URL too.', '...encontra "Mox": dois lotes. Os filtros também ficam na URL.', { at: 'top' });
  await page.getByTestId(TID.showcase.clear).click();
  await expect(total).toHaveAttribute('data-total', '13');
  await page.getByTestId(TID.showcase.min).fill('1000');
  await expect(total).not.toHaveAttribute('data-total', '13');
  await step(page, 'A price range: only lots whose current bid is at least R$ 1,000.00.', 'Faixa de preço: só lotes com lance atual de pelo menos R$ 1.000,00.', { at: 'top' });
  await page.getByTestId(TID.showcase.clear).click();
  await expect(total).toHaveAttribute('data-total', '13');
  await page.getByTestId(TID.showcase.within).selectOption('60');
  await expect(total).not.toHaveAttribute('data-total', '13');
  await step(page, '"Ends within": only auctions finishing in the next hour, perfect for last-minute bidding.', '"Termina em": só leilões que acabam na próxima hora, ideais para lances de última hora.', { at: 'top' });
  await page.getByTestId(TID.showcase.clear).click();
  await expect(total).toHaveAttribute('data-total', '13');

  // ---- open a lot as a visitor
  await cards.first().getByTestId(TID.lotCard.link).click();
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
  await step(page, 'Opening a lot as a visitor: everything is readable, the bid history shows pseudonyms, never names.', 'Abrindo um lote como visitante: tudo é legível e o histórico mostra pseudônimos, nunca nomes.');
  await expect(page.getByTestId(TID.room.connection)).toHaveAttribute('data-state', 'polling');
  await page.getByTestId(TID.auctions.bidSubmit).scrollIntoViewIfNeeded();
  await step(page, 'Bidding is for signed-in bidders: a visitor is invited to sign in. Visitors poll every 5 s and never load the live channel (BR-PERF-01).', 'Dar lances é para licitantes logados: o visitante é convidado a entrar. Visitantes consultam a cada 5 s e não usam o canal ao vivo (BR-PERF-01).', { at: 'top' });
  await step(page, 'End of the showcase tour.', 'Fim do tour pela vitrine.', { holdMs: 1_800 });
});
