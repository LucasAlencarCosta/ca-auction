# Testing

Rules: BR-QA-01..12. Every business rule (`BR-*`) and acceptance criterion needs at least one automated test, and the rule ID is cited in the test name or a comment. Decision record for the tooling: [ADR-009](adr/ADR-009-swc-jest.md), [ADR-012](adr/ADR-012-test-endpoints-test-mode.md), [ADR-005](adr/ADR-005-server-clock.md).

## 1. Strategy

```mermaid
flowchart TB
  subgraph E2E["E2E: Playwright (few, slow, real stack)"]
    E["UC01..UC27 through the browser: web + API + PostgreSQL, Turnstile test keys,\ncontrolled clock and external catalog, tampering by direct SQL"]
  end
  subgraph INT["API integration: Jest + SWC + real PostgreSQL (many, fast)"]
    I["Full Nest app per suite on an isolated database:\nHTTP (supertest), Socket.IO (socket.io-client), transactions, locks, concurrency"]
  end
  subgraph UNIT["Pure unit: Jest (very fast)"]
    U["chain.ts, wallet.ts, bid-rules, turnstile rules, handshake helpers,\nshared rules (lotState, computeExtension)"]
  end
  subgraph WEB["Web unit: Vitest + Testing Library (front-end pass)"]
    W["components, hooks, i18n parity test"]
  end
  UNIT --> INT --> E2E
  WEB --> E2E
```

| Layer | Tool | Runs against | What it proves | Where |
|---|---|---|---|---|
| Pure unit | Jest + SWC | nothing (no DB) | algorithms and rule helpers | `audit/__tests__/chain.spec.ts`, `payments/__tests__/wallet-rules.spec.ts`, helper tests inside `realtime.spec.ts` and `turnstile.spec.ts` |
| API integration | Jest + SWC + supertest | real PostgreSQL (per-suite copy of a template) | each business rule through the real HTTP/WS surface, including locks and concurrency | `apps/api/src/domains/*/__tests__`, `apps/api/test/*.spec.ts` |
| E2E | Playwright | real API + web + PostgreSQL `leiloes_e2e` | the user journeys UC01..UC27, success and every refusal | `e2e/tests` (383 tests) |
| Web unit | Vitest + Testing Library | jsdom | components, hooks, i18n key parity, Turnstile and socket clients | `apps/web/src` |
| Shared unit | Vitest | nothing | contract helpers: rules, money, default roles, error catalog | `packages/shared/test` |

Only two things are ever simulated: the **clock** (BR-QA-06) and the **external item API** (BR-QA-07), plus Cloudflare, which is replaced in Jest by a fake `fetch` and uses Cloudflare's own test keys in E2E (BR-QA-12). The database is never mocked.

## 2. API tests: Jest + SWC

### Setup

