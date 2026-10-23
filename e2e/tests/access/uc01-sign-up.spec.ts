import { API, RULES } from '@leiloes/shared';
import { ApiClient, errorCode } from '../../support/api';
import { expect, test } from '../../support/fixtures';
import { ROUTES, TID } from '../../support/selectors';
import { createUser, uniqueId } from '../../support/scenarios';
import { countRequests, fieldError, fillSignUp, navLink, openSignUp } from './ui';

const email = () => `signup-${Date.now().toString(36)}-${uniqueId()}@example.test`;
const PASSWORD = 'secure-pass-1';

test.describe('UC01 sign-up: success', () => {
  test('a visitor signs up as bidder (BR-USER-01/02): lands on home signed in with bidder navigation', async ({ page, visitorApi }) => {
    const mail = email();
    await openSignUp(page);
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}bidder`)).toBeVisible();
    await fillSignUp(page, { role: 'bidder', displayName: 'Brand New Bidder', email: mail, password: PASSWORD });

    await expect(page).toHaveURL(ROUTES.home);
    await expect(page.getByTestId(TID.page.home)).toBeVisible();
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Brand New Bidder');
    await expect(page.getByTestId(TID.layout.signIn)).toHaveCount(0);
    await expect(navLink(page, 'wallet')).toBeVisible();
    await expect(navLink(page, 'my-bids')).toBeVisible();
    await expect(navLink(page, 'seller')).toHaveCount(0);

    // the account really exists with the chosen role and can sign in through the API
    const me = await visitorApi.login(mail, PASSWORD);
    expect(me.role).toBe('bidder');
    expect(me.displayName).toBe('Brand New Bidder');
  });

  test('a visitor signs up as auctioneer (BR-USER-01): sees the seller navigation, not the wallet', async ({ page, visitorApi }) => {
    const mail = email();
    await openSignUp(page);
    await fillSignUp(page, { role: 'auctioneer', displayName: 'Brand New Seller', email: mail, password: PASSWORD });

    await expect(page).toHaveURL(ROUTES.home);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Brand New Seller');
    await expect(navLink(page, 'seller')).toBeVisible();
    await expect(navLink(page, 'new-lot')).toBeVisible();
    await expect(navLink(page, 'wallet')).toHaveCount(0);
    await expect(navLink(page, 'my-bids')).toHaveCount(0);

    expect((await visitorApi.login(mail, PASSWORD)).role).toBe('auctioneer');
  });

  test('the role selector offers only the publicly selectable roles, with the first one preselected (BR-RBAC-04)', async ({ page, visitorApi }) => {
    const { roles } = await visitorApi.getJson<{ roles: { name: string }[] }>(API.roles);
    expect(roles.map((r) => r.name).sort()).toEqual(['auctioneer', 'bidder']);

    await openSignUp(page);
    const radios = page.getByTestId(TID.auth.registerRoleGroup).getByRole('radio');
    await expect(radios).toHaveCount(roles.length);
    await expect(radios.first()).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId(`${TID.auth.registerRolePrefix}auctioneer`).click();
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}auctioneer`)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId(`${TID.auth.registerRolePrefix}bidder`)).toHaveAttribute('aria-checked', 'false');
  });

  test('sign-up keeps the post-login destination from ?next= and returns there', async ({ page }) => {
    await openSignUp(page, ROUTES.wallet);
    await fillSignUp(page, { role: 'bidder', displayName: 'Next Bidder', email: email(), password: PASSWORD });
    await expect(page).toHaveURL(ROUTES.wallet);
    await expect(page.getByTestId(TID.page.wallet)).toBeVisible();
  });

  test('the session cookie is set and survives a reload after sign-up (BR-USER-03)', async ({ page, context }) => {
    await openSignUp(page);
    await fillSignUp(page, { role: 'bidder', displayName: 'Reload Bidder', email: email(), password: PASSWORD });
    await expect(page.getByTestId(TID.layout.userMenu)).toBeVisible();
    expect((await context.cookies()).some((c) => c.name === 'session' && c.httpOnly)).toBe(true);
    await page.reload();
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Reload Bidder');
  });

  test('the email is case-insensitive and trimmed: an account is one email (BR-USER-02)', async ({ page, visitorApi }) => {
    const mail = email();
    await openSignUp(page);
    await fillSignUp(page, { role: 'bidder', displayName: 'Mixed Case', email: `  ${mail.toUpperCase()}  `, password: PASSWORD });
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Mixed Case');
    // same account is reachable with the lowercase form
    expect((await visitorApi.login(mail, PASSWORD)).displayName).toBe('Mixed Case');
  });
});

