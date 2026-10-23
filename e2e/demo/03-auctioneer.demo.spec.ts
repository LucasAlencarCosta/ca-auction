import { expect, localParts, MINUTE, person, signInContext, step, test } from './kit';
import { ROUTES, TID } from '../support/selectors';

/** Flow 03 - UC06 item search, UC07 create lot (start now + scheduled), UC09 seller panel. BR-LOT-01..04, BR-LOT-09, BR-LOT-10, BR-EXT-01..03. */
test('03 auctioneer: search items, create lots, review, publish, panel', async ({ page, context }) => {
  const seller = await person('auctioneer', 'Vintage Gallery');
  await signInContext(context, seller);

  const searchAndChoose = async (query: string) => {
    await page.getByTestId(TID.catalog.searchInput).fill(query);
    const first = page.getByTestId(TID.catalog.itemCard).first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    return first;
  };

  await page.goto(ROUTES.seller);
  await expect(page.getByTestId(TID.page.sellerPanel)).toBeVisible();
  await step(page, 'Flow 03: the auctioneer. The seller panel starts empty. Lots are built from real collectible cards.', 'Fluxo 03: o leiloeiro. O painel começa vazio. Os lotes são feitos de cartas colecionáveis reais.');
  await page.getByTestId(TID.seller.emptyCreate).click();

  // ---- step 1: search
  await expect(page.getByTestId(TID.catalog.idle)).toBeVisible();
  await step(page, 'Step 1 of 3: search the external catalog (Scryfall). Results are normalised: image, set, rarity, type, artist.', 'Passo 1 de 3: busca no catálogo externo (Scryfall). Os resultados são normalizados: imagem, coleção, raridade, tipo, artista.');
  const first = await searchAndChoose('Mana Vault');
  await step(page, 'Typing pauses are debounced, and every viewed item is cached so a lot never depends on the provider again.', 'A digitação é debounced e cada item visto fica em cache: o lote nunca mais depende do provedor.');
  await first.getByTestId(TID.catalog.itemChoose).click();

  // ---- step 2: conditions (start now)
  await expect(page.getByTestId(TID.newLot.form)).toBeVisible();
  await step(page, 'Step 2: conditions. Starting bid and minimum increment, in reais.', 'Passo 2: condições. Lance inicial e incremento mínimo, em reais.');
  await page.getByTestId(TID.newLot.startingBid).fill('250.00');
  await page.getByTestId(TID.newLot.minIncrement).fill('25.00');
  await page.getByTestId(TID.newLot.startNow).click();
  await page.getByTestId(TID.newLot.description).fill('Vintage Masters printing, near mint, kept in a binder.');
  await step(page, 'Start now: the lot opens right after publishing. Times always show their time zone (BR-LOT-04).', 'Começar agora: o lote abre logo após publicar. Os horários sempre mostram o fuso (BR-LOT-04).');
  await page.getByTestId(TID.newLot.submit).click();

  // ---- step 3: review
  await expect(page.getByTestId(TID.review.summary)).toBeVisible();
  await expect(page.getByTestId(TID.review.warning)).toBeVisible();
  await step(page, 'Step 3: review. The warning is clear: once published, a lot cannot be edited, only cancelled while it has no bids (BR-LOT-09).', 'Passo 3: revisão. O aviso é claro: depois de publicado, o lote não pode ser editado, só cancelado enquanto não tiver lances (BR-LOT-09).');
  await page.getByTestId(TID.review.publish).click();
  await expect(page).toHaveURL(ROUTES.seller);
  await expect(page.getByTestId(TID.toast)).toBeVisible();
  await step(page, 'Published. The lot is live in the panel and in the public showcase.', 'Publicado. O lote está ao vivo no painel e na vitrine pública.');

  // ---- scheduled lot
  await page.getByTestId(TID.seller.newLot).click();
  const second = await searchAndChoose('Cursed Scroll');
  await step(page, 'A second lot, this time scheduled for later.', 'Um segundo lote, agora agendado para depois.', { holdMs: 1_500 });
  await second.getByTestId(TID.catalog.itemChoose).click();
  await expect(page.getByTestId(TID.newLot.form)).toBeVisible();
  await page.getByTestId(TID.newLot.startingBid).fill('90.00');
  await page.getByTestId(TID.newLot.minIncrement).fill('10.00');
  await page.getByTestId(TID.newLot.startScheduled).click();
  const now = Date.now();
  const s = await localParts(page, now + 90 * MINUTE);
  const e = await localParts(page, now + 270 * MINUTE);
  await page.getByTestId(TID.newLot.startDate).fill(s.date);
  await page.getByTestId(TID.newLot.startTime).fill(s.time);
  await page.getByTestId(TID.newLot.endDate).fill(e.date);
  await page.getByTestId(TID.newLot.endTime).fill(e.time);
  await step(page, 'Scheduled start and end. The server enforces the minimum and maximum duration (BR-LOT-03).', 'Início e fim agendados. O servidor impõe a duração mínima e máxima (BR-LOT-03).');
  await page.getByTestId(TID.newLot.submit).click();
  await expect(page.getByTestId(TID.review.summary)).toBeVisible();
  await step(page, 'Review again, then publish.', 'Revisão de novo, e então publicar.', { holdMs: 1_800 });
  await page.getByTestId(TID.review.publish).click();
  await expect(page).toHaveURL(ROUTES.seller);

  // ---- panel
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(2);
  await step(page, 'Seller panel: totals by state, and every lot with its status and bid count.', 'Painel do vendedor: totais por estado e cada lote com seu status e número de lances.', { at: 'top' });
  await page.getByTestId(`${TID.seller.tabPrefix}scheduled`).click();
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(1);
  await step(page, 'The Scheduled tab shows when the lot opens; it can still be cancelled while it has no bids.', 'A aba Agendados mostra quando o lote abre; ainda pode ser cancelado enquanto não tiver lances.', { at: 'top' });
  await page.getByTestId(`${TID.seller.tabPrefix}live`).click();
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(1);
  await step(page, 'The live lot: bids 0, cancellable. A card can only be in one active lot at a time (BR-LOT-10).', 'O lote ao vivo: 0 lances, cancelável. Uma carta só pode estar em um lote ativo por vez (BR-LOT-10).', { at: 'top' });
  await step(page, 'End of the auctioneer flow.', 'Fim do fluxo do leiloeiro.', { holdMs: 1_800 });
});
