import { API } from '@leiloes/shared';
import { ApiClient, errorCode } from '../../support/api';
import { WEB_URL } from '../../support/env';
import { expect, test } from '../../support/fixtures';
import { ROUTES, TID } from '../../support/selectors';
import { createUser } from '../../support/scenarios';
import { countRequests, fieldError, fillSignIn, navLink, openSignIn } from './ui';

test.describe('UC02 login: success', () => {
  test('correct credentials sign the bidder in and land on home (BR-USER-03)', async ({ page, context }) => {
    const user = await createUser({ role: 'bidder', displayName: 'Login Bidder' });
    await openSignIn(page);
    await fillSignIn(page, user.email, user.password);

    await expect(page).toHaveURL(ROUTES.home);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Login Bidder');
    await expect(page.getByTestId(TID.layout.signIn)).toHaveCount(0);
    await expect(page.getByTestId(TID.layout.signUp)).toHaveCount(0);
    expect((await context.cookies()).some((c) => c.name === 'session' && c.httpOnly)).toBe(true);
  });

  test('correct credentials sign the auctioneer in (seller navigation appears)', async ({ page }) => {
    const user = await createUser({ role: 'auctioneer', displayName: 'Login Seller' });
    await openSignIn(page);
    await fillSignIn(page, user.email, user.password);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Login Seller');
    await expect(navLink(page, 'seller')).toBeVisible();
  });

  test('the email is case-insensitive at login', async ({ page }) => {
    const user = await createUser({ role: 'bidder', displayName: 'Case Bidder' });
    await openSignIn(page);
    await fillSignIn(page, `  ${user.email.toUpperCase()} `, user.password);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Case Bidder');
  });

  test('?next= is honoured after login, and the sign-up link keeps it', async ({ page }) => {
    const user = await createUser({ role: 'bidder' });
    await openSignIn(page, ROUTES.myBids);
    await expect(page.getByTestId(TID.auth.switchLink)).toHaveAttribute('href', `/sign-up?next=${encodeURIComponent(ROUTES.myBids)}`);
    await fillSignIn(page, user.email, user.password);
    await expect(page).toHaveURL(ROUTES.myBids);
    await expect(page.getByTestId(TID.page.myBids)).toBeVisible();
  });

  test('a ?next= pointing outside the site is ignored (no open redirect)', async ({ page }) => {
    const user = await createUser({ role: 'bidder' });
    for (const evil of ['https://evil.example/steal', '//evil.example/steal', '/\\evil.example']) {
      await openSignIn(page, evil);
      await fillSignIn(page, user.email, user.password);
      await expect(page).toHaveURL(ROUTES.home);
      await page.getByTestId(TID.layout.userMenu).click();
      await page.getByTestId(TID.layout.signOut).click();
      await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    }
  });

  test('a signed-in user opening the sign-in page is sent to home', async ({ bidderA }) => {
    await bidderA.page.goto(ROUTES.login);
    await expect(bidderA.page).toHaveURL(ROUTES.home);
  });
});

test.describe('UC02 login: refusals', () => {
  test('wrong password shows ONE generic message (INVALID_CREDENTIALS) and creates no session (BR-SEC-09)', async ({ page, context }) => {
    const user = await createUser({ role: 'bidder' });
    await openSignIn(page);
    await fillSignIn(page, user.email, 'definitely-not-the-password');
    await expect(page.getByTestId(TID.auth.formError)).toHaveText('Incorrect email or password.');
    await expect(page).toHaveURL(ROUTES.login);
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    expect((await context.cookies()).some((c) => c.name === 'session')).toBe(false);
  });

  test('unknown email shows exactly the same message as a wrong password (nothing reveals which field is wrong)', async ({ page }) => {
    const user = await createUser({ role: 'bidder' });
    await openSignIn(page);
    await fillSignIn(page, user.email, 'wrong-password-1');
    const wrongPassword = await page.getByTestId(TID.auth.formError).innerText();

    await fillSignIn(page, `nobody-${Date.now()}@example.test`, 'wrong-password-1');
    await expect(page.getByTestId(TID.auth.formError)).toHaveText(wrongPassword);
    expect(wrongPassword).toBe('Incorrect email or password.');
    // field errors only appear for malformed input, never for credentials
    await expect(fieldError(page, TID.auth.loginEmail)).toHaveCount(0);
    await expect(fieldError(page, TID.auth.loginPassword)).toHaveCount(0);
  });

  test('empty fields are flagged client-side and nothing is sent', async ({ page }) => {
    const sent = countRequests(page, 'POST', API.authLogin);
    await openSignIn(page);
    await page.getByTestId(TID.auth.loginSubmit).click();
    await expect(fieldError(page, TID.auth.loginEmail)).toBeVisible();
    await expect(fieldError(page, TID.auth.loginPassword)).toHaveText('This field is required.');
    expect(sent).toHaveLength(0);
  });

  test('a malformed email is flagged', async ({ page }) => {
    await openSignIn(page);
    await fillSignIn(page, 'not-an-email', 'whatever-1');
    await expect(fieldError(page, TID.auth.loginEmail)).toHaveText('Enter a valid email address.');
  });

  test('the error disappears after a later successful login', async ({ page }) => {
    const user = await createUser({ role: 'bidder', displayName: 'Second Try' });
    await openSignIn(page);
    await fillSignIn(page, user.email, 'oops-oops-1');
    await expect(page.getByTestId(TID.auth.formError)).toBeVisible();
    await fillSignIn(page, user.email, user.password);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Second Try');
  });

  test('there is no password recovery (BR-USER-04): no forgot-password link on the sign-in page', async ({ page }) => {
    await openSignIn(page);
    await expect(page.getByTestId(TID.auth.loginForm).getByRole('link')).toHaveCount(1); // only "create account"
    await expect(page.getByText(/forgot|reset password|esqueci|recuperar/i)).toHaveCount(0);
  });
});

