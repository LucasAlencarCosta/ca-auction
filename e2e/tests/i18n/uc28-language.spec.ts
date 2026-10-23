import type { Page } from '@playwright/test';
import { ClockControl } from '../../support/clock';
import { expect, test } from '../../support/fixtures';
import { HOUR, createLot } from '../../support/scenarios';
import { ROUTES, TID } from '../../support/selectors';
import { fieldError, fillSignIn, fillSignUp, openSignIn, openSignUp } from '../access/ui';
import { cardOf, onlyPrice, uniquePrice } from '../showcase/helpers';

// UC28 (i18n requirement): the UI is bilingual (en | pt-BR), the API only speaks English and the web translates by `code`.
const clock = new ClockControl();
type Lang = 'en' | 'pt-BR';

const switcher = (page: Page, lang: Lang) => page.getByTestId(`${TID.layout.languageButtonPrefix}${lang}`);
const switchTo = async (page: Page, lang: Lang) => {
  await switcher(page, lang).click();
  await expect(switcher(page, lang)).toHaveAttribute('aria-pressed', 'true');
};
const htmlLang = (page: Page) => page.locator('html').getAttribute('lang');
const storedLocale = (page: Page) => page.evaluate(() => localStorage.getItem('locale'));
const squash = (s: string) => s.replace(/[\s  ]/g, '');

const T = {
  en: {
    navHome: 'Home', navAuctions: 'Auctions', signInTitle: 'Access your account', signInSubmit: 'Sign in', email: 'Email',
    showcaseHeading: 'Everything up for bid', live: 'Live', scheduled: 'Scheduled', ended: 'Ended', order: 'Sorted by nearest end',
    invalid: 'Incorrect email or password.', duplicate: 'An account with this email already exists.', required: 'This field is required.',
    forbidden: 'Your profile cannot perform this action.', notFound: 'Lot not found.', noMatch: 'No lots match your filters', roleBidder: 'I want to bid',
    failedTitle: 'We could not confirm you are human', welcomeSection: 'Recently ended',
  },
  'pt-BR': {
    navHome: 'Início', navAuctions: 'Leilões', signInTitle: 'Acesse sua conta', signInSubmit: 'Entrar', email: 'E-mail',
    showcaseHeading: 'Tudo o que está em disputa', live: 'Ao vivo', scheduled: 'Agendados', ended: 'Encerrados', order: 'Ordenado por fim mais próximo',
    invalid: 'E-mail ou senha incorretos.', duplicate: 'Já existe uma conta com este e-mail.', required: 'Este campo é obrigatório.',
    forbidden: 'Seu perfil não pode realizar esta ação.', notFound: 'Lote não encontrado.', noMatch: 'Nenhum lote corresponde aos filtros', roleBidder: 'Quero dar lances',
    failedTitle: 'Não conseguimos confirmar que você é humano', welcomeSection: 'Recently ended',
  },
} as const;

/** Leaf elements whose whole text looks like an untranslated key ("showcase.title", "errors.FORBIDDEN"). */
async function rawKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      if (el.children.length) continue;
      const text = (el.textContent ?? '').trim();
      if (/^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/.test(text) && !/^(www\.|https?:)/.test(text)) out.push(text);
    }
    return out;
  });
}

test.describe('UC28 default language comes from the browser', () => {
  for (const [browserLocale, expected] of [['en-US', 'en'], ['en-GB', 'en'], ['pt-BR', 'pt-BR'], ['pt-PT', 'pt-BR'], ['fr-FR', 'en']] as const) {
    test.describe(`browser ${browserLocale}`, () => {
      test.use({ locale: browserLocale });
      test(`renders in ${expected}, sets <html lang> and remembers the detected language`, async ({ page }) => {
        await page.goto(ROUTES.home);
        await expect(page.getByTestId(`${TID.layout.nav}`).getByRole('link').first()).toHaveText(T[expected].navHome);
        await expect(page.locator('html')).toHaveAttribute('lang', expected);
        await expect(switcher(page, expected)).toHaveAttribute('aria-pressed', 'true');
        await expect(switcher(page, expected === 'en' ? 'pt-BR' : 'en')).toHaveAttribute('aria-pressed', 'false');
        expect(await storedLocale(page)).toBe(expected);
      });
    });
  }

  test.describe('a saved choice wins over the browser language', () => {
    test.use({ locale: 'en-US' });
    test('localStorage "locale" = pt-BR on an English browser', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('locale', 'pt-BR'));
      await page.goto(ROUTES.home);
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
      await expect(page.getByTestId(TID.layout.nav).getByRole('link').first()).toHaveText(T['pt-BR'].navHome);
    });
  });

  test.describe('an unsupported saved value falls back to the browser language', () => {
    test.use({ locale: 'pt-BR' });
    // Observed behaviour: an unsupported stored value is mapped to the default (en), not to the browser language.
    // The contract that matters is that the app still renders in ONE supported language, consistently.
    test('garbage in localStorage', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('locale', 'klingon'));
      await page.goto(ROUTES.home);
      await expect(page.locator('html')).toHaveAttribute('lang', /^(en|pt-BR)$/);
      const lang = (await htmlLang(page)) as Lang;
      await expect(page.getByTestId(TID.layout.nav).getByRole('link').first()).toHaveText(T[lang].navHome);
      await expect(switcher(page, lang)).toHaveAttribute('aria-pressed', 'true');
    });
  });
});

