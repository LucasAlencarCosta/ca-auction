# Front-end testing

How the web (`apps/web`) is tested: unit and component tests with Vitest + Testing Library, and how the Playwright E2E suite (`e2e/`) locates elements. The overall test pyramid, the API side and the E2E harness (clock, catalog, gate, database tampering) are in [testing.md](testing.md). Related: [ui-kit.md](ui-kit.md), [i18n.md](i18n.md), [web-architecture.md](web-architecture.md).

## 1. Vitest setup

| Item | Value | Source |
|---|---|---|
| Runner | Vitest 2 (`vitest run`), `globals: true` (`vi`, `describe`, `it` are available without imports; the specs still import them explicitly) | `apps/web/vite.config.ts` |
| Environment | `jsdom` | `vite.config.ts` |
| Includes | `src/**/*.{test,spec}.{ts,tsx}` | `vite.config.ts` |
| CSS | `css: false` (styles are not processed in tests) | `vite.config.ts` |
| Aliases | `@/` -> `src/`; `@leiloes/shared` -> `packages/shared/src/index.ts` (no `build:shared` needed) | `vite.config.ts` |
| Setup file | `src/test/setup.ts` | below |
| Libraries | `@testing-library/react` 16, `@testing-library/user-event` 14, `@testing-library/jest-dom` | `package.json` |

`src/test/setup.ts`:

- imports `@testing-library/jest-dom/vitest` (matchers such as `toBeInTheDocument`, `toHaveAttribute`);
- calls `initI18n('en')`, so **tests run in English** unless they switch language (`setLocale('pt-BR')` / `i18n.changeLanguage`);
- after every test: `cleanup()` (unmount first, so the language reset does not re-render mounted components outside `act`), `i18n.changeLanguage('en')`, `localStorage.clear()` and `data-theme="light"`.

Current size: **48 test files, 454 tests** (all passing at the time of writing).

