import { expect, step, test } from './kit';
import { ROUTES, TID } from '../support/selectors';

/** Flow 01 - UC01 sign-up, UC02 sign-in/out, UC03 menus per role, UC25 dark mode, UC28 language. BR-USER-01..04, BR-RBAC-04, BR-SEC-09. */
test('01 sign-up, sign-in, language and dark mode', async ({ page }) => {
  const stamp = Date.now().toString(36);
  const nav = (name: string) => page.getByTestId(`${TID.layout.navPrefix}${name}`);

  await page.goto(ROUTES.home);
  await expect(page.getByTestId(TID.page.home)).toBeVisible();
  await step(page, 'Flow 01: accounts. A visitor can browse, but bidding needs an account.', 'Fluxo 01: contas. Visitantes navegam, mas dar lances exige uma conta.');

  // ---- sign-up as bidder, with a client-side refusal first
  await page.getByTestId(TID.layout.signUp).click();
  await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).waitFor();
  await step(page, 'Sign-up: the public role is chosen here (bidder or auctioneer), and it never changes later.', 'Cadastro: o papel público (licitante ou leiloeiro) é escolhido aqui e não muda depois.');
  await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).click();
  await page.getByTestId(TID.auth.registerName).fill('Marina Costa');
  await page.getByTestId(TID.auth.registerEmail).fill(`marina-${stamp}@example.test`);
  await page.getByTestId(TID.auth.registerPassword).fill('123');
  await page.getByTestId(TID.auth.registerSubmit).click();
  await expect(page.locator('.field').getByRole('alert').first()).toBeVisible();
  await step(page, 'A too-short password is refused with a clear message (BR-USER-04).', 'Senha curta demais é recusada com mensagem clara (BR-USER-04).');
  await page.getByTestId(TID.auth.registerPassword).fill('secure-pass-1');
  await page.getByTestId(TID.auth.registerSubmit).click();
  await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Marina Costa');
  await step(page, 'Account created and signed in. A bidder sees Auctions, My bids and Wallet, but no seller area.', 'Conta criada e sessão aberta. O licitante vê Leilões, Meus lances e Carteira, sem área de vendedor.');
  await expect(nav('wallet')).toBeVisible();
  await expect(nav('seller')).toHaveCount(0);

  // ---- sign-out, wrong password, right password
  await page.getByTestId(TID.layout.userMenu).click();
  await page.getByTestId(TID.layout.signOut).click();
  await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
  await step(page, 'Signed out. Now a wrong password: one generic message, it never says which part was wrong (BR-SEC-09).', 'Saída feita. Senha errada: uma mensagem genérica, sem revelar qual campo falhou (BR-SEC-09).');
  await page.getByTestId(TID.layout.signIn).click();
  await page.getByTestId(TID.auth.loginForm).waitFor();
  await page.getByTestId(TID.auth.loginEmail).fill(`marina-${stamp}@example.test`);
  await page.getByTestId(TID.auth.loginPassword).fill('wrong-password');
  await page.getByTestId(TID.auth.loginSubmit).click();
  await expect(page.getByTestId(TID.auth.formError)).toBeVisible();
  await step(page, 'Incorrect email or password.', 'E-mail ou senha incorretos.', { holdMs: 2_200 });
  await page.getByTestId(TID.auth.loginPassword).fill('secure-pass-1');
  await page.getByTestId(TID.auth.loginSubmit).click();
  await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Marina Costa');
  await step(page, 'The right password signs in again. The session is a 7-day cookie and survives a reload.', 'Com a senha certa, entra de novo. A sessão é um cookie de 7 dias e sobrevive ao recarregar.');
  await page.reload();
  await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Marina Costa');

  // ---- auctioneer sign-up
  await page.getByTestId(TID.layout.userMenu).click();
  await page.getByTestId(TID.layout.signOut).click();
  await page.getByTestId(TID.layout.signUp).click();
  await page.getByTestId(`${TID.auth.registerRolePrefix}auctioneer`).waitFor();
  await step(page, 'Second role: signing up as an auctioneer (the one who publishes lots).', 'Segundo papel: cadastro como leiloeiro (quem publica lotes).');
  await page.getByTestId(`${TID.auth.registerRolePrefix}auctioneer`).click();
  await page.getByTestId(TID.auth.registerName).fill('Vintage Gallery');
  await page.getByTestId(TID.auth.registerEmail).fill(`gallery-${stamp}@example.test`);
  await page.getByTestId(TID.auth.registerPassword).fill('secure-pass-1');
  await page.getByTestId(TID.auth.registerSubmit).click();
  await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Vintage Gallery');
  await expect(nav('seller')).toBeVisible();
  await expect(nav('wallet')).toHaveCount(0);
  await step(page, 'The menu follows the permissions of the role: the auctioneer gets the seller panel and New lot, but no wallet.', 'O menu segue as permissões do papel: o leiloeiro tem painel e Novo lote, mas não tem carteira.');

  // ---- language and theme
  await step(page, 'The whole interface is bilingual. Switching to Portuguese.', 'Toda a interface é bilíngue. Mudando para português.', { holdMs: 1_200 });
  await page.getByTestId(`${TID.layout.languageButtonPrefix}pt-BR`).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await page.getByTestId(`${TID.layout.navPrefix}auctions`).click();
  await expect(page.getByTestId(TID.page.showcase)).toBeVisible();
  await step(page, 'Every label, date and amount follows the language (the choice is remembered). The API itself only speaks English.', 'Rótulos, datas e valores seguem o idioma (a escolha é lembrada). A API só fala inglês.');
  await page.getByTestId(TID.layout.themeToggle).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await step(page, 'Optional dark mode, also remembered.', 'Modo escuro opcional, também lembrado.');
  await page.getByTestId(`${TID.layout.languageButtonPrefix}en`).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await step(page, 'Back to English. Demo of accounts, languages and theme complete.', 'De volta ao inglês. Fim da demonstração de contas, idiomas e tema.', { holdMs: 2_500 });
});