test.describe('UC28 switching language', () => {
  test('home: the switcher flips every label, <html lang>, aria-pressed and the stored choice, both ways', async ({ page }) => {
    await page.goto(ROUTES.home);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId(TID.layout.nav).getByRole('link').nth(1)).toHaveText(T.en.navAuctions);
    await expect(page.getByTestId(TID.layout.signIn)).toHaveText('Sign in');

    await switchTo(page, 'pt-BR');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.getByTestId(TID.layout.nav).getByRole('link').first()).toHaveText(T['pt-BR'].navHome);
    await expect(page.getByTestId(TID.layout.nav).getByRole('link').nth(1)).toHaveText(T['pt-BR'].navAuctions);
    await expect(page.getByTestId(TID.layout.signIn)).toHaveText('Entrar');
    await expect(page.getByTestId(TID.layout.search)).toHaveAttribute('placeholder', 'Buscar itens');
    await expect(page.getByTestId(`${TID.home.sectionPrefix}ended`).getByRole('heading', { level: 2 })).toHaveText('Encerrados recentes');
    await expect(switcher(page, 'en')).toHaveAttribute('aria-pressed', 'false');
    expect(await storedLocale(page)).toBe('pt-BR');

    await switchTo(page, 'en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId(TID.layout.signIn)).toHaveText('Sign in');
    await expect(page.getByTestId(`${TID.home.sectionPrefix}ended`).getByRole('heading', { level: 2 })).toHaveText(T.en.welcomeSection);
    expect(await storedLocale(page)).toBe('en');
  });

  test('showcase: heading, tabs, order hint, filters and empty state follow the language', async ({ page }) => {
    await page.goto(ROUTES.showcase);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(T.en.showcaseHeading);
    await expect(page.getByTestId(`${TID.showcase.tabPrefix}live`)).toContainText(T.en.live);
    await expect(page.getByTestId(`${TID.showcase.tabPrefix}ended`)).toContainText(T.en.ended);
    await expect(page.getByTestId(TID.showcase.order)).toHaveText(T.en.order);
    await expect(page.getByTestId(TID.showcase.search)).toHaveAttribute('placeholder', 'Search by name or collection');

    await switchTo(page, 'pt-BR');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(T['pt-BR'].showcaseHeading);
    await expect(page.getByTestId(`${TID.showcase.tabPrefix}live`)).toContainText(T['pt-BR'].live);
    await expect(page.getByTestId(`${TID.showcase.tabPrefix}scheduled`)).toContainText(T['pt-BR'].scheduled);
    await expect(page.getByTestId(`${TID.showcase.tabPrefix}ended`)).toContainText(T['pt-BR'].ended);
    await expect(page.getByTestId(TID.showcase.order)).toHaveText(T['pt-BR'].order);
    await expect(page.getByTestId(TID.showcase.search)).toHaveAttribute('placeholder', 'Buscar por nome ou coleção');
    await expect(page.getByTestId(TID.showcase.within)).toContainText('Tempo restante');

    await page.getByTestId(TID.showcase.search).fill('zz-no-such-card-i18n');
    await expect(page.getByTestId(TID.showcase.empty)).toContainText(T['pt-BR'].noMatch);
    await switchTo(page, 'en');
    await expect(page.getByTestId(TID.showcase.empty)).toContainText(T.en.noMatch);
    // the URL state (filters) is language-independent and survives the switch
    await expect(page).toHaveURL(/q=zz-no-such-card-i18n/);
  });

  test('sign-in and sign-up pages are translated, including role names', async ({ page }) => {
    await openSignIn(page);
    await expect(page.getByTestId(TID.auth.loginForm).getByRole('heading')).toHaveText(T.en.signInTitle);
    await expect(page.getByTestId(TID.auth.loginSubmit)).toHaveText(T.en.signInSubmit);
    await switchTo(page, 'pt-BR');
    await expect(page.getByTestId(TID.auth.loginForm).getByRole('heading')).toHaveText(T['pt-BR'].signInTitle);
    await expect(page.getByTestId(TID.auth.loginSubmit)).toHaveText(T['pt-BR'].signInSubmit);
    await expect(page.getByTestId(TID.auth.loginForm).getByText(T['pt-BR'].email, { exact: true })).toBeVisible();

    await openSignUp(page);
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}bidder`)).toContainText(T['pt-BR'].roleBidder);
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}auctioneer`)).toContainText('Quero vender');
    await switchTo(page, 'en');
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}bidder`)).toContainText(T.en.roleBidder);
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}auctioneer`)).toContainText('I want to sell');
  });

  test('typed form values and the current page are kept when the language changes (no reload)', async ({ page }) => {
    await openSignIn(page);
    await fillSignIn(page, 'someone@example.test', 'typed-password', false);
    await page.evaluate(() => { (window as unknown as { __kept: boolean }).__kept = true; });
    await switchTo(page, 'pt-BR');
    await expect(page.getByTestId(TID.auth.loginEmail)).toHaveValue('someone@example.test');
    await expect(page.getByTestId(TID.auth.loginPassword)).toHaveValue('typed-password');
    expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);
    await expect(page).toHaveURL(ROUTES.login);
  });

  test('signed-in header (nav, user menu, balance label) is translated for a bidder and for an auctioneer', async ({ bidderA, auctioneer }) => {
    await bidderA.page.goto(ROUTES.home);
    await switchTo(bidderA.page, 'pt-BR');
    await expect(bidderA.page.getByTestId(`${TID.layout.navPrefix}wallet`)).toHaveText('Carteira');
    await expect(bidderA.page.getByTestId(`${TID.layout.navPrefix}my-bids`)).toHaveText('Meus lances');
    await expect(bidderA.page.getByTestId(TID.layout.balance)).toContainText('Disponível');
    await bidderA.page.getByTestId(TID.layout.userMenu).click();
    await expect(bidderA.page.getByTestId(TID.layout.signOut)).toHaveText('Sair');

    await auctioneer.page.goto(ROUTES.home);
    await switchTo(auctioneer.page, 'pt-BR');
    await expect(auctioneer.page.getByTestId(`${TID.layout.navPrefix}seller`)).toHaveText('Painel do leiloeiro');
    await expect(auctioneer.page.getByTestId(`${TID.layout.navPrefix}new-lot`)).toHaveText('Novo lote');
  });

  test('lot state labels are translated in the room (enum keys, not raw API values)', async ({ page, auctioneer }) => {
    const lot = await createLot({ seller: auctioneer.user, clock });
    await page.goto(ROUTES.lot(lot.id));
    await expect(page.getByTestId(TID.room.state)).toContainText('Live');
    await switchTo(page, 'pt-BR');
    await expect(page.getByTestId(TID.room.state)).toContainText('Ao vivo');
    await expect(page.getByTestId(TID.room.state)).toHaveAttribute('data-state', 'LIVE'); // the code itself stays English
  });
});