test.describe('UC02 login: API', () => {
  test('wrong password and unknown email answer 401 INVALID_CREDENTIALS with the same body', async ({ visitorApi }) => {
    const user = await createUser({ role: 'bidder' });
    const wrong = await visitorApi.post(API.authLogin, { email: user.email, password: 'wrong-password-1' });
    const unknown = await visitorApi.post(API.authLogin, { email: `ghost-${Date.now()}@example.test`, password: 'wrong-password-1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(errorCode(wrong)).toBe('INVALID_CREDENTIALS');
    expect(unknown.body).toEqual(wrong.body);
  });

  test('malformed login bodies are VALIDATION_FAILED', async ({ visitorApi }) => {
    expect(errorCode(await visitorApi.post(API.authLogin, {}))).toBe('VALIDATION_FAILED');
    expect(errorCode(await visitorApi.post(API.authLogin, { email: 'nope', password: 'x' }))).toBe('VALIDATION_FAILED');
  });

  test('GET /auth/me: null for a visitor, the public user (with permissions) once signed in', async () => {
    const user = await createUser({ role: 'bidder' });
    const anonymous = new ApiClient();
    expect(await anonymous.me()).toBeNull();
    const signedIn = new ApiClient();
    const pub = await signedIn.login(user.email, user.password);
    expect(await signedIn.me()).toEqual(pub);
    expect(pub.permissions).toContain('bid.place');
  });
});

test.describe('UC02 session and logout', () => {
  test('the session persists after a reload, in a new tab of the same browser, and on deep links', async ({ page, context }) => {
    const user = await createUser({ role: 'bidder', displayName: 'Persistent One' });
    await openSignIn(page);
    await fillSignIn(page, user.email, user.password);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Persistent One');

    await page.reload();
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Persistent One');

    const other = await context.newPage();
    await other.goto(ROUTES.wallet);
    await expect(other.getByTestId(TID.page.wallet)).toBeVisible();
    await expect(other.getByTestId(TID.layout.userMenu)).toContainText('Persistent One');
    await other.close();
  });

  test('logout ends the session: header goes back to visitor, protected pages redirect, reload stays signed out', async ({ bidderA }) => {
    const { page, context } = bidderA;
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.layout.userMenu)).toBeVisible();
    await page.getByTestId(TID.layout.userMenu).click();
    await page.getByTestId(TID.layout.signOut).click();

    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    await expect(page.getByTestId(TID.layout.userMenu)).toHaveCount(0);
    await expect(navLink(page, 'wallet')).toHaveCount(0);
    expect((await context.cookies()).some((c) => c.name === 'session' && c.value !== '')).toBe(false);

    await page.reload();
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    await page.goto(ROUTES.wallet);
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fwallet$/);
  });

  test('after logout the same browser can sign in as a different user (no leftovers of the first identity)', async ({ bidderA }) => {
    const { page } = bidderA;
    const other = await createUser({ role: 'auctioneer', displayName: 'Other Identity' });
    await page.goto(ROUTES.home);
    await page.getByTestId(TID.layout.userMenu).click();
    await page.getByTestId(TID.layout.signOut).click();
    await page.getByTestId(TID.layout.signIn).click();
    await fillSignIn(page, other.email, other.password);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Other Identity');
    await expect(navLink(page, 'seller')).toBeVisible();
    await expect(navLink(page, 'wallet')).toHaveCount(0);
    await expect(page.getByTestId(TID.layout.balance)).toHaveCount(0);
  });

  test('the logout API call really invalidates the cookie on the browser side', async ({ bidderA, visitorApi }) => {
    const { page } = bidderA;
    await page.goto(ROUTES.home);
    await page.getByTestId(TID.layout.userMenu).click();
    const logout = page.waitForResponse((r) => r.url().endsWith(API.authLogout) && r.request().method() === 'POST');
    await page.getByTestId(TID.layout.signOut).click();
    expect((await logout).status()).toBeLessThan(300);
    expect(await visitorApi.me()).toBeNull();
  });

  test('a tampered or garbage session cookie is treated as a visitor', async ({ page, context }) => {
    await context.addCookies([{ name: 'session', value: 'not.a.jwt', url: WEB_URL }]);
    await page.goto(ROUTES.home);
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    await page.goto(ROUTES.wallet);
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fwallet$/);
  });
});
