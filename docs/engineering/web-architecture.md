# Web architecture (`apps/web`)

Front-end of Casa Aurea Leiloes: React 18 + Vite + TypeScript, React Router v6, TanStack Query v5, socket.io-client, i18next. This document describes the web **as implemented**. Related: [ui-kit.md](ui-kit.md), [i18n.md](i18n.md), [frontend-testing.md](frontend-testing.md), [realtime.md](realtime.md), [security-turnstile.md](security-turnstile.md), [rbac.md](rbac.md), [architecture.md](architecture.md) (back end).

## 1. Stack and tooling

| Concern | Choice | Where |
|---|---|---|
| UI | React 18 (`StrictMode`) | `app/main.tsx` |
| Build/dev | Vite 5, `@vitejs/plugin-react`; dev proxy of `/api` and `/socket.io` (WebSocket enabled) to `VITE_API_TARGET` (default `http://localhost:3001`); port `WEB_PORT` (default 5173) | `vite.config.ts` |
| Routing | React Router v6 with the v7 future flags (`routerFuture`) | `app/router.tsx`, `shared/lib/routerFuture.ts` |
| Server state | TanStack Query | `shared/lib/queryClient.ts`, `domains/*/api` |
| Realtime | socket.io-client (one shared connection) | `shared/lib/socket.ts` |
| i18n | i18next + react-i18next + browser language detector | `shared/i18n` ([i18n.md](i18n.md)) |
| Contract | `@leiloes/shared` (aliased to its `src`, so dev and tests do not need `npm run build:shared`) | `vite.config.ts` |
| Path alias | `@/` = `apps/web/src/` | `vite.config.ts`, `tsconfig.json` |
| Tests | Vitest + Testing Library (jsdom) | [frontend-testing.md](frontend-testing.md) |

Environment variables: `VITE_API_TARGET` (dev proxy target), `VITE_TURNSTILE_SITE_KEY` (default is the Cloudflare **invisible** test key `1x00000000000000000000BB`), `WEB_PORT`.

Commands: `npm run dev -w @leiloes/web`, `npm test -w @leiloes/web`, `npm run typecheck -w @leiloes/web`, `npm run build -w @leiloes/web` (`tsc --noEmit && vite build`).

## 2. Folder layout (mirrors the API domains)

```
apps/web/src/
  app/                   main.tsx, App.tsx, router.tsx, providers.tsx,
                         RealtimeBridge.tsx, NavigatorBridge.tsx, RouteEffects.tsx
  shared/
    ui/                  reusable kit (index.ts exports everything)            -> ui-kit.md
    layout/              Header, Footer, PageShell, LanguageSwitcher, ...
    lib/                 api, turnstile, socket, serverClock, format, money, validation,
                         queryClient, theme, notifications, pageTitle, useDialogBehavior, ...
    i18n/                instance, resources, errors, locales/{en,pt-BR}/common.json
    styles/              tokens.css, design.css, app.css
  domains/<domain>/      auth | payments | catalog | auctions | audit | security
    api/                 request functions (endpoints.ts) + react-query hooks
    components/          domain components (compose shared/ui)
    pages/               thin route components (default export, lazy-loaded)
    i18n/{en,pt-BR}.json namespace = domain name
    index.ts             the ONLY public surface of the domain
  test/                  setup.ts, utils.tsx
```

The web has six domains. They carry the **same names as the API domains** they consume (`auth`, `payments`, `catalog`, `auctions`, `audit`, `security`). The API's `realtime` and `testing` domains have no UI of their own; the socket client lives in `shared/lib/socket.ts`.

Rules (CLAUDE.md sections 2 and 4):

- A domain imports another domain **only through its `index.ts`**.
- Domain `index.ts` files **do not export pages**. Pages are lazy-loaded by the router, and exporting them would create import cycles with `shared/layout` (which imports `useAuth` and `useWallet`).
- `shared/` imports a domain only for the public hooks the chrome needs (`useAuth`, `useWallet`), always through the domain's `index.ts`. `shared/ui` imports no domain.
- Pages are thin: compose components and hooks, wrap in `<PageShell>`, root element `data-testid="page-<name>"`.