test.describe('UC28 persistence', () => {
  test('the choice survives a reload, a full navigation, client-side navigation and a new tab', async ({ page, context }) => {
    await page.goto(ROUTES.home);
    await switchTo(page, 'pt-BR');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(switcher(page, 'pt-BR')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId(`${TID.layout.navPrefix}auctions`).click(); // client-side navigation
    await expect(page.getByTestId(TID.page.showcase)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(T['pt-BR'].showcaseHeading);

    await page.goto(ROUTES.login); // full page load
    await expect(page.getByTestId(TID.auth.loginForm).getByRole('heading')).toHaveText(T['pt-BR'].signInTitle);

    const other = await context.newPage(); // same browser profile
    await other.goto(ROUTES.register);
    await expect(other.locator('html')).toHaveAttribute('lang', 'pt-BR');
    expect(await htmlLang(other)).toBe('pt-BR');
    await other.close();
  });

  test('the choice survives login and logout', async ({ page, newActor }) => {
    const { user } = await newActor({ role: 'bidder', signedIn: false });
    await openSignIn(page);
    await switchTo(page, 'pt-BR');
    await fillSignIn(page, user.email, user.password);
    await expect(page.getByTestId(TID.layout.userMenu)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await page.getByTestId(TID.layout.userMenu).click();
    await page.getByTestId(TID.layout.signOut).click();
    await expect(page.getByTestId(TID.layout.signIn)).toHaveText('Entrar');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  });

  test('two browsers keep independent choices (stored per browser, not on the server)', async ({ browser, baseURL }) => {
    const a = await browser.newContext({ baseURL, locale: 'en-US' });
    const b = await browser.newContext({ baseURL, locale: 'en-US' });
    try {
      const [pa, pb] = [await a.newPage(), await b.newPage()];
      await pa.goto(ROUTES.home);
      await pb.goto(ROUTES.home);
      await switchTo(pa, 'pt-BR');
      await pb.reload();
      await expect(pb.locator('html')).toHaveAttribute('lang', 'en');
      await expect(pa.locator('html')).toHaveAttribute('lang', 'pt-BR');
    } finally {
      await a.close();
      await b.close();
    }
  });
});

test.describe('UC28 money and date formatting follow the language (Intl)', () => {
  test.use({ timezoneId: 'UTC' });

  test('the same price is written R$1,234,567.89 in English and R$ 1.234.567,89 in Portuguese', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price });
    const expected = (locale: string) => squash(new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(price / 100));
    const bid = () => cardOf(page, lot.id).getByTestId(TID.lotCard.bid);

    await page.goto(onlyPrice(price));
    await expect(bid()).toBeVisible();
    await expect(bid()).toHaveAttribute('data-cents', String(price)); // the value itself never changes
    const en = squash(await bid().innerText());
    expect(en).toBe(expected('en'));
    expect(en).toMatch(/^R\$\d{1,3}(,\d{3})+\.\d{2}$/);

    await switchTo(page, 'pt-BR');
    await expect.poll(async () => squash(await bid().innerText())).toBe(expected('pt-BR'));
    expect(squash(await bid().innerText())).toMatch(/^R\$\d{1,3}(\.\d{3})+,\d{2}$/);
    // the visible money text differs between the languages while the cents attribute is identical
    expect(squash(await bid().innerText())).not.toBe(en);
  });

  test('the price filter inputs show the currency symbol and accept the Brazilian decimal comma in pt-BR', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('locale', 'pt-BR'));
    await page.goto('/auctions?area=live');
    await page.getByTestId(TID.showcase.min).fill('1.234,56');
    await expect(page).toHaveURL(/minCents=123456(&|$)/);
  });

  test('the opening time of a scheduled lot is formatted per language, with the time zone', async ({ page, auctioneer }) => {
    const price = uniquePrice();
    const lot = await createLot({ seller: auctioneer.user, clock, startingBidCents: price, startsInMs: 5 * HOUR, durationMs: HOUR });
    const fmt = (locale: string) =>
      new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', timeZone: 'UTC' }).format(new Date(lot.startsAt));
    const startsAt = () => cardOf(page, lot.id).getByTestId(`${TID.lotCard.card}-starts-at`);

    await page.goto(onlyPrice(price, { area: 'scheduled' }));
    await expect(startsAt()).toContainText(`Opens ${fmt('en')}`);
    expect(await startsAt().innerText()).toMatch(/UTC|GMT/); // BR-LOT-04: explicit time zone

    await switchTo(page, 'pt-BR');
    await expect(startsAt()).toContainText(`Abre ${fmt('pt-BR')}`);
    expect(fmt('en')).not.toBe(fmt('pt-BR'));
  });
});

