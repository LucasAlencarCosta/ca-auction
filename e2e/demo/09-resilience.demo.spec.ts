import { API } from '@leiloes/shared';
import { CARD_POOL } from '../support/cards';
import { catalog, clock, expect, HOUR, jumpTo, MINUTE, person, signInContext, step, test } from './kit';
import { ROUTES, TID } from '../support/selectors';
import { createLot, endLot, placeBid } from '../support/scenarios';

/** Flow 09 - UC20 resilience to the external API. BR-EXT-01..04, BR-AUD-08, BR-LOT-01. The external catalog is simulated as DOWN (test mode). */
test('09 resilience: external API down', async ({ page, context, db }) => {
  const seller = await person('auctioneer', 'Vintage Gallery');
  const a = await person('bidder', 'Marina Costa', 100_000);
  const b = await person('bidder', 'Rafael Lima', 100_000);
  const ended = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 10 * MINUTE });
  await placeBid(a, ended.id, 10_000);
  await placeBid(b, ended.id, 12_000);
  await endLot(clock, ended, seller);
  const live = await createLot({ seller, clock, startingBidCents: 20_000, minIncrementCents: 1_000, durationMs: 3 * HOUR });
  const receipt = await db.receipt(ended.id);
  const busy = new Set((await db.query<{ sourceItemId: string }>('SELECT "sourceItemId" FROM lots')).map((r) => r.sourceItemId));
  const free = CARD_POOL.filter((c) => !busy.has(c.id) && !c.name.includes('"') && !c.name.includes(','));
  const recent = free[0];
  const never = free[1];
  // `recent` was viewed before (it is in the cache of viewed items); `never` was not
  const viewed = await seller.api.get(API.catalogItem('scryfall', recent.id));
  expect(viewed.ok).toBe(true);
  await db.query(`UPDATE catalog_item_cache SET "fetchedAt" = (now() AT TIME ZONE 'UTC') WHERE "sourceId" = $1`, [recent.id]);
  await db.query('DELETE FROM catalog_item_cache WHERE "sourceId" = $1', [never.id]);
  await jumpTo(context, await clock.now()); // keeps the browser read pass fresh after the clock jump of the setup
  await signInContext(context, seller);

  // ---- normal: the search works
  await page.goto(ROUTES.sellerItems);
  await expect(page.getByTestId(TID.catalog.idle)).toBeVisible();
  await page.getByTestId(TID.catalog.searchInput).fill(never.name);
  await expect(page.getByTestId(TID.catalog.itemCard).first()).toBeVisible({ timeout: 20_000 });
  await step(page, 'Flow 09: resilience. Normally the item search reaches the external catalog (Scryfall) and returns cards.', 'Fluxo 09: resiliência. Normalmente a busca de itens consulta o catálogo externo (Scryfall) e devolve cartas.', { at: 'top' });
  await catalog.setMode('down');
  await step(page, 'Now the external API is DOWN (simulated in test mode). What still works?', 'Agora a API externa está FORA do ar (simulada no modo de teste). O que continua funcionando?', { at: 'top' });

  // ---- showcase, room, audit, receipt
  await page.goto(`${ROUTES.showcase}?area=live`);
  await expect(page.getByTestId(TID.lotCard.card).first()).toBeVisible();
  await step(page, 'The showcase works: every lot keeps its own full copy of the item (title, image address, attributes), BR-LOT-01.', 'A vitrine funciona: cada lote guarda a própria cópia completa do item (título, endereço da imagem, atributos), BR-LOT-01.', { at: 'top' });
  await page.goto(ROUTES.lot(live.id));
  await expect(page.getByTestId(TID.room.title)).toHaveText(live.title);
  await step(page, 'The live room works too: price, timer, history and the item copy come from the lot itself.', 'A sala ao vivo também funciona: preço, cronômetro, histórico e a cópia do item vêm do próprio lote.', { at: 'top' });
  await page.goto(ROUTES.audit(ended.id));
  await expect(page.getByTestId(TID.audit.seal)).toHaveAttribute('data-status', 'INTACT');
  await step(page, 'The public audit still verifies the chain: it uses only data stored in the lot (BR-AUD-08). INTACT.', 'A auditoria pública ainda verifica a cadeia: usa só dados guardados no lote (BR-AUD-08). ÍNTEGRO.', { at: 'top' });
  await page.goto(ROUTES.receipt(receipt!.code));
  await expect(page.getByTestId(TID.receipt.card)).toBeVisible();
  await step(page, 'The receipt works, with the item title and amount frozen at settlement (BR-EXT-02).', 'O comprovante funciona, com título e valor congelados na liquidação (BR-EXT-02).', { at: 'bottom' });

  // ---- item search degrades
  await page.goto(ROUTES.sellerItems);
  await page.getByTestId(TID.catalog.searchInput).fill(never.name);
  await expect(page.getByTestId(TID.catalog.unavailable)).toBeVisible();
  await step(page, 'Only the item search degrades: a clear message says the catalog is unavailable and the rest keeps working (BR-EXT-03).', 'Só a busca de itens degrada: uma mensagem clara diz que o catálogo está indisponível e o resto segue funcionando (BR-EXT-03).', { at: 'bottom' });
  const cached = page.getByTestId(TID.catalog.recent).locator(`[data-source-id="${recent.id}"]`);
  await expect(cached).toBeVisible();
  await cached.scrollIntoViewIfNeeded();
  await step(page, 'Recently viewed items are offered from the local cache, marked as coming from a previous visit.', 'Itens vistos recentemente são oferecidos pelo cache local, marcados como vindos de uma consulta anterior.', { at: 'top' });
  await cached.getByTestId(TID.catalog.itemChoose).click();
  await expect(page.getByTestId(TID.newLot.form)).toBeVisible();
  await page.getByTestId(TID.newLot.startingBid).fill('120.00');
  await page.getByTestId(TID.newLot.minIncrement).fill('10.00');
  await page.getByTestId(TID.newLot.submit).click();
  await expect(page.getByTestId(TID.review.summary)).toBeVisible();
  await step(page, 'A recent item can still become a lot, built from the cached copy.', 'Um item recente ainda pode virar lote, montado a partir da cópia em cache.', { at: 'bottom' });
  await page.getByTestId(TID.review.publish).click();
  await expect(page).toHaveURL(ROUTES.seller);
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(3);
  await step(page, 'Published while the provider is down. When the catalog returns, the search simply works again. End of the resilience flow.', 'Publicado com o provedor fora do ar. Quando o catálogo voltar, a busca simplesmente volta a funcionar. Fim do fluxo de resiliência.', { at: 'top' });
});
