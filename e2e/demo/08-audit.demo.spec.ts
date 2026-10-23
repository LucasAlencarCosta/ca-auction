import { clock, expect, MINUTE, person, step, test } from './kit';
import { ROUTES, TID } from '../support/selectors';
import { createLot, endLot, getLot, leaveRemaining, placeBid } from '../support/scenarios';

/** Flow 08 - UC18 public audit INTACT then TAMPERED, UC19 privacy. BR-AUD-01..08, BR-PRIV-03, BR-QA-10. */
test('08 public audit: intact, then tampered', async ({ page, db }) => {
  const seller = await person('auctioneer', 'Vintage Gallery');
  const a = await person('bidder', 'Marina Costa', 100_000);
  const b = await person('bidder', 'Rafael Lima', 100_000);
  let lot = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 10 * MINUTE });
  await placeBid(a, lot.id, 10_000);
  await placeBid(b, lot.id, 11_000);
  await leaveRemaining(clock, lot, 90_000);
  await placeBid(a, lot.id, 12_000); // inside the window: extension
  lot = await getLot(seller, lot.id);
  await leaveRemaining(clock, lot, 60_000);
  await placeBid(b, lot.id, 13_000); // another extension
  lot = await getLot(seller, lot.id);
  await endLot(clock, lot, seller);

  const seal = page.getByTestId(TID.audit.seal);
  await page.goto(ROUTES.lot(lot.id));
  await expect(page.getByTestId(TID.room.title)).toBeVisible();
  await step(page, 'Flow 08: audit. This lot is closed (4 bids, 2 anti-sniping extensions). Anyone can audit it, with no login.', 'Fluxo 08: auditoria. Este lote está encerrado (4 lances, 2 prorrogações). Qualquer pessoa pode auditá-lo, sem login.', { at: 'top' });
  await page.getByTestId(TID.layout.nav).scrollIntoViewIfNeeded();
  await page.goto(ROUTES.audit(lot.id));
  await expect(seal).toHaveAttribute('data-status', 'INTACT');
  await step(page, 'The seal says INTACT. Every time the page is opened the server recomputes the whole hash chain (BR-AUD-03); nothing is cached.', 'O selo diz ÍNTEGRO. A cada abertura o servidor recalcula toda a cadeia de hashes (BR-AUD-03); nada fica em cache.');
  await page.getByTestId(TID.audit.entryTable).scrollIntoViewIfNeeded();
  await expect(page.getByTestId(TID.audit.entryRow)).toHaveCount(7);
  await step(page, 'Seven entries: 4 bids, 2 extensions and the closing. Each links to the previous one by an HMAC hash with a secret that is not in the database (BR-AUD-01, BR-AUD-02).', 'Sete entradas: 4 lances, 2 prorrogações e o encerramento. Cada uma se liga à anterior por um hash HMAC com um segredo que não está no banco (BR-AUD-01, BR-AUD-02).');
  await step(page, 'Bidders appear only as pseudonyms: stable inside the lot, different across lots, never reversible to a person (BR-PRIV-03).', 'Licitantes aparecem só como pseudônimos: estáveis dentro do lote, diferentes entre lotes, nunca reversíveis a uma pessoa (BR-PRIV-03).');

  // ---- tamper directly in the database
  await seal.scrollIntoViewIfNeeded();
  await step(page, 'Now an attacker with database access raises the amount of bid #2 directly in SQL, without touching the audit table.', 'Agora um atacante com acesso ao banco altera o valor do lance nº 2 direto em SQL, sem tocar na tabela de auditoria.', { at: 'bottom' });
  await db.changeBidAmount(lot.id, 2, 99_000);
  await step(page, 'UPDATE bids SET "amountCents" = 99000 WHERE seq = 2   (the page is reloaded next)', 'UPDATE bids SET "amountCents" = 99000 WHERE seq = 2   (a página é recarregada em seguida)', { holdMs: 2_600 });
  await page.reload();
  await expect(seal).toHaveAttribute('data-status', 'TAMPERED');
  await expect(seal).toHaveAttribute('data-first-broken-seq', '2');
  await step(page, 'TAMPERED. The seal turns red and states the first broken entry: #2. Everything from there on cannot be trusted (BR-AUD-05).', 'ADULTERADO. O selo fica vermelho e informa a primeira entrada quebrada: nº 2. Tudo dali em diante não é confiável (BR-AUD-05).');
  await page.getByTestId(TID.audit.firstBroken).scrollIntoViewIfNeeded();
  await step(page, 'The bids table disagrees with the signed chain: the forged value cannot be hidden, because the attacker cannot compute a valid hash.', 'A tabela de lances discorda da cadeia assinada: o valor forjado não se esconde, pois o atacante não consegue calcular um hash válido.');

  // ---- in Portuguese
  await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await seal.scrollIntoViewIfNeeded();
  await step(page, 'The same verdict in Portuguese: the page and the messages follow the language.', 'O mesmo veredito em português: a página e as mensagens seguem o idioma.', { at: 'bottom' });
  await page.getByTestId(TID.audit.entryTable).scrollIntoViewIfNeeded();
  await step(page, 'Entries with a broken link are flagged one by one.', 'As entradas com elo quebrado são sinalizadas uma a uma.', { at: 'bottom' });
  await page.getByTestId(`${TID.layout.languageButtonPrefix}en`).click();
  await step(page, 'End of the audit flow. The seeded demo lets you try other tampering: deleting, inserting or reordering entries.', 'Fim do fluxo de auditoria. A base de demo permite testar outras adulterações: apagar, inserir ou reordenar entradas.', { holdMs: 2_500 });
});