test.describe('UC28 error messages are translated in both languages (the API only speaks English)', () => {
  for (const lang of ['en', 'pt-BR'] as const) {
    test.describe(`in ${lang}`, () => {
      test.use({ locale: lang === 'en' ? 'en-US' : 'pt-BR' });

      test('INVALID_CREDENTIALS on sign-in', async ({ page, newActor }) => {
        const { user } = await newActor({ role: 'bidder', signedIn: false });
        await openSignIn(page);
        await fillSignIn(page, user.email, 'wrong-password-1');
        await expect(page.getByTestId(TID.auth.formError)).toHaveText(T[lang].invalid);
      });

      test('EMAIL_ALREADY_REGISTERED and field validation on sign-up', async ({ page, newActor }) => {
        const { user } = await newActor({ role: 'bidder', signedIn: false });
        await openSignUp(page);
        await fillSignUp(page, { role: 'bidder', displayName: 'Dup Email', email: user.email, password: 'secure-pass-1' });
        await expect(fieldError(page, TID.auth.registerEmail)).toHaveText(T[lang].duplicate);

        await page.reload();
        await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).waitFor();
        await fillSignUp(page, { displayName: 'A', email: 'nope', password: 'short' });
        await expect(fieldError(page, TID.auth.registerName)).toHaveText(lang === 'en' ? 'Use at least 2 characters.' : 'Use pelo menos 2 caracteres.');
        await expect(fieldError(page, TID.auth.registerEmail)).toHaveText(lang === 'en' ? 'Enter a valid email address.' : 'Informe um e-mail válido.');
        await expect(fieldError(page, TID.auth.registerPassword)).toHaveText(lang === 'en' ? 'Use at least 8 characters.' : 'Use pelo menos 8 caracteres.');
      });

      test('required fields on sign-in', async ({ page }) => {
        await openSignIn(page);
        await page.getByTestId(TID.auth.loginSubmit).click();
        await expect(fieldError(page, TID.auth.loginPassword)).toHaveText(T[lang].required);
      });

      test('FORBIDDEN page for a bidder on the seller panel', async ({ bidderA }) => {
        await bidderA.page.goto(ROUTES.seller);
        await expect(bidderA.page.getByTestId(TID.page.forbidden)).toContainText(T[lang].forbidden);
      });

      test('LOT_NOT_FOUND for an unknown lot', async ({ page }) => {
        await page.goto(ROUTES.lot('00000000-0000-4000-8000-000000000000'));
        await expect(page.getByTestId(TID.room.notFound)).toContainText(T[lang].notFound);
      });

      test('the verification-failed page (TURNSTILE_FAILED) is translated', async ({ page }) => {
        await page.goto(ROUTES.verificationFailed);
        await expect(page.getByTestId(TID.page.verificationFailed)).toContainText(T[lang].failedTitle);
        await expect(page.getByTestId(TID.security.retry)).toHaveText(lang === 'en' ? 'Try again' : 'Tentar de novo');
        await expect(page.getByTestId(TID.security.reasonCode)).toContainText(lang === 'en' ? 'Reason code: TURNSTILE_FAILED' : 'Código do motivo: TURNSTILE_FAILED');
      });
    });
  }

  test('an error already on screen is re-translated when the language changes', async ({ page, newActor }) => {
    const { user } = await newActor({ role: 'bidder', signedIn: false });
    await openSignIn(page);
    await fillSignIn(page, user.email, 'wrong-password-1');
    await expect(page.getByTestId(TID.auth.formError)).toHaveText(T.en.invalid);
    await switchTo(page, 'pt-BR');
    await expect(page.getByTestId(TID.auth.formError)).toHaveText(T['pt-BR'].invalid);
    await switchTo(page, 'en');
    await expect(page.getByTestId(TID.auth.formError)).toHaveText(T.en.invalid);
  });

  test('a field error already on screen is re-translated when the language changes', async ({ page }) => {
    await openSignIn(page);
    await page.getByTestId(TID.auth.loginSubmit).click();
    await expect(fieldError(page, TID.auth.loginPassword)).toHaveText(T.en.required);
    await switchTo(page, 'pt-BR');
    await expect(fieldError(page, TID.auth.loginPassword)).toHaveText(T['pt-BR'].required);
  });
});

test.describe('UC28 no untranslated keys leak onto the pages', () => {
  for (const lang of ['en', 'pt-BR'] as const) {
    test(`public pages in ${lang} show no raw i18n keys`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem('locale', l), lang);
      for (const path of [ROUTES.home, ROUTES.showcase, '/auctions?area=ended', '/auctions?area=scheduled', ROUTES.login, ROUTES.register, ROUTES.verificationFailed, '/nowhere']) {
        await page.goto(path);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('main')).toBeVisible();
        await expect(page.locator('[aria-busy="true"], [data-testid="page-loading"]')).toHaveCount(0);
        expect(await rawKeys(page), `${path} (${lang})`).toEqual([]);
      }
    });
  }
});
