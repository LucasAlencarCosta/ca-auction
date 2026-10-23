import { API } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { expect, test } from '../../support/fixtures';
import { ROUTES, TID } from '../../support/selectors';
import { ClockControl } from '../../support/clock';
import { createLot } from '../../support/scenarios';
import { fillSignIn, fillSignUp, navLink, openSignIn } from './ui';

const NAV = ['home', 'auctions', 'my-bids', 'wallet', 'seller', 'new-lot'] as const;

test.describe('UC03 visitor on restricted areas (BR-USER-03)', () => {
  for (const [path, label] of [[ROUTES.wallet, 'wallet'], [ROUTES.myBids, 'my bids'], [ROUTES.seller, 'seller panel'], [ROUTES.newLot, 'new lot']] as const) {
    test(`a visitor opening ${label} (${path}) is redirected to sign-in with ?next=`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(`${ROUTES.login}?next=${encodeURIComponent(path)}`);
      await expect(page.getByTestId(TID.page.signIn)).toBeVisible();
      await expect(page.getByTestId(TID.page.wallet)).toHaveCount(0);
      await expect(page.getByTestId(TID.page.sellerPanel)).toHaveCount(0);
    });
  }

  test('after signing in as a bidder the visitor returns to /wallet', async ({ page, newActor }) => {
    const { user } = await newActor({ role: 'bidder', signedIn: false });
    await page.goto(ROUTES.wallet);
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fwallet$/);
    await fillSignIn(page, user.email, user.password);
    await expect(page).toHaveURL(ROUTES.wallet);
    await expect(page.getByTestId(TID.page.wallet)).toBeVisible();
  });

  test('after signing in as an auctioneer the visitor returns to /seller', async ({ page, newActor }) => {
    const { user } = await newActor({ role: 'auctioneer', signedIn: false });
    await page.goto(ROUTES.seller);
    await fillSignIn(page, user.email, user.password);
    await expect(page).toHaveURL(ROUTES.seller);
    await expect(page.getByTestId(TID.page.sellerPanel)).toBeVisible();
  });

  test('the destination survives going through sign-up instead of sign-in', async ({ page }) => {
    await page.goto(ROUTES.wallet);
    await page.getByTestId(TID.auth.switchLink).click();
    await expect(page).toHaveURL(`${ROUTES.register}?next=${encodeURIComponent(ROUTES.wallet)}`);
    await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).waitFor();
    await fillSignUp(page, { role: 'bidder', displayName: 'Via Sign Up', email: `uc03-${Date.now().toString(36)}@example.test`, password: 'secure-pass-1' });
    await expect(page).toHaveURL(ROUTES.wallet);
    await expect(page.getByTestId(TID.page.wallet)).toBeVisible();
  });

  test('the query string of the restricted page is preserved in ?next=', async ({ page, newActor }) => {
    const { user } = await newActor({ role: 'bidder', signedIn: false });
    await page.goto(`${ROUTES.myBids}?tab=history`);
    await expect(page).toHaveURL(`${ROUTES.login}?next=${encodeURIComponent('/my-bids?tab=history')}`);
    await fillSignIn(page, user.email, user.password);
    await expect(page).toHaveURL(`${ROUTES.myBids}?tab=history`);
  });

  test('public pages stay open to visitors: home, showcase and a lot room need no login', async ({ page, auctioneer }) => {
    const lot = await createLot({ seller: auctioneer.user, clock: new ClockControl() });
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.page.home)).toBeVisible();
    await page.goto(ROUTES.showcase);
    await expect(page.getByTestId(TID.page.showcase)).toBeVisible();
    await page.goto(ROUTES.lot(lot.id));
    await expect(page.getByTestId(TID.page.room)).toBeVisible();
    await expect(page).toHaveURL(ROUTES.lot(lot.id));
  });
});