test.describe('UC01 sign-up: refusals', () => {
  test('duplicate email (EMAIL_ALREADY_REGISTERED) is shown translated under the email field, no session is created', async ({ page, context }) => {
    const existing = await createUser({ role: 'bidder' });
    await openSignUp(page);
    await fillSignUp(page, { role: 'bidder', displayName: 'Copycat', email: existing.email, password: PASSWORD });

    await expect(fieldError(page, TID.auth.registerEmail)).toHaveText('An account with this email already exists.');
    await expect(page).toHaveURL(ROUTES.register);
    await expect(page.getByTestId(TID.layout.signIn)).toBeVisible();
    expect((await context.cookies()).some((c) => c.name === 'session')).toBe(false);
  });

  test('duplicate email is refused whatever role is chosen, and the original account keeps its role (BR-USER-02: one email = one role)', async ({ page, visitorApi }) => {
    const existing = await createUser({ role: 'bidder' });
    await openSignUp(page);
    await fillSignUp(page, { role: 'auctioneer', displayName: 'Role Swapper', email: existing.email, password: 'another-pass-9' });
    await expect(fieldError(page, TID.auth.registerEmail)).toBeVisible();
    expect((await visitorApi.login(existing.email, existing.password)).role).toBe('bidder');
  });

  test('a password shorter than the minimum is refused client-side with a clear message and nothing is sent (VALIDATION_FAILED)', async ({ page }) => {
    const sent = countRequests(page, 'POST', API.authRegister);
    await openSignUp(page);
    await fillSignUp(page, { role: 'bidder', displayName: 'Short Pass', email: email(), password: 'x'.repeat(RULES.MIN_PASSWORD_LENGTH - 1) });
    await expect(fieldError(page, TID.auth.registerPassword)).toHaveText(`Use at least ${RULES.MIN_PASSWORD_LENGTH} characters.`);
    await expect(page).toHaveURL(ROUTES.register);
    expect(sent).toHaveLength(0);
  });

  test('a password with exactly the minimum length is accepted (boundary)', async ({ page }) => {
    await openSignUp(page);
    await fillSignUp(page, { role: 'bidder', displayName: 'Boundary', email: email(), password: 'x'.repeat(RULES.MIN_PASSWORD_LENGTH) });
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Boundary');
  });

  test('empty fields: every required field is flagged and nothing is sent (VALIDATION_FAILED)', async ({ page }) => {
    const sent = countRequests(page, 'POST', API.authRegister);
    await openSignUp(page);
    await page.getByTestId(TID.auth.registerSubmit).click();

    // an empty display name violates the 2-character minimum, so the message is the "too short" one
    await expect(fieldError(page, TID.auth.registerName)).toHaveText(/at least 2 characters|required/i);
    await expect(fieldError(page, TID.auth.registerEmail)).toBeVisible();
    await expect(fieldError(page, TID.auth.registerPassword)).toBeVisible();
    await expect(page).toHaveURL(ROUTES.register);
    expect(sent).toHaveLength(0);
  });

  test('a display name that is too short and a malformed email are flagged', async ({ page }) => {
    await openSignUp(page);
    await fillSignUp(page, { displayName: 'A', email: 'not-an-email', password: PASSWORD });
    await expect(fieldError(page, TID.auth.registerName)).toHaveText('Use at least 2 characters.');
    await expect(fieldError(page, TID.auth.registerEmail)).toHaveText('Enter a valid email address.');
    await expect(fieldError(page, TID.auth.registerPassword)).toHaveCount(0);
  });

  test('field errors clear once the form is corrected and resubmitted', async ({ page }) => {
    await openSignUp(page);
    await page.getByTestId(TID.auth.registerSubmit).click();
    await expect(fieldError(page, TID.auth.registerName)).toBeVisible();
    await fillSignUp(page, { role: 'bidder', displayName: 'Fixed Form', email: email(), password: PASSWORD });
    await expect(page).toHaveURL(ROUTES.home);
    await expect(page.getByTestId(TID.layout.userMenu)).toContainText('Fixed Form');
  });

  test('a signed-in user opening the sign-up page is sent away instead of seeing the form', async ({ bidderA }) => {
    await bidderA.page.goto(ROUTES.register);
    await expect(bidderA.page).toHaveURL(ROUTES.home);
    await expect(bidderA.page.getByTestId(TID.page.signUp)).toHaveCount(0);
  });
});

test.describe('UC01 sign-up: server-side validation (the API never trusts the form)', () => {
  const base = () => ({ displayName: 'Api User', email: email(), password: PASSWORD, role: 'bidder' });

  test('short password -> 400 VALIDATION_FAILED listing the field', async ({ visitorApi }) => {
    const res = await visitorApi.post(API.authRegister, { ...base(), password: 'short' });
    expect(res.status).toBe(400);
    expect(errorCode(res)).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(res.body.data)).toContain('password');
  });

  test('empty body -> VALIDATION_FAILED', async ({ visitorApi }) => {
    const res = await visitorApi.post(API.authRegister, {});
    expect(errorCode(res)).toBe('VALIDATION_FAILED');
  });

  test('empty display name, bad email and unknown role -> VALIDATION_FAILED, nothing is created', async ({ visitorApi, db }) => {
    const mail = email();
    for (const bad of [{ displayName: '' }, { email: 'nope' }, { role: 'superuser' }, { role: '' }]) {
      const res = await visitorApi.post(API.authRegister, { ...base(), email: mail, ...bad });
      expect(errorCode(res), JSON.stringify(bad)).toBe('VALIDATION_FAILED');
    }
    expect(await db.userByEmail(mail)).toBeNull();
  });

  test('duplicate email -> 409 EMAIL_ALREADY_REGISTERED, also when written with other casing', async ({ visitorApi }) => {
    const existing = await createUser({ role: 'bidder' });
    for (const mail of [existing.email, existing.email.toUpperCase()]) {
      const res = await visitorApi.post(API.authRegister, { ...base(), email: mail });
      expect(res.status).toBe(409);
      expect(errorCode(res)).toBe('EMAIL_ALREADY_REGISTERED');
    }
  });

  test('a successful sign-up returns the public user (no password data) and starts a session', async () => {
    const api = new ApiClient();
    const res = await api.post(API.authRegister, base());
    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(['displayName', 'id', 'permissions', 'role']);
    expect(api.cookie('session')).toBeTruthy();
    expect((await api.me())?.role).toBe('bidder');
  });
});
