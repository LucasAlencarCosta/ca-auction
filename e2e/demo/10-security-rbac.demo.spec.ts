import { TURNSTILE_HEADER, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { clock, expect, person, step, test } from './kit';
import { ROUTES, TID, TURNSTILE_VISIBLE_IFRAME } from '../support/selectors';
import { createLot, placeBid } from '../support/scenarios';

/** Flow 10 - UC27 invisible Turnstile, UC03 role access (RBAC), UC08 cancel lot, UC23 cancel with bids. BR-SEC-01..09, BR-RBAC-01..08, BR-USER-03, BR-LOT-06..08, BR-LOT-11. */
test('10 security, RBAC and cancel rules', async ({ page, context }) => {
  const stamp = Date.now().toString(36);
  const seller = await person('auctioneer', 'Vintage Gallery');
  const bidder = await person('bidder', 'Marina Costa', 200_000);
  const free = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 3 * 60 * 60_000 });
  const withBids = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 3 * 60 * 60_000 });
  const racing = await createLot({ seller, clock, startingBidCents: 10_000, minIncrementCents: 1_000, durationMs: 3 * 60 * 60_000 });
  await placeBid(bidder, withBids.id, 10_000);

  const writes: { path: string; token?: string }[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/') && r.method() !== 'GET') writes.push({ path: `${r.method()} ${u.pathname}`, token: r.headers()[TURNSTILE_HEADER] });
  });

  // ---- invisible Turnstile
  await page.goto(ROUTES.home);
  await expect(page.getByTestId(TID.page.home)).toBeVisible();
  await expect(page.locator(TURNSTILE_VISIBLE_IFRAME)).toHaveCount(0);
  await step(page, 'Flow 10: security and access. Cloudflare Turnstile protects every route, and it is invisible: no checkbox, no puzzle, no widget (BR-SEC-02).', 'Fluxo 10: segurança e acesso. O Cloudflare Turnstile protege todas as rotas e é invisível: sem caixa, sem quebra-cabeça, sem widget (BR-SEC-02).');
  await expect.poll(async () => (await context.cookies()).some((c) => c.name === TURNSTILE_PASS_COOKIE)).toBe(true);
  const pass = (await context.cookies()).find((c) => c.name === TURNSTILE_PASS_COOKIE)!;
  const ttl = Math.round(pass.expires - Date.now() / 1000);
  await step(page, `Reads: the browser got a read pass in the background, the "${TURNSTILE_PASS_COOKIE}" cookie (HttpOnly = ${pass.httpOnly}, valid ${ttl} s, renewed automatically) (BR-SEC-05).`, `Leituras: o navegador obteve em segundo plano um passe de leitura, o cookie "${TURNSTILE_PASS_COOKIE}" (HttpOnly = ${pass.httpOnly}, válido por ${ttl} s, renovado sozinho) (BR-SEC-05).`);

  // ---- visitor on a restricted page, then sign up
  await page.goto(ROUTES.wallet);
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fwallet$/);
  await step(page, 'A visitor opening the wallet is sent to sign-in and returns to it afterwards (?next=), BR-USER-03.', 'Um visitante que abre a carteira é enviado ao login e volta a ela depois (?next=), BR-USER-03.');
  await page.getByTestId(TID.auth.switchLink).click();
  await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).waitFor();
  await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).click();
  await page.getByTestId(TID.auth.registerName).fill('Carlos Souza');
  await page.getByTestId(TID.auth.registerEmail).fill(`carlos-${stamp}@example.test`);
  await page.getByTestId(TID.auth.registerPassword).fill('secure-pass-1');
  await page.getByTestId(TID.auth.registerSubmit).click();
  await expect(page).toHaveURL(ROUTES.wallet);
  const register = writes.find((w) => w.path.endsWith('/auth/register'));
  expect(register?.token).toBeTruthy();
  await step(page, `Writes: the sign-up POST carried the header ${TURNSTILE_HEADER}: ${register?.token} (a fresh token for every write, verified server-side) (BR-SEC-03).`, `Escritas: o POST do cadastro levou o cabeçalho ${TURNSTILE_HEADER}: ${register?.token} (um token novo a cada escrita, validado no servidor) (BR-SEC-03).`, { holdMs: 5_000 });
  await step(page, 'Sign-up done and sent back to the wallet. Dev and E2E use Cloudflare test keys, so the token is a fixed dummy value.', 'Cadastro concluído e enviado de volta à carteira. Dev e E2E usam as chaves de teste da Cloudflare, por isso o token é um valor fixo.');

  // ---- bidder on seller pages
  await page.goto(ROUTES.seller);
  await expect(page.getByTestId(TID.page.forbidden)).toBeVisible();
  await step(page, 'RBAC: a bidder opening the seller panel gets a clear "forbidden" page, not a silent redirect (BR-RBAC-06).', 'RBAC: um licitante que abre o painel do vendedor vê uma página clara de "proibido", sem redirecionamento silencioso (BR-RBAC-06).');
  await page.goto(ROUTES.newLot);
  await expect(page.getByTestId(TID.page.forbidden)).toBeVisible();
  await step(page, 'Same for creating lots. The server re-checks every permission on every request (BR-RBAC-07), the menu is just a convenience.', 'O mesmo vale para criar lotes. O servidor reconfere toda permissão em cada requisição (BR-RBAC-07); o menu é só conveniência.');
  await page.getByTestId(TID.layout.userMenu).click();
  await page.getByTestId(TID.layout.signOut).click();
  await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();

  // ---- auctioneer
  await page.goto(`${ROUTES.login}?next=${encodeURIComponent(ROUTES.wallet)}`);
  await page.getByTestId(TID.auth.loginForm).waitFor();
  await page.getByTestId(TID.auth.loginEmail).fill(seller.email);
  await page.getByTestId(TID.auth.loginPassword).fill(seller.password);
  await page.getByTestId(TID.auth.loginSubmit).click();
  await expect(page.getByTestId(TID.page.forbidden)).toBeVisible();
  await step(page, 'The other direction: an auctioneer cannot open the wallet (no deposits, no bids for sellers).', 'O caminho inverso: um leiloeiro não abre a carteira (vendedores não depositam nem dão lances).');
  await page.goto(ROUTES.seller);
  await expect(page.getByTestId(TID.page.sellerPanel)).toBeVisible();
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(3);

  // ---- cancel rules
  const row = (id: string) => page.getByTestId(TID.seller.row).filter({ has: page.locator(`a[href="/lots/${id}"]`) });
  await step(page, 'Cancel rules. This panel has 3 live lots: one with no bids, one with a bid, and one about to receive a bid.', 'Regras de cancelamento. O painel tem 3 lotes ao vivo: um sem lances, um com lance e um prestes a receber lance.', { at: 'top' });
  await expect(row(withBids.id).getByTestId(TID.seller.cancel)).toBeDisabled();
  await row(withBids.id).scrollIntoViewIfNeeded();
  await step(page, 'A lot that already has bids cannot be cancelled: the button is disabled and says why (BR-LOT-07). The API refuses it too (LOT_CANCEL_HAS_BIDS).', 'Um lote que já tem lances não pode ser cancelado: o botão fica desabilitado e diz o motivo (BR-LOT-07). A API também recusa (LOT_CANCEL_HAS_BIDS).', { at: 'top' });
  await row(free.id).getByTestId(TID.seller.cancel).click();
  await expect(page.getByTestId(TID.seller.cancelDialog)).toBeVisible();
  await step(page, 'A lot with no bids can be cancelled, after a confirmation.', 'Um lote sem lances pode ser cancelado, após uma confirmação.', { at: 'top' });
  await page.getByTestId(TID.seller.cancelConfirm).click();
  await expect(page.getByTestId(TID.toast)).toBeVisible();
  await page.getByTestId(`${TID.seller.tabPrefix}cancelled`).click();
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(1);
  await step(page, 'Cancelled: it moves to the Cancelled tab and disappears from the public showcase (BR-LOT-06).', 'Cancelado: vai para a aba Cancelados e some da vitrine pública (BR-LOT-06).', { at: 'top' });
  await page.getByTestId(`${TID.seller.tabPrefix}live`).click();
  await expect(page.getByTestId(TID.seller.row)).toHaveCount(2);

  // ---- race: a bid arrives while the dialog is open
  await row(racing.id).getByTestId(TID.seller.cancel).click();
  await expect(page.getByTestId(TID.seller.cancelDialog)).toBeVisible();
  await step(page, 'Race: the confirmation is open on the third lot, and at that very moment a bidder places a bid.', 'Corrida: a confirmação está aberta no terceiro lote e, nesse instante, um licitante dá um lance.', { at: 'top', holdMs: 1_800 });
  await placeBid(bidder, racing.id, 10_000);
  await page.getByTestId(TID.seller.cancelConfirm).click();
  await expect(page.getByTestId(TID.seller.cancelError)).toBeVisible();
  await step(page, 'The first bid wins the race: the cancellation is refused with a clear message and the panel refreshes (BR-LOT-11). Nothing was lost.', 'O primeiro lance vence a corrida: o cancelamento é recusado com mensagem clara e o painel atualiza (BR-LOT-11). Nada se perdeu.', { at: 'bottom' });
  await step(page, 'End of the security and access flow.', 'Fim do fluxo de segurança e acesso.', { holdMs: 1_800 });
});