```mermaid
flowchart TB
  subgraph app["app/ (composition root)"]
    Providers --> Router
    Router --> Bridges["RealtimeBridge / NavigatorBridge / RouteEffects"]
  end
  subgraph domains["domains/ (each: api, components, pages, i18n, index.ts)"]
    auth
    payments
    catalog
    auctions
    audit
    security
  end
  subgraph shared["shared/"]
    ui["ui (kit)"]
    layout
    lib["lib (api, socket, clock, turnstile, format)"]
    i18n
    styles
  end
  Router -->|lazy pages| domains
  domains --> ui
  domains --> lib
  domains --> i18n
  layout --> ui
  layout -->|useAuth via index.ts| auth
  layout -->|useWallet via index.ts| payments
  lib -->|useAuth via index.ts| auth
  auctions -->|index.ts| payments
  auctions -->|index.ts| auth
  auctions -->|index.ts| catalog
  payments -->|index.ts| auth
  catalog -.->|ItemSearchPage only| auctions
```

Domain-to-domain imports found in the code (all through `index.ts`): `auctions -> auth, payments, catalog`, `payments -> auth`, `catalog -> auctions` (only `ItemSearchPage`, to reuse the new-lot draft and step indicator), `auth`, `audit` and `security` import no other domain. `audit` reads the `auctions:bidderPseudonym` translation key (a namespace dependency, not a code import). Two non-domain modules also reach into a domain through its `index.ts`: `shared/layout` (`useAuth`, `useWallet`) and `shared/lib/socket.ts` (`useAuth`).

### Provider tree (`app/providers.tsx`, `app/App.tsx`)

```mermaid
flowchart TB
  Q[QueryClientProvider] --> I[I18nextProvider]
  I --> T["TurnstileProvider (obtains + renews the read pass)"]
  T --> A["AuthProvider (needs Query + the pass)"]
  A --> To[ToastProvider]
  To --> R[BrowserRouter]
  R --> N[NavigatorBridge]
  R --> RB[RealtimeBridge]
  R --> RE[RouteEffects]
  R --> AR["AppRoutes (ErrorBoundary > Suspense > Routes)"]
```

The order matters: `AuthProvider` runs `GET /auth/me`, which is a read and therefore waits for the read pass issued by `TurnstileProvider`.

## 3. Routing and permission guards

All routes live in `app/router.tsx`; every page is `lazy()`-loaded.

| Path | Page | Access |
|---|---|---|
| `/` | `HomePage` (auctions) | public |
| `/auctions` | `ShowcasePage` (state in the URL: `?area=&page=&q=&minCents=&maxCents=&endsWithinMin=`) | public |
| `/lots/:id` | `RoomPage` | public (bidding needs login) |
| `/lots/:id/audit` | `AuditPage` | public |
| `/receipts/:code` | `ReceiptPage` | public |
| `/sign-up`, `/sign-in` | `SignUpPage`, `SignInPage` | public (`?next=` supported) |
| `/verification-failed` | `VerificationFailedPage` (security) | public |
| `/wallet` | `WalletPage` | `wallet.view` |
| `/my-bids` | `MyBidsPage` | `bids.view_own` |
| `/seller` | `SellerPanelPage` | `lot.view_own` |
| `/seller/items` | `ItemSearchPage` (catalog) | `catalog.search` |
| `/seller/lots/new` | `NewLotPage` | `lot.create` |
| `/seller/lots/new/review` | `ReviewLotPage` | `lot.create` |
| `*` | `NotFoundPage` | public |

**Guard.** Protected routes use `guarded(PERMISSIONS.X, Page)`, which wraps the page in `RequirePermission` (`domains/auth`):

```mermaid
flowchart TD
  S[Route renders] --> L{auth loading?}
  L -- yes --> Sp[Spinner: auth-guard-loading]
  L -- no --> U{user?}
  U -- no --> Redir["Navigate to /sign-in?next=encoded path"]
  U -- yes --> P{can permission?}
  P -- no --> F["ForbiddenPage (page-forbidden)"]
  P -- yes --> OK[Page]
```