test.describe('UC03 forbidden for the wrong role (BR-RBAC-06/07)', () => {
  for (const [path, label] of [[ROUTES.seller, 'seller panel'], [ROUTES.newLot, 'new lot'], ['/seller/items', 'item search']] as const) {
    test(`a bidder cannot open ${label} (${path}): forbidden page with a clear message and a way out`, async ({ bidderA }) => {
      const { page } = bidderA;
      await page.goto(path);
      await expect(page.getByTestId(TID.page.forbidden)).toBeVisible();
      await expect(page.getByTestId(TID.page.forbidden)).toContainText('Your profile cannot perform this action.');
      await expect(page).toHaveURL(path); // not silently redirected: the message explains it
      await expect(page.getByTestId(TID.page.sellerPanel)).toHaveCount(0);
      await page.getByTestId(TID.page.forbidden).getByRole('link').click();
      await expect(page).toHaveURL(ROUTES.home);
    });
  }

  for (const [path, label] of [[ROUTES.wallet, 'wallet'], [ROUTES.myBids, 'my bids']] as const) {
    test(`an auctioneer cannot open ${label} (${path})`, async ({ auctioneer }) => {
      const { page } = auctioneer;
      await page.goto(path);
      await expect(page.getByTestId(TID.page.forbidden)).toBeVisible();
      await expect(page.getByTestId(TID.page.forbidden)).toContainText('Your profile cannot perform this action.');
      await expect(page.getByTestId(TID.page.wallet)).toHaveCount(0);
    });
  }

  test('the forbidden message is translated to pt-BR', async ({ bidderA }) => {
    const { page } = bidderA;
    await page.addInitScript(() => localStorage.setItem('locale', 'pt-BR'));
    await page.goto(ROUTES.seller);
    await expect(page.getByTestId(TID.page.forbidden)).toContainText('Seu perfil não pode realizar esta ação.');
  });

  test('the allowed role passes the guard: bidder on wallet, auctioneer on seller panel', async ({ bidderA, auctioneer }) => {
    await bidderA.page.goto(ROUTES.wallet);
    await expect(bidderA.page.getByTestId(TID.page.wallet)).toBeVisible();
    await expect(bidderA.page.getByTestId(TID.page.forbidden)).toHaveCount(0);
    await auctioneer.page.goto(ROUTES.seller);
    await expect(auctioneer.page.getByTestId(TID.page.sellerPanel)).toBeVisible();
    await expect(auctioneer.page.getByTestId(TID.page.forbidden)).toHaveCount(0);
  });

  test('an unknown route is a not-found page, not a forbidden one', async ({ page }) => {
    await page.goto('/this/does/not/exist');
    await expect(page.getByTestId(TID.page.notFound)).toBeVisible();
  });
});

