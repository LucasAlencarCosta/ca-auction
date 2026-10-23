import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { SESSION_COOKIE, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { ApiClient } from '../support/api';
import { CatalogControl } from '../support/catalog';
import { ClockControl } from '../support/clock';
import { TestDb } from '../support/db';
import { API_URL, REPO_ROOT, TURNSTILE_TEST_TOKEN, WEB_URL } from '../support/env';
import { createUser, type Role, type TestUser } from '../support/scenarios';
import { clearCaption, prepareDemoPage, step } from './helpers';

/**
 * Shared kit of the narrated demo specs (one spec = one video, one recorded page).
 *  - every test starts from the base seed (`POST /api/test/reset`) and restores clock + catalog mode afterwards;
 *  - the recorded `page` is the main actor; other people act through `ApiClient` (no browser) and are narrated with a caption;
 *  - at the end the raw video is copied to docs/delivery/videos/webm/NN-name.webm (Playwright wipes its outputDir on every run);
 *    `e2e/demo/render.sh` turns those into MP4 files.
 */
export { expect, step, clearCaption };

export const clock = new ClockControl();
export const catalog = new CatalogControl();

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const WEBM_DIR = path.join(REPO_ROOT, 'docs', 'delivery', 'videos', 'webm');
export const DEMO_PASSWORD = 'Demo@12345';

interface Fixtures {
  /** Resets the world before the test and restores the global state after it. */
  fresh: void;
  saveVideo: void;
  db: TestDb;
}

export const test = base.extend<Fixtures>({
  fresh: [async ({}, use, testInfo) => {
    testInfo.setTimeout(300_000);
    const res = await fetch(`${API_URL}/api/test/reset`, { method: 'POST' });
    if (res.status !== 204) throw new Error(`POST /api/test/reset -> ${res.status}`);
    await clock.reset();
    await catalog.reset();
    await use();
    await clock.reset().catch(() => undefined);
    await catalog.reset().catch(() => undefined);
  }, { auto: true }],

  db: async ({}, use) => {
    const db = new TestDb();
    await use(db);
    await db.close();
  },

  // Same page, plus: when the test is over, close it and keep its video under a stable name.
  page: async ({ page, fresh }, use) => {
    void fresh;
    page.setDefaultTimeout(15_000);
    await prepareDemoPage(page); // caption machinery is in place before the first navigation
    await use(page);
  },
  // (video saving lives in the teardown below so that it also runs when the test fails)
  saveVideo: [async ({ page }, use, testInfo) => {
    await use();
    const name = path.basename(testInfo.file).replace(/\.demo\.spec\.ts$/, '');
    const video = page.video();
    await page.close();
    if (video) {
      const failed = testInfo.status !== testInfo.expectedStatus;
      const dir = failed ? path.join(WEBM_DIR, 'failed') : WEBM_DIR;
      fs.mkdirSync(dir, { recursive: true });
      await video.saveAs(path.join(dir, `${name}.webm`));
    }
  }, { auto: true }],
});

/** Cookies that make `context` a signed-in browser of `user` (session + read pass), as the E2E fixtures do. */
export async function signInContext(context: BrowserContext, user: TestUser) {
  await user.api.ensureReadPass();
  const cookies = [SESSION_COOKIE, TURNSTILE_PASS_COOKIE].flatMap((name) => {
    const value = user.api.cookie(name);
    return value ? [{ name, value, url: WEB_URL, httpOnly: true, sameSite: 'Lax' as const }] : [];
  });
  await context.addCookies(cookies);
}

/** A person who acts through the API only (narrated with captions in the video). */
export async function person(role: Role, displayName: string, balanceCents = 0, db?: TestDb): Promise<TestUser> {
  return createUser({ role, displayName, balanceCents, db });
}

/** A seeded demo user signed in through the API. */
export async function demoUser(email: string, role: Role, displayName: string): Promise<TestUser> {
  const api = new ApiClient();
  const me = await api.login(email, DEMO_PASSWORD);
  return { id: me.id, email, password: DEMO_PASSWORD, displayName, role, api };
}

/** Gives the browser a fresh read pass after the server clock jumped (the pass lives 4 minutes of SERVER time). */
export async function renewPass(context: BrowserContext) {
  const res = await context.request.post(`${WEB_URL}/api/turnstile/verify`, { data: { token: TURNSTILE_TEST_TOKEN } });
  expect(res.status()).toBe(204);
}

/**
 * Moves the server clock keeping the browser usable: first to just before `target`, renews the pass, then crosses it.
 * `target` is an epoch ms or a Date.
 */
export async function jumpTo(context: BrowserContext, target: number | Date) {
  const t = typeof target === 'number' ? target : target.getTime();
  await clock.setNow(new Date(t - 2_000));
  await renewPass(context);
  await clock.setNow(new Date(t));
}

/** Moves the clock so `remainingMs` are left before `endsAt` (renewing the pass of the recorded browser). */
export async function leaveRemaining(context: BrowserContext, endsAt: string, remainingMs: number) {
  await jumpTo(context, new Date(endsAt).getTime() - remainingMs);
}

export async function waitForSocket(page: Page) {
  await expect(page.getByTestId('auctions-connection')).toHaveAttribute('data-state', 'connected', { timeout: 20_000 });
}

export const amountText = (cents: number) => (cents / 100).toFixed(2);

/** `YYYY-MM-DD` / `HH:mm` of an instant in the browser's time zone (what date and time inputs hold). */
export function localParts(page: Page, ms: number): Promise<{ date: string; time: string }> {
  const rounded = Math.ceil(ms / MINUTE) * MINUTE;
  return page.evaluate((t) => {
    const d = new Date(t);
    const p = (n: number) => String(n).padStart(2, '0');
    return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` };
  }, rounded);
}