- The UI **decides by permission, never by role name** (BR-RBAC-06). `useAuth().can(permission)` checks `user.permissions` (data from `GET /auth/me`). Navigation entries (`shared/layout/navigation.ts`), the header, the footer and the user menu all use `can(...)`. `Header.test.tsx` renders a user with an unusual role name to prove it.
- `safeNext` accepts only same-site absolute paths as a post-login destination (rejects `//host` and `/\`), preventing open redirects.
- The guard is a UX affordance. Authorization is enforced by the API (`@RequirePermission`), see [rbac.md](rbac.md).
- Identity changes (sign in, sign up, sign out) call `resetPrivateCache()`, which removes every cached query except `['auth', ...]`, so one user's wallet or bids never leak into the next session.

**Error handling around routes.** `AppRoutes` wraps `Routes` in `ErrorBoundary` (keyed by `pathname`, so a render error does not survive navigation) and `Suspense` with `PageFallback`, which renders the real `PageShell` plus a spinner and skeletons so the chrome does not jump when the chunk arrives.

**Route effects** (`app/RouteEffects.tsx`, mounted once):

- Default `<title>` and meta description per route from `common:pageTitle.*` / `pageDescription.*`; a page that passes `title` to `PageShell` (through `usePageTitle`) wins.
- Scroll restoration for a SPA with lazy routes: new pages start at the top (or at the `#hash` target), Back/Forward restore the saved position (kept in `sessionStorage('scroll-positions')`, waiting up to ~40 frames for lazy content to be tall enough); query-string-only changes (filters, pagination) do not scroll.
- After an in-app navigation, `PageShell` moves focus to `<main>` (never on first load) so screen readers announce the new page.

**Navigation outside React.** The API client must redirect on `TURNSTILE_FAILED`. `NavigatorBridge` registers React Router's `navigate` in `shared/lib/navigate.ts`; `navigateTo` falls back to `window.location` when no router is mounted.

## 4. Data fetching

### API client (`shared/lib/api.ts`)

- `http.get/post/put/patch/delete` over `request()`, which **only throws `ApiClientError`** (`code`, `message`, `status`, `data`) or `AbortError`.
- Writes (`POST/PUT/PATCH/DELETE`) get a **fresh Turnstile token** in the `cf-turnstile-response` header; reads wait for the **read pass** (see section 6).
- `credentials: 'include'` (session cookie), JSON bodies, `query` helper that drops empty values.
- Failures: network error -> `NETWORK_UNAVAILABLE` (status 0); API error body -> its `code`; non-JSON 5xx -> `INTERNAL_ERROR`; other non-JSON -> `VALIDATION_FAILED`; `TURNSTILE_FAILED` -> invalidates the pass and navigates to `/verification-failed`.
- Endpoints are typed functions in `domains/<domain>/api/endpoints.ts` using the routes (`API`) and DTO types of `@leiloes/shared`; each is wrapped in a react-query hook next to it.

### QueryClient defaults (`shared/lib/queryClient.ts`)

| Option | Value |
|---|---|
| `staleTime` | 5 s |
| `refetchOnWindowFocus` | `false` |
| `retry` (queries) | never for HTTP 4xx (business errors); otherwise up to 2 retries |
| `retry` (mutations) | none |

### Query inventory and polling intervals

Constants come from `RULES` in `@leiloes/shared`: `VISITOR_POLL_MS = 5000` (BR-PERF-03), `SHOWCASE_POLL_MS = 10000` (BR-PERF-04).

| Query (key) | Hook | Refresh policy |
|---|---|---|
| Session `['auth','me']` | `AuthProvider` | `staleTime: Infinity`, no retry; 401 resolves to `null` (visitor) |
| Roles `['auth','roles']` | `useRoles` | `staleTime` 5 min |
| Wallet `['wallet', userId]` | `useWallet` | Enabled only with `wallet.view`; kept fresh by the `wallet:updated` socket event (`setQueryData`) |
| Ledger `['wallet','entries',userId,page]` | `useWalletEntries` | `keepPreviousData`; invalidated when the cached wallet totals change |
| Showcase `['auctions','showcase',query]` | `useShowcase` | `refetchInterval` 10 s for everyone; previous page kept while paging/filtering inside the same area |
| Lot room `['auctions','room',lotId]` | `useRoomQuery` / `useLiveRoom` | Visitors poll every 5 s until the lot is `ENDED`/`CANCELLED`; signed-in users get socket updates; the winner's room refetches every 2 s until the receipt code appears |
| My bids `['auctions','my-bids',tab,page]` | `useMyBids` | "participating" tab polls every 10 s; also invalidated by `lot:outbid` and `wallet:updated` |
| Seller panel `[...SELLER_PANEL_KEY,tab,page]` | `useSellerPanel` | Polls every 10 s, `keepPreviousData` |
| Audit view `auditKey(lotId)` | `useAuditView` | `staleTime: 0`; polls every 5 s only while the lot is `LIVE` |
| Receipt `receiptKey(code)` | `useReceipt` | `staleTime` 60 s |
| Catalog search `[...CATALOG_SEARCH_KEY, q, page]` | `useCatalogSearch` | `enabled` when `q` is non-empty, `staleTime` 60 s, input debounced (`SEARCH_DEBOUNCE_MS`) |

### Cache discipline

- **Room state never goes backwards.** Every room response and socket snapshot goes through `applySnapshot` (`auctions/api/roomReducer.ts`), so a slow poll cannot overwrite fresher socket state. Bid events carry a sequence number; `hasSeqGap` triggers an invalidation (resync) when an event was missed.
- **Mutations update caches directly.** `usePlaceBid` applies the response to the room and wallet caches (`applyPlaceBidResult`, `setQueryData`) and invalidates `my-bids`; on error it re-reads the room. Each attempt sends a fresh idempotency key (`crypto.randomUUID()`, BR-BID-09); deposits do the same (BR-WALLET-02).
- **Optimistic UI is not used for money.** Balances change only from server responses or socket events.

## 5. Realtime and the server clock

### Socket (`shared/lib/socket.ts`)

- One shared `Socket` (`io({ path: '/socket.io', withCredentials: true, transports: ['websocket','polling'] })`), created lazily and **only for signed-in users**. Reference-counted (`acquire`/`release`): it disconnects when the last consumer unmounts or the user signs out. **Visitors never open a socket**; they poll (BR-PERF-03).
- The handshake requires the read pass cookie, so `acquire()` calls `ensurePass()` before `connect()`.
- `useLotSocket(lotId, handlers)` joins room `lot:<id>` on every `connect` (first connection and every reconnection), registers typed handlers (`onSnapshot`, `onBid`, `onExtended`, `onOpened`, `onClosed`, `onCancelled`, `onWallet`, `onOutbid`) and returns `'idle' | 'connecting' | 'connected' | 'reconnecting'`. Handlers are kept in a ref, so recreating the object never resubscribes. Event names come from `EVT` in `@leiloes/shared`.
- `useUserSocket(handlers)` listens only to the user's private events (`wallet:updated`, `lot:outbid`).
- The room page shows the connection state (`ConnectionChip`: real time / connecting / reconnecting / periodic updates for visitors) and **disables bidding while reconnecting**.

```mermaid
sequenceDiagram
  participant UI as RoomPage
  participant Q as react-query cache
  participant S as socket.ts
  participant API
  UI->>Q: useRoomQuery (GET /lots/:id)
  API-->>Q: LotRoom + serverNow
  UI->>S: useLotSocket(lotId)
  S->>API: handshake (cookies: session + ts_pass)
  S->>API: lot:join
  API-->>S: lot:snapshot
  S->>Q: applySnapshot + syncServerClock
  API-->>S: lot:bid / lot:extended / lot:closed
  S->>Q: applyBid / applyExtended / applyClosed (+ resync on seq gap)
  Note over S,API: connection lost -> status "reconnecting" -> on connect: join again, new snapshot
```

`RealtimeBridge` (mounted once in `App`) applies `wallet:updated` to the wallet cache (header balance, wallet page) and turns `lot:outbid` into a notification-bell entry (`shared/lib/notifications.ts`, session-only, max 20) plus a toast. Protocol details: [realtime.md](realtime.md).

### Server clock (`shared/lib/serverClock.ts`)

BR-TIME-04: every countdown follows the **server** clock, not the device clock.

- `offsetMs = serverNow - Date.now()`, refreshed by `syncServerClock(serverNowISO)` whenever the server tells the time (room responses, socket events, bid responses). `ensureClockSynced()` does one `GET /api/time` (compensating half the round trip) when nothing synced the clock yet.
- Hooks: `useServerClock()`, `useServerNow(tickMs = 1000)`, `useCountdown(endsAtISO, tickMs = 250)` (never negative; stops ticking at zero).
- `Countdown` (kit) builds on `useCountdown`; E2E reads `data-remaining-ms` from it, so tests with a controlled clock do not depend on formatting.
- The lot creation/review pages use `useServerNow(15_000)` so validation ("starts in the future", minimum duration) matches the server's `ClockService`.

## 6. Turnstile integration (BR-SEC)

Invisible Cloudflare Turnstile (`shared/lib/turnstile.ts`). Full threat model and keys: [security-turnstile.md](security-turnstile.md).

| | Write token | Read pass |
|---|---|---|
| Used by | Every `POST/PUT/PATCH/DELETE` | Every `GET` and the Socket.IO handshake |
| Transport | Header `cf-turnstile-response` (`TURNSTILE_HEADER`) | Cookie `ts_pass`, issued by `POST /turnstile/verify` |
| Lifetime | Single use: a fresh token per write (`reset` + `execute`) | `RULES.TURNSTILE_PASS_TTL_MS` = 4 min, renewed every TTL - 30 s |
| Web function | `getToken()` | `ensurePass(force?)`, `startPassRenewal()` |

Implementation notes:

- The script is loaded on demand (`challenges.cloudflare.com/turnstile/v0/api.js?render=explicit`). One hidden widget (`appearance: 'interaction-only'`, `execution: 'execute'`) lives in an off-screen container. Concurrent `getToken()` calls are **serialized** through a promise queue (one widget, one execution at a time), with a 20 s timeout.
- `TurnstileProvider` starts the pass at app boot and renews it with a timer; `ensurePass` de-duplicates concurrent callers (`inflight`) and caches the validity window.
- Failure path: any token/pass failure raises `TURNSTILE_FAILED`, invalidates the pass and navigates to `/verification-failed`. That page (`security` domain) offers `retryVerification()` (`ensurePass(true)`) and test ids `security-retry`, `security-back`, `security-still-failing`, `security-reason-code`.
- Unit tests mock `@/shared/lib/turnstile` (`getToken`, `ensurePass`, `invalidatePass`); E2E uses Cloudflare's test keys and expects no visible `challenges.cloudflare.com` iframe (BR-SEC-02).

## 7. Theme and dark mode

- `data-theme="light|dark"` on `<html>` drives CSS variables in `shared/styles/tokens.css` (`:root` = light, `[data-theme='dark']` = dark).
- Resolution order (`shared/lib/theme.ts`): manual choice in `localStorage('theme')` -> OS `prefers-color-scheme` -> light. An inline script in `index.html` applies it **before first paint** (no flash) and also paints first-paint background colors until the stylesheet arrives. Keep the script and `theme.ts` in sync.
- `useTheme()` (`useSyncExternalStore`) returns `{ theme, followsSystem, setTheme, toggle, useSystem }`; it follows OS changes while the user has not chosen, and other tabs through the `storage` event. `ThemeToggle` (`layout-theme-toggle`) exposes `aria-pressed`.
- Components style with tokens only (`--surface`, `--strong`, `--text-2`, `--muted`, `--gold-text` for gold used as text, `--focus`, `--focus-on-ink`); no hard-coded colors.

## 8. Accessibility decisions

| Area | Decision | Where |
|---|---|---|
| Landmarks and skip link | Skip link to `#main`, `<main id="main" tabIndex={-1}>`, labelled `<nav>`s | `PageShell`, `Header` |
| Focus on navigation | Focus moves to `<main>` after in-app navigation (not on first load) | `PageShell`, `navigationState.ts` |
| Dialogs | One behavior for `Modal`, `ConfirmDialog` and the mobile drawer: initial focus (`[data-autofocus]` or first focusable), Tab trap, Escape (only the top-most dialog reacts), scroll lock, focus restore to the opener | `useDialogBehavior` |
| Menus and popups | WAI-ARIA menu button (arrows, Home/End, Escape returns focus to the trigger); outside press and focus-out close | `UserMenu`, `NotificationBell`, `useDismissable` |
| Tabs | Automatic activation, roving `tabindex`, Left/Right (wrapping), Home/End, optional `aria-controls` | `Tabs` |
| Forms | `FormField` wires `id`, `aria-invalid`, `aria-describedby` (hint and error) and `role="alert"` on errors; the required marker is `aria-hidden` and the control gets `aria-required` | `FormField` |
| Live updates | The countdown digits are `aria-live="off"`; a separate polite region announces only "last minute" and "ended". Toast region is always mounted (`aria-live="polite"`), errors use `role="alert"`; auto-dismiss pauses on hover/focus (WCAG 2.2.1) | `Countdown`, `Toast` |
| Names | Accessible name starts with the visible text (language buttons: "EN English", WCAG 2.5.3); icon buttons have `aria-label`; images use `alt`, failed images show a labelled fallback | `LanguageSwitcher`, `Stage` |
| Contrast | Every text/background pair in `tokens.css` is checked for WCAG AA (4.5:1 text, 3:1 UI); gold is decorative or `--gold-text` | `tokens.css` |
| Motion and contrast modes | `prefers-reduced-motion` neutralizes animations; `forced-colors` keeps borders and focus rings; `:focus-visible` rings with a separate color on dark chrome | `app.css` |
| Responsive | At <= 860px (`HEADER_COMPACT_QUERY`) the header becomes logo + balance + bell + hamburger with a modal drawer; only one variant renders at a time so test ids are not duplicated | `Header`, `NavDrawer` |
| Language | `<html lang>` follows the active language | `shared/i18n` |
| Automated check | axe-core over public pages in en/pt-BR x light/dark, plus the 390 px drawer; fails on serious/critical | `e2e/tests/a11y/a11y.spec.ts` |

## 9. Performance

- **Code splitting by route.** All 15 pages are `React.lazy` chunks (`vite build` emits one chunk per page plus shared chunks); there is no custom `manualChunks`. The fallback reuses the real header/footer to avoid layout shift.
- **No layout shift in the header.** `BalanceChip` renders a same-size placeholder while the wallet loads; skeleton components share the footprint of real content (`LotGridSkeleton`, `RoomSkeleton`, `FeaturedLotSkeleton`).
- **Images.** `Stage` lazy-loads (`loading="lazy"`, `decoding="async"`); above-the-fold images pass `priority` (eager + `fetchpriority="high"`).
- **Fewer requests.** Polling only where required (visitors in the room, showcase, live audit); signed-in users use one shared socket; `keepPreviousData` avoids empty flashes when paging; search is debounced and cached for 60 s (matching the API cache, BR-EXT-05).
- **Fonts.** `preconnect` + Google Fonts with `display=swap`.
- **Bundled locale files.** Both languages ship in the bundle (about 620 strings each), which trades a few KB for synchronous init and instant language switching.

## 10. Known deviations and notes

- `useTurnstileStatus()` is exported by `TurnstileProvider` but no component consumes it yet; failures surface through the `TURNSTILE_FAILED` redirect instead.
- `catalog` and `auctions` depend on each other at domain level (`auctions -> catalog` for `ItemSummary` in `NewLotPage`, `catalog -> auctions` for the new-lot draft in `ItemSearchPage`). There is no module cycle because `catalog/index.ts` does not export pages, but it breaks the "no cycles" spirit of CLAUDE.md section 1; moving the draft/steps to `shared` or the page to `auctions` would remove it.
- `ErrorBoundary` is mounted once around the routes (remounted per pathname), not separately per route.
- Resolved: the e2e README used to mention `/register` and `auth-register-*` ids; it now says `/sign-up` and `auth-*` (see [frontend-testing.md](frontend-testing.md#e2e-conventions)).