test.describe('UC03 header and navigation per role (BR-RBAC-06)', () => {
  const expectNav = async (page: import('@playwright/test').Page, visible: readonly (typeof NAV)[number][]) => {
    for (const name of NAV) {
      if (visible.includes(name)) await expect(navLink(page, name), name).toBeVisible();
      else await expect(navLink(page, name), name).toHaveCount(0);
    }
  };

  test('visitor: sign-in and sign-up buttons, no user menu, no balance, only public navigation', async ({ page }) => {
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    await expect(page.getByTestId(TID.layout.signUp)).toBeVisible();
    await expect(page.getByTestId(TID.layout.userMenu)).toHaveCount(0);
    await expect(page.getByTestId(TID.layout.balance)).toHaveCount(0);
    await expect(page.getByTestId(TID.layout.sellerPanelLink)).toHaveCount(0);
    await expectNav(page, ['home', 'auctions']);
  });

  test('bidder: balance chip, my bids and wallet; no seller entries', async ({ bidderA }) => {
    const { page } = bidderA;
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('E2E Bidder A');
    await expect(page.getByTestId(TID.layout.balance)).toBeVisible();
    await expect(page.getByTestId(TID.layout.sellerPanelLink)).toHaveCount(0);
    await expect(page.getByTestId(TID.layout.signIn)).toHaveCount(0);
    await expectNav(page, ['home', 'auctions', 'my-bids', 'wallet']);
  });

  test('auctioneer: seller panel and new lot; no balance, wallet or my bids', async ({ auctioneer }) => {
    const { page } = auctioneer;
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('E2E Auctioneer');
    await expect(page.getByTestId(TID.layout.sellerPanelLink)).toBeVisible();
    await expect(page.getByTestId(TID.layout.balance)).toHaveCount(0);
    await expectNav(page, ['home', 'auctions', 'seller', 'new-lot']);
  });

  test('the user menu lists only the destinations the role may open', async ({ bidderA, auctioneer }) => {
    await bidderA.page.goto(ROUTES.home);
    await bidderA.page.getByTestId(TID.layout.userMenu).click();
    const bidderMenu = bidderA.page.getByRole('menu');
    await expect(bidderMenu.locator('a[href="/wallet"]')).toBeVisible();
    await expect(bidderMenu.locator('a[href="/my-bids"]')).toBeVisible();
    await expect(bidderMenu.locator('a[href="/seller"]')).toHaveCount(0);

    await auctioneer.page.goto(ROUTES.home);
    await auctioneer.page.getByTestId(TID.layout.userMenu).click();
    const sellerMenu = auctioneer.page.getByRole('menu');
    await expect(sellerMenu.locator('a[href="/seller"]')).toBeVisible();
    await expect(sellerMenu.locator('a[href="/wallet"]')).toHaveCount(0);
  });

  test('the navigation changes when the identity changes in the same browser (logout then login as the other role)', async ({ page, newActor }) => {
    const bidder = await newActor({ role: 'bidder', signedIn: false });
    const seller = await newActor({ role: 'auctioneer', signedIn: false });
    await openSignIn(page);
    await fillSignIn(page, bidder.user.email, bidder.user.password);
    await expectNav(page, ['home', 'auctions', 'my-bids', 'wallet']);
    await page.getByTestId(TID.layout.userMenu).click();
    await page.getByTestId(TID.layout.signOut).click();
    await expectNav(page, ['home', 'auctions']);
    await page.getByTestId(TID.layout.signIn).click();
    await fillSignIn(page, seller.user.email, seller.user.password);
    await expectNav(page, ['home', 'auctions', 'seller', 'new-lot']);
  });
});

test.describe('UC03 the server checks again (BR-RBAC-01/07): direct API calls', () => {
  test('visitor on private routes -> 401 AUTH_REQUIRED', async ({ visitorApi }) => {
    for (const path of [API.wallet, API.walletEntries, API.lotsMine, API.myBids]) {
      const res = await visitorApi.get(path);
      expect(res.status, path).toBe(401);
      expect(errorCode(res), path).toBe('AUTH_REQUIRED');
    }
    const deposit = await visitorApi.post(API.walletDeposit, { amountCents: 1000 });
    expect(errorCode(deposit)).toBe('AUTH_REQUIRED');
  });

  test('bidder cannot use auctioneer routes -> 403 FORBIDDEN', async ({ bidderA }) => {
    const api = bidderA.user.api;
    const mine = await api.get(API.lotsMine);
    expect(mine.status).toBe(403);
    expect(errorCode(mine)).toBe('FORBIDDEN');
    const create = await api.post(API.lots, {});
    expect(errorCode(create)).toBe('FORBIDDEN'); // permission is checked before the body is validated
  });

  test('auctioneer cannot use bidder routes -> 403 FORBIDDEN, and cannot bid', async ({ auctioneer }) => {
    const api = auctioneer.user.api;
    for (const path of [API.wallet, API.walletEntries, API.myBids]) {
      const res = await api.get(path);
      expect(res.status, path).toBe(403);
      expect(errorCode(res), path).toBe('FORBIDDEN');
    }
    expect(errorCode(await api.post(API.walletDeposit, { amountCents: 1000 }))).toBe('FORBIDDEN');

    const lot = await createLot({ seller: auctioneer.user, clock: new ClockControl() });
    const bid = await api.post(API.lotBids(lot.id), { amountCents: lot.startingBidCents });
    expect(bid.ok).toBe(false);
    expect(['FORBIDDEN', 'BID_AUCTIONEER_NOT_ALLOWED']).toContain(errorCode(bid));
  });
});
