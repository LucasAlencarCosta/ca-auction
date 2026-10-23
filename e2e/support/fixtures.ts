import { test as base, expect, type BrowserContext, type Page, type TestInfo } from '@playwright/test';
import { SESSION_COOKIE, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { ApiClient } from './api';
import { CatalogControl } from './catalog';
import { ClockControl } from './clock';
import { TestDb } from './db';
import { DEFAULT_PASSWORD, WEB_URL } from './env';
import { Gate } from './gate';
import { ROUTES, TID } from './selectors';
import { createUser, type Role, type TestUser } from './scenarios';

/** A signed-in person: API identity + its OWN browser context and page (BR-QA-09: separate contexts for concurrent users). */
export interface Actor {
  user: TestUser;
  context: BrowserContext;
  page: Page;
}

export interface NewActorOptions {
  role: Role;
  balanceCents?: number;
  displayName?: string;
  /** Sign in the browser (session + read pass cookies). Default true. */
  signedIn?: boolean;
}

interface TestFixtures {
  /** Auto fixture: shared lock so tests run in parallel; upgraded to exclusive by `clock`/`catalog`. */
  gate: Gate;
  /** Server clock control. Using it makes the test EXCLUSIVE (waits for the others, restores real time at the end). */
  clock: ClockControl;
  /** External catalog simulation. Exclusive like `clock`; mode restored to normal at the end. */
  catalog: CatalogControl;
  /** Anonymous API client (visitor) with its own jar. */
  visitorApi: ApiClient;
  /** Factory for extra actors (bidderC, other auctioneer...), closed automatically. */
  newActor: (opts: NewActorOptions) => Promise<Actor>;
  /** Signed-in auctioneer in its own browser context. */
  auctioneer: Actor;
  /** Signed-in bidders with `bidderBalanceCents`, each in a separate browser context. */
  bidderA: Actor;
  bidderB: Actor;
}

interface TestOptions {
  bidderBalanceCents: number;
}

interface WorkerFixtures {
  /** Direct SQL access to leiloes_e2e (reads + tampering). */
  db: TestDb;
}

export const test = base.extend<TestFixtures & TestOptions, WorkerFixtures>({
  bidderBalanceCents: [1_000_000, { option: true }], // R$ 10,000.00

  db: [async ({}, use) => {
    const db = new TestDb();
    await use(db);
    await db.close();
  }, { scope: 'worker' }],

  gate: [async ({}, use) => {
    const gate = new Gate();
    await gate.shared();
    await use(gate);
    await gate.release();
  }, { auto: true, timeout: 960_000 }],

  clock: [async ({ gate }, use) => {
    await gate.exclusive();
    const clock = new ClockControl();
    await clock.reset();
    await use(clock);
    await clock.reset();
  }, { timeout: 960_000 }],

  catalog: [async ({ gate }, use) => {
    await gate.exclusive();
    const catalog = new CatalogControl();
    await catalog.reset();
    await use(catalog);
    await catalog.reset();
  }, { timeout: 960_000 }],

  visitorApi: async ({}, use) => { await use(new ApiClient()); },

  newActor: async ({ browser, baseURL, locale, viewport, video, db }, use, testInfo) => {
    const created: { actor: Actor; stop: () => Promise<void> }[] = [];
    const recordVideo = (typeof video === 'string' ? video : video?.mode) === 'on';
    await use(async (opts) => {
      const user = await createUser({ role: opts.role, balanceCents: opts.balanceCents, displayName: opts.displayName, db });
      if (opts.signedIn !== false) await user.api.ensureReadPass();
      const context = await browser.newContext({
        baseURL: baseURL ?? WEB_URL,
        locale: locale ?? 'en-US',
        viewport: viewport ?? { width: 1280, height: 800 },
        ...(recordVideo ? { recordVideo: { dir: testInfo.outputDir, size: { width: 1280, height: 800 } } } : {}),
      });
      if (opts.signedIn !== false) {
        const cookies = [SESSION_COOKIE, TURNSTILE_PASS_COOKIE].flatMap((name) => {
          const value = user.api.cookie(name);
          return value ? [{ name, value, url: baseURL ?? WEB_URL, httpOnly: true, sameSite: 'Lax' as const }] : [];
        });
        await context.addCookies(cookies);
      }
      const page = await context.newPage();
      const actor: Actor = { user, context, page };
      created.push({ actor, stop: () => stopActor(actor, opts.displayName ?? user.displayName, testInfo) });
      return actor;
    });
    for (const c of created) await c.stop();
  },

  auctioneer: async ({ newActor }, use) => { await use(await newActor({ role: 'auctioneer', displayName: 'E2E Auctioneer' })); },
  bidderA: async ({ newActor, bidderBalanceCents }, use) => { await use(await newActor({ role: 'bidder', balanceCents: bidderBalanceCents, displayName: 'E2E Bidder A' })); },
  bidderB: async ({ newActor, bidderBalanceCents }, use) => { await use(await newActor({ role: 'bidder', balanceCents: bidderBalanceCents, displayName: 'E2E Bidder B' })); },
});

/** Failure artifacts for extra contexts: Playwright's trace already covers every context from `browser`; add a screenshot, then close. */
async function stopActor(actor: Actor, label: string, testInfo: TestInfo) {
  const failed = testInfo.status !== testInfo.expectedStatus;
  const slug = label.replace(/\W+/g, '-').toLowerCase();
  try {
    if (failed && !actor.page.isClosed()) await testInfo.attach(`${slug}-screenshot`, { body: await actor.page.screenshot(), contentType: 'image/png' });
  } catch { /* page already closed */ }
  await actor.context.close();
}

/** Signs up a new user through the real UI form (UC01) and leaves the page signed in. Returns the credentials used. */
export async function signUpThroughUi(page: Page, opts: { role?: Role; displayName?: string; email?: string; password?: string } = {}) {
  const role = opts.role ?? 'bidder';
  const email = opts.email ?? `ui-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}@example.test`;
  const displayName = opts.displayName ?? `UI ${role} ${Math.random().toString(16).slice(2, 6)}`;
  const password = opts.password ?? DEFAULT_PASSWORD;
  await page.goto(ROUTES.register);
  await page.getByTestId(`${TID.auth.registerRolePrefix}${role}`).click();
  await page.getByTestId(TID.auth.registerName).fill(displayName);
  await page.getByTestId(TID.auth.registerEmail).fill(email);
  await page.getByTestId(TID.auth.registerPassword).fill(password);
  await page.getByTestId(TID.auth.registerSubmit).click();
  return { email, password, displayName, role };
}

export { expect };