- `apps/api/jest.config.js`: `@swc/jest` transform (target `es2022`, TypeScript with decorators, `legacyDecorator` + `decoratorMetadata` so Nest dependency injection works, `keepClassNames`), CommonJS output, `testMatch` for `src/**/*.spec.ts` and `test/**/*.spec.ts`, `testTimeout` 30 s, `maxWorkers` 4.
- `moduleNameMapper` points `@leiloes/shared` to `packages/shared/src/index.ts`, so tests run against the shared source with no build step.
- `setupFiles: test/env.ts` sets defaults **before** any module loads: `TURNSTILE_ENFORCE=0` (so other domains' tests need no Cloudflare), `TEST_MODE=1`, `SETTLEMENT_TICKER=0` (tests drive settlement explicitly). Specs that test Turnstile or the handshake turn enforcement back on; the config is read on demand (`cfg()`), so changing `process.env` inside a test works.
- SWC strips types without checking them: run `npm run typecheck -w @leiloes/api` separately.

### Template database and per-suite isolation

```mermaid
flowchart LR
  M["prisma/migrations"] -->|"npm run db:template -w @leiloes/api"| T[("leiloes_template")]
  T -->|"CREATE DATABASE ... TEMPLATE"| S1[("leiloes_t_ab12cd34ef")]
  T -->|"CREATE DATABASE ... TEMPLATE"| S2[("leiloes_t_56789abcde")]
  S1 --> A1["suite 1: createTestApp()"]
  S2 --> A2["suite 2: createTestApp()"]
  A1 -->|"close(): DROP DATABASE ... WITH (FORCE)"| X[" "]
```

- `scripts/db-template.js` (`npm run db:template -w @leiloes/api`) drops and recreates `leiloes_template` and runs `prisma migrate deploy` on it. **Re-run it after every new migration.**
- `test/db.ts` `createTestDb()` creates `leiloes_t_<random>` from the template (cheaper than running migrations each time), so every suite gets a fresh migrated schema, including the partial unique index and the wallet CHECK. `drop()` removes it. Nobody may be connected to the template while it is copied.
- Server for the admin connection: `TEST_DB_ADMIN_URL` (default `postgresql://lucascosta@localhost:5432`).

### `createTestApp()` (`apps/api/test/app.ts`)

```ts
const t = await createTestApp({ TURNSTILE_ENFORCE: '1' }); // optional env overrides
// t.app        INestApplication (global prefix 'api', cookie-parser, AllExceptionsFilter: same as main.ts)
// t.http()     supertest against the app, no cookies
// t.agent()    supertest agent that keeps cookies
// t.prisma     PrismaService on the suite database
// t.clock      ClockService (spy on now() to freeze time)
await t.close(); // closes the app and drops the database
```

Real-time suites additionally call `await t.app.listen(0)` and connect with `socket.io-client`.

### Helpers

| Helper | File | Purpose |
|---|---|---|
| `signup(t, 'bidder' \| 'auctioneer', over?)` | `test/helpers.ts` | registers a user through the API, returns `{ agent, user, email }` with the session cookie in the agent |
| `fund(t, userId, cents)` | `test/helpers.ts` | credits a wallet directly in the database (bypasses deposit rules) |
| `createLotWithBids(t, opts)` | `test/audit-fixtures.ts` | builds a seller, bidders, a lot and its audit history **directly** through Prisma + `AuditService.append` under the lot lock; steps `bid`, `extend`, `cancel`, `close`; returns ids, users, entries |
| `freezeClock(t, at?)`, `createLot`, `T0`, `MIN` | `auctions/__tests__/bidding.test-kit.ts` | freezes `t.clock.now()` at `2030-01-01T12:00:00Z` so time rules are exact |
| `stubCatalog(t)`, `lotBody(t, over?)` | `auctions/__tests__/lots-support.ts` | replaces `CatalogService.snapshotFor`; valid `POST /lots` body |
| `people(t)`, `liveLot(t, ...)`, `passEnd(t)` | `auctions/__tests__/settlement-support.ts` | recognizable names to prove privacy; lots with funded bidders |
| fake Cloudflare | inside `security/__tests__/turnstile.spec.ts` | `jest.spyOn(global, 'fetch')` implementing single-use tokens and failure modes |

### Conventions

- One `describe` per feature; test names state the rule: `it('BR-SETTLE-03: closing twice (sequential) settles once', ...)`.
- Time-based rules never wait: freeze or advance the clock (`jest.spyOn(t.clock, 'now')` or `t.clock.advance(ms)`).
- Concurrency is tested with `Promise.all` over real transactions, not mocks.
- Never hard-code the order of a concurrent outcome; assert the invariant (exactly one accepted, balances consistent).
- No Portuguese in code, names or messages (hard rule).

## 3. Coverage map by domain

Counts are the number of declared `it(...)` in each spec (`it.each` expands at run time). Jest total today: 24 suites, 335 tests (334 run, 1 skipped: the live Scryfall contract, `RUN_LIVE=1`).

| Domain | Spec files | Declared tests | Rules covered (examples) |
|---|---|---|---|
| kernel / boot | `test/smoke.spec.ts`, `src/__tests__/config.spec.ts` | 2 + 7 | BR-TIME-04 (`/api/time`), BR-RBAC-02 (base roles), production safety guard `assertSafeConfig` (G9) |
| traceability / tooling | `test/traceability.spec.ts` | 9 | BR-QA-01 (every `BR-*` of requirements.md is cited in code and in a test), BR-QA-02/03/04/05/08/11 (tooling wiring) |
| auth | `auth.spec.ts` | 9 | BR-USER-01/02/03/04, BR-RBAC-02/03/04/05/08, single credentials message; RBAC by data only: a role and permissions created as DB rows reach `/auth/me` and the guard without code changes, a grant applies on the next request, `publicSignup=false` is rejected at sign-up, no admin/recovery route exists |
| security | `turnstile.spec.ts` | 29 | BR-SEC-01..09, UC27 |
| payments | `payments.spec.ts`, `wallet-rules.spec.ts` | 24 + 6 | BR-WALLET-01..08 |
| catalog | `catalog.spec.ts` | 26 | BR-EXT-01..05, BR-QA-07, BR-LOT-10 badge |
| audit | `audit.spec.ts`, `chain.spec.ts` | 33 + 16 | BR-AUD-01..08, BR-PRIV-01/02, UC18/19 |
| auctions: lots | `lots-create.spec.ts`, `lots-cancel.spec.ts`, `lots-showcase.spec.ts`, `lots-seller-panel.spec.ts` | 17 + 13 + 15 + 8 | BR-LOT-01..11, BR-SETTLE-07, UC07..10 |
| auctions: bidding | `bidding.spec.ts`, `bidding-time.spec.ts`, `bidding-concurrency.spec.ts`, `viewer-standing.spec.ts` | 25 + 6 + 5 + 5 | BR-BID-01..11 (BR-BID-11: single viewer-ranking function), BR-TIME-01..03, BR-WALLET-03..06, BR-PERF-01/06 (public reads while a bid holds the lot lock), UC12..14 |
| auctions: settlement | `settlement.spec.ts`, `settlement-ticker.spec.ts`, `settlement-receipts.spec.ts` | 12 + 4 + 10 | BR-SETTLE-01..06, BR-TIME-05, BR-PRIV-01, UC15..17 |
| realtime | `realtime.spec.ts` | 19 | BR-PERF-03, BR-SEC-05, UC21 |
| testing | `testing.spec.ts` | 8 | BR-QA-06/08 (reset, clock, 404 outside TEST_MODE), `run-closer` really closes a due lot (BR-TIME-05, BR-SETTLE-01) |
| seed | `src/seed/__tests__/seed.spec.ts` | 12 | demo scenario shape, wallet invariants, INTACT audit chains, receipt privacy, idempotence, `/api/test/reset`, and the three-step tampering walkthrough used in the README (BR-AUD-03/04/06) |
| shared contract | `packages/shared/test/*.test.ts` (Vitest, `npm test -w @leiloes/shared`) | 38 | `lotState`, `minAcceptableBid`, `computeExtension` with the 10 min cap (BR-TIME-01/02), money parse/format, default roles, error catalog |
| web unit | `apps/web/src/**/*.test.{ts,tsx}` (Vitest + Testing Library, `npm test -w @leiloes/web`) | 50 files, 479 tests | BR-QA-02, i18n parity (32), components, hooks, `lib/turnstile.ts` (15), `lib/socket.ts` (10) |
| E2E | `e2e/tests/**` (Playwright, 383 tests), `e2e/demo` (videos) | 383 | UC01..UC27, UC28 (language), accessibility; see section 4 |

The rule-to-test traceability matrix (every `BR-*`) is maintained under `docs/delivery`.

Known gap in the API suite: BR-SEC-04 "token already used" and Cloudflare-down behaviour run only against a simulated Cloudflare (Jest), because Cloudflare's test keys cannot produce them in E2E.

## 4. E2E: Playwright

### Layout and config (`e2e/`)

| Path | Content |
|---|---|
| `playwright.config.ts` | projects, web servers, timeouts |
| `tests/` | regular specs (project `chromium`); convention `tests/<group>/ucNN-<slug>.spec.ts` |
| `demo/` | narrated recordings (project `demo`), `*.demo.spec.ts`, `helpers.ts` (captions) |
| `support/` | fixtures, API client, DB access, clock/catalog control, gate, scenarios, selectors, card pool |

- Project `chromium`: parallel, trace and screenshot **on failure** (BR-QA-11), `video: off`. Timeout 45 s per test, `expect` timeout 7 s. In CI: `forbidOnly`, 1 retry, 2 workers.
- Webservers started by Playwright (reused if already running, outside CI):
  - **API** on `:3201`: `npm run build:shared && npm run build -w @leiloes/api && node e2e/support/prepare-db.cjs && node apps/api/dist/main.js` with `TEST_MODE=1`, `TURNSTILE_ENFORCE=1`, Cloudflare **test** secret, `COOKIE_SECURE=0`, `DATABASE_URL=.../leiloes_e2e`. `prepare-db.cjs` **drops and recreates `leiloes_e2e`** and applies migrations; it refuses to touch any other database name. (The database step lives in the API command because the API must not boot before the database exists.)
  - **Web** on `:5201`: `npx vite --port 5201 --strictPort` with `VITE_API_TARGET` (proxy for `/api` and `/socket.io`) and `VITE_TURNSTILE_SITE_KEY` (test site key).
- `globalSetup` calls `POST /api/test/reset` (wipe + demo seed, see [domains.md](domains.md#seed-srcseed)) and resets the clock, so every run starts from a known state.
- Environment constants (ports, database, keys, dummy token `XXXX.DUMMY.TOKEN.XXXX`) are in `support/env.ts`; admin DB server override: `E2E_DB_ADMIN_URL`.

### Fixtures (`support/fixtures.ts`)

| Fixture | Meaning |
|---|---|
| `page`, `context` | Playwright defaults: an anonymous visitor |
| `auctioneer`, `bidderA`, `bidderB` | `Actor { user, context, page }`: user created through the real API, signed in (session + read-pass cookies injected) in its **own browser context** (BR-QA-09). Bidders start with `bidderBalanceCents` (default R$ 10,000.00, overridable with `test.use`) |
| `newActor({ role, balanceCents?, signedIn? })` | factory for more actors |
| `clock` | `now()`, `setNow(date)`, `advance(ms)`, `reset()`, `runCloser()`; **exclusive** (see gate) |
| `catalog` | `setMode('normal' \| 'down' \| 'rate_limited' \| 'no_image' \| 'no_title', missingIds?)`; exclusive |
| `db` | `TestDb`: SQL reads and tampering helpers (worker scoped) |
| `visitorApi` | anonymous `ApiClient` |
| `signUpThroughUi(page, opts)` | fills the real sign-up form (UC01) |

Failure artifacts for extra contexts: a screenshot is attached when the test fails; Playwright's trace already spans all contexts.

### Clock and catalog control, and the gate

The clock and the catalog mode are **global to the API process**, so tests that change them cannot run alongside others. `support/gate.ts` is a cross-process reader/writer lock stored in a temp directory: every test holds a **shared** lock (run in parallel); a test that requests the `clock` or `catalog` fixture upgrades to **exclusive** (waits for running tests, blocks new ones, restores real time or `normal` mode afterwards). Consequences for authors:

- Tests that do not use `clock`/`catalog` must tolerate the real clock: keep lots long (default duration 3 hours) so they never end by accident.
- Never call `clock.resetAll()` (full wipe) inside tests.
- Every test creates its own users and lots (`createUser`, `createLot`) and uses a distinct item from `CARD_POOL` per active lot (BR-LOT-10), so tests are independent and parallel-safe (BR-QA-08).
- Time travel helpers: `openLot` (clock just past `startsAt`), `leaveRemaining(clock, lot, ms)` (position the clock before the **current** end; re-read the lot after extensions), `endLot` (clock just past the end, run the closer, re-read the lot).

### Data and tampering helpers

- `support/api.ts` `ApiClient`: HTTP client with a cookie jar; adds the Turnstile test token to every write and obtains/renews `ts_pass` on demand; `get/post` return `{ status, ok, body }` for refusal assertions (`errorCode(res)`), `getJson/postJson` throw `ApiRequestError`.
- `support/scenarios.ts`: `createUser`, `fund` (bidders deposit through the API, with idempotency keys; other roles via `db`), `createLot`/`postLot`, `placeBid`/`tryBid`, time travel helpers.
- `support/db.ts` `TestDb` (direct SQL through `pg`): reads (`wallet`, `bids`, `auditEntries`, `receipt`, `lot`...) and **tampering** for UC18 (BR-QA-10): `changeBidAmount`, `swapBidder`, `changeBidTime`, `deleteBid`, `deleteMiddleBid`, `deleteLastBid`, `insertBid`, `swapOrder`, each with a target `'bids' | 'audit' | 'both'`. By design they never touch `lots.chainHead` / `receipts.chainHead`, which is what lets the audit catch removals. SQL equivalents for humans: [audit-integrity.md](audit-integrity.md#4-sql-tamper-recipes-for-evaluators).
- `support/selectors.ts`: `data-testid="<domain>-<element>"` registry (`TID`) and `ROUTES`; add ids there when the web exposes them.

### Demo videos

`npm run demo -w @leiloes/e2e` runs project `demo`: 1280x800, `slowMo` 250 ms, one worker, video always on, timeout 180 s, raw output to `docs/delivery/videos/raw`. `demo/helpers.ts` provides `step(page, text)` (an on-page caption banner that survives navigation and holds long enough to read), `highlight(locator)`, `pause`, `clearCaption`. Demos are specs like any other (they create their own data through the fixtures), so they double as smoke tests of the happy paths.

## 5. How to run

```bash
# one-time / after every migration
npm run db:template -w @leiloes/api

# API unit + integration
npm test -w @leiloes/api
npm test -w @leiloes/api -- bidding.spec          # one file (pattern)
npm test -w @leiloes/api -- -t "BR-SETTLE-03"     # by test name
npm run typecheck -w @leiloes/api                 # SWC does not type-check

# web unit
npm test -w @leiloes/web

# shared contract unit
npm test -w @leiloes/shared

# E2E (starts API on :3201 and web on :5201 itself)
npm test -w @leiloes/e2e
npm run test:ui -w @leiloes/e2e                   # Playwright UI mode
npx playwright test --list                        # in e2e/: list without starting servers
cd e2e && npx tsc --noEmit                        # type-check specs

# demo videos
npm run demo -w @leiloes/e2e

# everything, one command (BR-QA-11): shared, api, web, then e2e (stops at the first failure)
npm test
```

Prerequisites: PostgreSQL 16 on `localhost:5432` with role `lucascosta`; databases `leiloes` (dev), `leiloes_template` (Jest), `leiloes_e2e` (E2E, recreated on every run). After changing `packages/shared`, run `npm run build:shared` (E2E does it for you).

An E2E failure leaves `playwright-report/` (HTML report) and `test-results/` (trace, screenshots) in `e2e/`.

## 6. How to add tests

### An API test

1. Pick the domain's `__tests__` folder; reuse its support kit before writing new setup.
2. Boot the app once per suite: `beforeAll(async () => { t = await createTestApp(); })` and `afterAll(() => t.close())`.
3. Arrange with helpers (`signup`, `fund`, `createLotWithBids`, `freezeClock`), act through `t.http()` / `agent.post(...)` or the service, assert the HTTP status, the `code` and `data`, **and the side effects** (wallet, ledger, audit view).
4. Cite the rule ID in the test name. For refusals assert nothing changed.
5. For a new migration, run `npm run db:template -w @leiloes/api` first.

### An E2E test

1. Create `e2e/tests/<group>/ucNN-<slug>.spec.ts`, import `test`/`expect` from `../../support/fixtures`.
2. Use `auctioneer`, `bidderA`, `bidderB` or `newActor`; create lots with `createLot` (long duration unless you use `clock`).
3. Select elements by `byTid`/`TID`; translate nothing: assert i18n-stable things (test ids, numbers) or use the English locale (`locale: 'en-US'` in config).
4. Need time? request the `clock` fixture (exclusive), never `waitForTimeout` for business time.
5. Need a tampered history? use `db.*` helpers, then reload the audit page and assert the status test id.

### A new business rule

Give it a `BR-*` ID in `docs/product/requirements.md`, cite the ID in the code comment where it is enforced and in at least one test name, and update the traceability matrix in `docs/delivery`.