| Area | Files | Tests | What it covers |
|---|---:|---:|---|
| `app` | 1 | 15 | Router: public routes render for visitors, protected routes redirect/forbid by permission |
| `domains/auctions` | 15 | 186 | Room reducer and state, lot-creation validation, `LotCard`, `BidForm`, room components, home, showcase, room, my bids, receipt, seller panel, new lot and review pages |
| `domains/audit` | 4 | 25 | Seal, entry table, event labels, audit page |
| `domains/auth` | 3 | 23 | `RequirePermission`, sign-in/sign-up pages, `safeNext` |
| `domains/catalog` | 3 | 19 | `ItemCard`, `ItemSearchPanel` states, search page |
| `domains/payments` | 5 | 36 | Deposit form and validation, ledger, summary, wallet page |
| `domains/security` | 1 | 3 | Verification-failed page |
| `shared/i18n` | 2 | 37 | **Parity test** and runtime tests ([i18n.md](i18n.md#9-the-parity-test)) |
| `shared/layout` | 4 | 20 | Header (visitor, bidder, auctioneer, permission-driven), compact header and drawer, language switcher, misc |
| `shared/lib` | 7 | 53 | API client, `format`, `money`, validation, server clock, theme, page title |
| `shared/ui` | 3 | 37 | Display components, form components, accessibility behavior (tabs keyboard, modal focus, countdown announcements, toasts) |

## 2. Helpers (`src/test/utils.tsx`)

| Helper | Signature | Purpose |
|---|---|---|
| `renderWithProviders` | `(ui, { route?, auth?, queryClient?, ...renderOptions })` | Renders inside `QueryClientProvider` (fresh client with `retry: false`, `gcTime: 0`), `I18nextProvider`, `MemoryRouter` (with the router future flags) and `ToastProvider`. When `auth` is given it also wraps in `AuthContext.Provider`. Returns the Testing Library result plus `queryClient` |
| `makeUser` | `(role: 'bidder' \| 'auctioneer', overrides?)` | A `PublicUser` whose permissions come from `DEFAULT_ROLES` (ids `user-bidder`, `user-auctioneer`; names "Marina Costa", "Carlos Leiloeiro"). Override `role` / `permissions` to prove the UI decides by permission |
| `makeAuth` | `(user \| null, overrides?)` | An `AuthContextValue` with `can`, `signIn`, `signUp`, `signOut` stubs; `makeAuth(null)` is a visitor, `{ loading: true }` simulates the initial session load |
| `mockFetch` | `({ 'METHOD /path': { status?, body? } \| () => {...} })` | Stubs global `fetch` (`vi.stubGlobal`). Routes match on `"METHOD path"` (query string ignored). **Unmatched requests throw**, so unexpected calls fail loudly. Returns `{ fn, calls }` (`method`, `url`, parsed `body`, `headers`) to assert what was sent. Call `vi.unstubAllGlobals()` in `afterEach` |
| `newQueryClient` | `()` | A test `QueryClient` |

Conventions used across the suite:

- **Turnstile is mocked** in every test that goes through `shared/lib/api.ts`:

```ts
vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));
```

- **The socket is faked** for room and live pages: `vi.mock('@/shared/lib/socket', ...)` returns `fakeUseLotSocket` / `fakeUseUserSocket` from `domains/auctions/api/roomFixtures.ts`, and tests drive events through `fakeSocket` inside `act`. Tests that must not open a connection simply do not render socket consumers.
- **Fixtures** live next to the code they serve (`roomFixtures.ts`, `lotFixtures.ts`, `auditFixtures.ts`, `ledgerFixtures.ts`, `catalog/testItems.ts`), not in a global folder.
- **Query by test id first** (`getByTestId`), then by accessible role/label when it is language-independent. Assert machine-readable attributes (`data-cents`, `data-remaining-ms`, `data-status`) instead of formatted text when the text is not the subject.
- **Language tests** switch with `setLocale('pt-BR')` (the setup resets to English after each test).
- **Server clock**: tests that depend on time call `resetServerClock()` and use `syncServerClock`/fake timers; polling intervals are asserted through `RULES.VISITOR_POLL_MS` / `RULES.SHOWCASE_POLL_MS`.
- **Business rules** are cited in test names or comments (`BR-RBAC-06`, `BR-BID-03`...), as required by CLAUDE.md rule 6.
- Mobile layout is tested by stubbing `matchMedia` (`stubCompactViewport()` in `Header.compact.test.tsx`).

## 3. Running

```bash
npm test -w @leiloes/web                                  # whole web suite (~5 s)
npm test -w @leiloes/web -- src/shared/i18n               # one folder or file (Vitest filter)
npm run typecheck -w @leiloes/web                         # tsc --noEmit
npm run build -w @leiloes/web                             # typecheck + vite build
npm test                                                  # root: api, web and e2e workspaces
```

The i18n parity test runs as part of the web suite; there is no separate command. Adding a key to only one language fails CI.

## 4. E2E: how elements are targeted

The E2E suite (Playwright, `e2e/`) drives the real stack (API with `TEST_MODE=1`, web through Vite, PostgreSQL `leiloes_e2e`; ports API 3201 and web 5201; Turnstile test keys). The harness is described in [testing.md](testing.md) and `e2e/README.md`. This section covers only how the specs find things in the UI.

### E2E conventions

1. **`data-testid` first.** Format `<domain>-<element>` in kebab-case, where the domain is the web domain folder (`auth`, `payments`, `catalog`, `auctions`, `audit`, `security`) or `layout`. Shared/kit and page-level ids have their own short prefixes (table below).
2. **Role and text only when i18n-stable.** Playwright runs with `locale: 'en-US'` by default (`playwright.config.ts`); a spec that needs Portuguese sets `localStorage.locale = 'pt-BR'` (via `page.addInitScript`) or the browser locale. Text assertions are written in English and live in a per-spec table (`T` in `uc28-language.spec.ts`).
3. **Attributes instead of formatted text**: `data-cents` on `Money`, `data-remaining-ms` / `data-ended` on `Countdown`, `data-status` / `data-rank` on the viewer banner, `data-state` on the connection chip and audit result, `data-tone` on toasts, `data-lot-id` / `data-state` / `data-variant` on lot cards, `data-pseudonym` on bidder labels, `data-code` on error blocks.
4. **One registry.** `e2e/support/selectors.ts` exports `TID` (grouped ids), `tid(domain, element)`, `byTid(scope, domain, element)` and `ROUTES`. When the web exposes a new id, add it there so renames happen in one place. Every id in the registry was cross-checked against `apps/web/src`: the ones that look absent in a plain text search (for example `auctions-lot-card-bid`, `payments-total-value`, `auctions-new-lot-start-date`) are generated by suffix composition (`${testId}-bid`, `${testId}-value`, `${idPrefix}-date`).
5. **Field errors** are located through the wrapper (`.field` filtered by the control's test id, then `role="alert"`) or the generated `<field-testid>-error`.
6. **Concurrent users** use separate browser contexts (`auctioneer`, `bidderA`, `bidderB` fixtures); **time** is controlled by the `clock` fixture, never by waiting.
7. **Accessibility** has its own spec (`tests/a11y/a11y.spec.ts`): axe-core with the WCAG 2.x A/AA and 2.2 AA tags over public pages in en and pt-BR, light and dark, plus the 390 px drawer, keyboard behavior and dark mode; only serious/critical violations fail. Animations are disabled with `reducedMotion: 'reduce'`.

### Test-id groups

| Group / prefix | Examples | Defined in |
|---|---|---|
| `page-<name>` | `page-home`, `page-showcase`, `page-room`, `page-audit`, `page-receipt`, `page-sign-in`, `page-sign-up`, `page-wallet`, `page-my-bids`, `page-seller-panel`, `page-new-lot`, `page-review-lot`, `page-item-search`, `page-verification-failed`, `page-forbidden`, `page-not-found`, `page-loading` | Pages and `router.tsx` |
| `layout-*` | `layout-header`, `layout-logo`, `layout-nav`, `layout-nav-<name>`, `layout-search`, `layout-sign-in`, `layout-sign-up`, `layout-user-menu`, `layout-sign-out`, `layout-balance`, `layout-balance-value`, `layout-notifications`, `layout-theme-toggle`, `layout-menu-toggle`, `layout-drawer`, `layout-footer` | `shared/layout` |
| `language-switcher*` | `language-switcher`, `language-switcher-en`, `language-switcher-pt-BR` | `LanguageSwitcher` (no `layout-` prefix) |
| Kit-level | `toast`, `toast-region`, `countdown-announcer`, `stage-fallback`, `pagination` (+ `-prev`, `-next`, `-page-N`), `error-boundary`, `error-boundary-retry`, `not-found-home` | `shared/ui`, `shared/layout` |
| `auth-*` | `auth-sign-in-form`, `auth-sign-up-form`, `auth-email`, `auth-password`, `auth-display-name`, `auth-role-<role>`, `auth-submit`, `auth-error`, `auth-switch-link`, `auth-forbidden`, `auth-guard-loading` | `domains/auth` |
| `payments-*` | `payments-total`, `payments-committed`, `payments-available` (+ `-value`), `payments-deposit-*`, `payments-ledger-*` | `domains/payments` |
| `catalog-*` | `catalog-search-*`, `catalog-results*`, `catalog-item-*` | `domains/catalog` |
| `auctions-home-*`, `auctions-showcase-*` | hero, sections per area, tabs, filters, total, pagination | `domains/auctions` |
| `auctions-lot-card*` | `auctions-lot-card` + `-badge`, `-countdown`, `-bid`, `-link`, `-title`, `-result` | `LotCard` |
| `auctions-room-*`, `auctions-bid-*`, `auctions-price-*`, `auctions-viewer-status`, `auctions-connection`, `auctions-result-*` | the lot room | `domains/auctions` |
| `auctions-my-bid*` | tabs, list, rows, status | `domains/auctions` |
| `auctions-new-lot-*`, `auctions-review-*` | lot creation wizard and review | `domains/auctions` |
| `auctions-seller-*` | seller panel stats, tabs, table, cancel dialog | `domains/auctions` |
| `auctions-receipt*` | public receipt | `domains/auctions` |
| `audit-*` | `audit-seal`, `audit-entry-*`, `audit-event-label`, `audit-result`, `audit-lot-*` | `domains/audit` |
| `security-*` | `security-retry`, `security-back`, `security-still-failing`, `security-reason-code` | `domains/security` |

The complete per-component lists are in [ui-kit.md](ui-kit.md).

### E2E suites (UC = use case of `docs/product`)

| Folder | Specs |
|---|---|
| `tests/access` | UC01 sign-up, UC02 login, UC03 role access |
| `tests/wallet` | UC04 deposit, UC05 statement |
| `tests/catalog` | UC06 item search |
| `tests/lots` | UC07 create lot, UC08 cancel lot, UC23 cancel with bids |
| `tests/showcase`, `tests/room` | UC10 showcase, UC24 search/filter, UC11 visitor room |
| `tests/bidding` | UC12 place bid, UC13 leading/outbid, UC14 extension, UC16 my bids |
| `tests/settlement` | UC15 closing, UC17 receipt |
| `tests/audit` | UC18 integrity, UC19 privacy |
| `tests/seller` | UC09 panel and results, UC20 external API down |
| `tests/realtime` | UC21 realtime, UC26 visitor isolation |
| `tests/security` | UC27 Turnstile |
| `tests/i18n` | UC28 language (browser detection, switcher, persistence, `Intl`, translated errors, raw-key scan) |
| `tests/a11y` | axe scans, keyboard, responsive layout, dark mode (UC25) |
| `tests/evaluator` | UC22 first access |
| `tests/00-smoke.spec.ts` | smoke |

Helpers shared by specs live in `ui.ts` / `kit.ts` / `helpers.ts` inside the group folders and in `e2e/support/`.

### Running E2E

```bash
npm test -w @leiloes/e2e              # project chromium (starts API :3201 and web :5201 unless already running)
npm run test:ui -w @leiloes/e2e       # Playwright UI mode
npm run demo -w @leiloes/e2e          # narrated demo videos (project demo, 1 worker) -> docs/delivery/videos
cd e2e && npx playwright test tests/a11y        # only the accessibility scans
cd e2e && npx playwright test --list            # list tests, no servers
cd e2e && npx tsc --noEmit                      # type-check specs
```

Only one E2E run at a time should own ports 3201/5201 and the `leiloes_e2e` database (it is dropped and recreated).

## 5. Discrepancies noticed

- `e2e/support/selectors.ts` declares `type Domain = 'auth' | 'payments' | 'catalog' | 'auctions' | 'audit' | 'security' | 'layout' | 'ui'`, and its header comment says ids are `<domain>-<element>`. Several real ids do not follow that shape (`page-*`, `toast`, `language-switcher*`, `stage-fallback`, `pagination`, `countdown-announcer`, `error-boundary`); they are registered as plain constants in `TID`, not through `tid()`. No `ui-*` ids exist.
- `e2e/README.md` (fixtures table) says `signUpThroughUi` needs "`auth-register-*` test ids and `/register` route". The real route is `/sign-up` (`ROUTES.register` points to it) and the ids are `auth-display-name`, `auth-email`, `auth-password`, `auth-role-<role>`, `auth-submit`.
- `CLAUDE.md` section 4 lists `auctions:viewerStatus.LEADING`; the key is `common:viewerStatus.LEADING` (also used that way by the code and by the web README).
