# E2E (Playwright)

End-to-end tests against the REAL stack: API (NestJS, `TEST_MODE=1`), web (Vite) and PostgreSQL (`leiloes_e2e`).
Only two things are simulated: the **clock** (`/api/test/clock`) and the **external catalog** (`/api/test/catalog`). Turnstile uses Cloudflare's test keys.

## Running
```bash
npm test -w @leiloes/e2e            # regular tests (project chromium), HTML report in e2e/playwright-report
npm run test:ui -w @leiloes/e2e     # Playwright UI mode
npm run demo -w @leiloes/e2e        # narrated demo videos (project demo, 1 worker) -> docs/delivery/videos/raw
npx playwright test --list          # list tests (does not start servers)
cd e2e && npx tsc --noEmit          # type-check specs and helpers
```
`playwright.config.ts` starts both servers (and reuses them if already up, outside CI):
- API on `:3201`: builds shared + api, **drops and recreates `leiloes_e2e`**, runs `prisma migrate deploy` (`support/prepare-db.cjs`, refuses any other database name), then `node apps/api/dist/main.js`.
  The database step lives in the API command (not in `globalSetup`) because the API must not boot before the database exists.
- Web on `:5201` (`vite`, proxying `/api` and `/socket.io` to the API).
- `globalSetup` calls `POST /api/test/reset` (wipe + base seed) so every run starts from a known state.

## Conventions
- **One file per use-case group**: `tests/<group>/ucNN-<slug>.spec.ts` (e.g. `tests/auth/uc01-sign-up.spec.ts`). Test names in English and cite the rule/use case (`UC12`, `BR-BID-03`).
- **Independent tests that create their own data** (BR-QA-08): new users and lots through `createUser` / `createLot`; never rely on the seed or on other tests. Never call `clock.resetAll()` (full wipe) inside tests.
- **Never wait real time** (BR-QA-06): use the `clock` fixture (`advance`, `setNow`, `runCloser`) and the helpers `openLot`, `leaveRemaining`, `endLot`.
- **Global state is protected**: the clock and the catalog mode are shared by the whole API. A test that requests the `clock` or `catalog` fixture becomes *exclusive* (waits for running tests, blocks new ones, restores real time / `normal` mode afterwards, see `support/gate.ts`). All other tests run in parallel, so keep lots long (default duration 3 h) in tests that do not use the clock.
- **Concurrent users use separate browser contexts** (BR-QA-09): fixtures `auctioneer`, `bidderA`, `bidderB`, or `newActor({role})` for more.
- **Selectors**: `data-testid="<domain>-<element>"` (kebab-case), via `byTid()` / `TID` in `support/selectors.ts`. Role/text only when i18n-stable.
- **Tampering** (UC18) is done directly in the database through `db.changeBidAmount`, `swapBidder`, `changeBidTime`, `deleteMiddleBid`, `deleteLastBid`, `insertBid`, `swapOrder` (BR-QA-10).
- All code and test names in English.

## Fixtures (`support/fixtures.ts`, import `test` and `expect` from there)
| Fixture | What it is |
|---|---|
| `page`, `context` | Playwright defaults: an anonymous visitor |
| `auctioneer`, `bidderA`, `bidderB` | `Actor = { user, context, page }`: user created through the real API, signed in (session + read-pass cookies) in its own context. Bidders start with `bidderBalanceCents` (default R$ 10,000.00; `test.use({ bidderBalanceCents: 0 })`) |
| `newActor({ role, balanceCents?, signedIn? })` | Factory for extra actors |
| `clock` | `now()`, `setNow(date)`, `advance(ms)`, `reset()`, `runCloser()` (exclusive) |
| `catalog` | `setMode('normal' \| 'down' \| 'rate_limited' \| 'no_image' \| 'no_title', missingIds?)` (exclusive) |
| `db` | `TestDb`: SQL reads (`bids`, `auditEntries`, `wallet`, `lot`...) and tampering helpers |
| `visitorApi` | Anonymous `ApiClient` |
| `signUpThroughUi(page, opts)` | Fills the real sign-up form (uses the `auth-*` test ids of the sign-up form and the `/sign-up` route, see `TID.auth`/`ROUTES.register`) |

## Support modules
- `api.ts` `ApiClient`: HTTP client with a cookie jar; adds the Turnstile test token (`XXXX.DUMMY.TOKEN.XXXX`) to writes and obtains the read pass (`POST /api/turnstile/verify`) on demand. `getJson/postJson` throw `ApiRequestError`; `get/post` return `{ status, ok, body }` for refusal assertions (`errorCode(res)`).
- `scenarios.ts`: `createUser`, `fund`, `getWallet`, `createLot` / `postLot` (raw), `placeBid` / `tryBid` (raw), `openLot`, `leaveRemaining`, `endLot`. Lots use real Scryfall ids from `cards.ts` (a distinct item per active lot, BR-LOT-10).
- `demo/helpers.ts`: `step(page, text)` shows a caption banner (and holds it long enough to read), `highlight(locator)`, `pause`, `clearCaption`. Demo specs are `demo/*.demo.spec.ts`; videos are recorded to `docs/delivery/videos/raw`.
