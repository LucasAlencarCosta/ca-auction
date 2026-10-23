import type { Locator, Page } from '@playwright/test';
import { TID, byTid } from '../../support/selectors';
import { ROUTES } from '../../support/selectors';
import type { Role } from '../../support/scenarios';

/** Error text shown under a form field (FormField renders it as role="alert" inside the `.field` wrapper). */
export function fieldError(page: Page, controlTestId: string): Locator {
  return page.locator('.field').filter({ has: page.getByTestId(controlTestId) }).getByRole('alert');
}

export interface SignUpValues { role?: Role; displayName?: string; email?: string; password?: string }

/** Fills (and optionally submits) the sign-up form. Fields that are `undefined` are left untouched. */
export async function fillSignUp(page: Page, v: SignUpValues, submit = true) {
  if (v.role) await page.getByTestId(`${TID.auth.registerRolePrefix}${v.role}`).click();
  if (v.displayName !== undefined) await page.getByTestId(TID.auth.registerName).fill(v.displayName);
  if (v.email !== undefined) await page.getByTestId(TID.auth.registerEmail).fill(v.email);
  if (v.password !== undefined) await page.getByTestId(TID.auth.registerPassword).fill(v.password);
  if (submit) await page.getByTestId(TID.auth.registerSubmit).click();
}

export async function openSignUp(page: Page, next?: string) {
  await page.goto(next ? `${ROUTES.register}?next=${encodeURIComponent(next)}` : ROUTES.register);
  await page.getByTestId(`${TID.auth.registerRolePrefix}bidder`).waitFor(); // roles are loaded from the API
}

export async function openSignIn(page: Page, next?: string) {
  await page.goto(next ? `${ROUTES.login}?next=${encodeURIComponent(next)}` : ROUTES.login);
  await page.getByTestId(TID.auth.loginForm).waitFor();
}

export async function fillSignIn(page: Page, email: string, password: string, submit = true) {
  await page.getByTestId(TID.auth.loginEmail).fill(email);
  await page.getByTestId(TID.auth.loginPassword).fill(password);
  if (submit) await page.getByTestId(TID.auth.loginSubmit).click();
}

/** Counts API write requests to a path made by the page (to prove client-side validation sent nothing). */
export function countRequests(page: Page, method: string, pathSuffix: string) {
  const seen: string[] = [];
  page.on('request', (r) => { if (r.method() === method && new URL(r.url()).pathname.endsWith(pathSuffix)) seen.push(r.url()); });
  return seen;
}

export const navLink = (page: Page, name: string) => byTid(page, 'layout', `nav-${name}`);
