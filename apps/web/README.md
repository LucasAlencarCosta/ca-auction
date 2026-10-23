# apps/web

React 18 + Vite + TypeScript, React Router v6, TanStack Query, socket.io-client, i18next. Architecture rules live in `CLAUDE.md` (§2, §4).

## Commands
```
npm run dev -w @leiloes/web          # http://localhost:5173 (WEB_PORT=5199 to change; proxy /api and /socket.io -> VITE_API_TARGET ?? http://localhost:3001)
npm test -w @leiloes/web             # Vitest + Testing Library (jsdom)
npm run typecheck -w @leiloes/web
npm run build -w @leiloes/web
```
Run `npm run build:shared` at the repo root after changing `packages/shared` (the web aliases `@leiloes/shared` to its `src`, so tests/dev do not need it, `tsc` types come from the alias too).
Env: `VITE_TURNSTILE_SITE_KEY` (default: Cloudflare invisible test key `1x00000000000000000000BB`), `VITE_API_TARGET`, `WEB_PORT`.

## Structure
```
src/
  app/        main.tsx, App.tsx, router.tsx (ALL routes, lazy), providers.tsx, RealtimeBridge.tsx, NavigatorBridge.tsx
  shared/
    ui/       reusable kit (index.ts exports everything)
    layout/   Header, Footer, LanguageSwitcher, ThemeToggle, PageShell, ErrorBoundary, NotFoundPage, ForbiddenPage
    lib/      api.ts (http client), turnstile.ts, socket.ts, serverClock.ts, format.ts, money.ts, validation.ts, queryClient.ts, notifications.ts, theme.ts
    i18n/     index.ts (initI18n, setLocale, translateError, useLocale), locales/{en,pt-BR}/common.json, parity.test.ts
    styles/   tokens.css (variables + [data-theme=dark]), design.css (port of design/styles.css), app.css (additions)
  domains/<domain>/   auth | payments | catalog | auctions | audit | security
    api/ components/ pages/ i18n/{en,pt-BR}.json index.ts
```
Path alias: `@/` = `src/`. A domain imports another domain ONLY through its `index.ts`. Domain `index.ts` files must not export pages (pages are lazy-loaded by the router, and exporting them creates import cycles with `shared/layout`).

## Shared kit (`@/shared/ui`)
Button (dark|outline|gold|ghost|danger, sm|md|lg, `loading`, `block`), ButtonLink, Chip, Banner (ok|warn|bad|info), Stage (item image + fallback), Money (`cents`), Countdown (server clock), FormField + Input / Select / Textarea / MoneyInput, Modal, ConfirmDialog, ToastProvider + `useToast()`, EmptyState, Tabs, Pagination, DataTable, Skeleton, StatCard, KeyValueList, SectionHeader, StatusSeal, Spinner.
All accept `data-testid`. Components contain no user-visible text of their own except translated defaults (`common:*`).

Other helpers: `useAuth()` (`@/domains/auth`: `{user, loading, can(permission), signIn, signUp, signOut}`), `RequirePermission`, `useWallet()` / `useWalletLiveUpdates()` (`@/domains/payments`), `useLotSocket(lotId, handlers)` -> `'idle'|'connecting'|'connected'|'reconnecting'`, `useCountdown(endsAtISO)`, `useServerNow()`, `syncServerClock(serverNow)` (call it with every `serverNow` you receive), `formatMoney/formatDate/formatDateTime/formatCountdown/formatRelative`, `translateError(t, error)`, `zodFieldErrors` / `apiFieldErrors`.

## How to ...
**Add a page** (inside an existing domain): create `domains/<domain>/pages/FooPage.tsx` (`export default`, wrap in `<PageShell>`, root `<div data-testid="page-foo">`), add one `lazy()` line and one `<Route>` in `app/router.tsx` (use `guarded(PERMISSIONS.X, FooPage)` for protected routes). Add its title keys to the domain's `i18n/en.json` and `pt-BR.json`.

**Add a domain**: copy the folder layout (`api/ components/ pages/ i18n/en.json i18n/pt-BR.json index.ts`). Locale files are discovered automatically (namespace = folder name) - no registration. Mirror the API domain name.

**Add a component**: if two places need it, move it to `shared/ui` (typed props, `data-testid` passthrough, no hard-coded strings, a small test, export from `index.ts`). Domain-specific components compose shared ones and live in `domains/<domain>/components`.

**Add an endpoint**: a typed function in `domains/<domain>/api/endpoints.ts` using `http` from `@/shared/lib/api` and routes from `API` in `@leiloes/shared`; wrap it in a react-query hook next to it. Writes get the Turnstile header automatically; reads wait for the read pass.

## i18n workflow
- Every user-visible string is a key: `const { t } = useTranslation('<domain>')`; common strings `t('common:buttons.save')` (the `common` namespace is also the fallback).
- Add the key to BOTH `en` and `pt-BR` files in the same change. `shared/i18n/parity.test.ts` fails on a missing key, an empty value, mismatched `{{variables}}`, or a missing `errors.<CODE>` for any code in `@leiloes/shared`.
- Errors: `translateError(t, apiError)` -> `common:errors.<code>` interpolated with `error.data`. Money/date inside messages: `{{minNextBidCents, money}}`, `{{startsAt, datetime}}`.
- Enums: `common:lotState.LIVE`, `common:viewerStatus.LEADING`, `common:auditStatus.INTACT`, `common:walletEntryType.DEPOSIT`.
- Avoid plural suffix keys; prefer wording that works for any count (the parity test ignores `_one/_other/_many` suffixes if you do need them).
- Form validation: use the shared zod schemas + `zodFieldErrors(error)`; field errors are i18n keys rendered by `FormField` (`error="validation.required"` or `{key, values}`).
- Language: detected from `localStorage('locale')`, then the browser, fallback `en`; `setLocale()` persists it and sets `<html lang>`.
- Formatting always follows the active language (`Intl`), money is integer BRL cents.

## Test ids and E2E
Convention: `data-testid="<domain>-<element>"` in kebab-case (`auth-email`, `auth-submit`, `layout-balance`, `security-retry`). Page roots are `page-<name>` (`page-home`, `page-room`, `page-sign-in`, `page-verification-failed`, `page-not-found`, `page-forbidden`). Layout: `layout-header`, `layout-sign-in`, `layout-sign-up`, `layout-user-menu`, `layout-sign-out`, `layout-balance` (+ `layout-balance-value`, `data-cents`), `layout-notifications`, `layout-nav-<name>`, `language-switcher` (+ `language-switcher-en`, `language-switcher-pt-BR`). Kit: `toast`, `toast-region`, `pagination-*`, `<testid>-confirm` / `-cancel` for ConfirmDialog.
E2E should target `data-testid` first; use role/text only for strings that do not change with the language (or run with the `en` locale: set `localStorage.locale = 'en'` or the browser language). Countdowns expose `data-remaining-ms` and `Money` exposes `data-cents`, so assertions do not depend on formatting.

## Testing
Test utilities in `src/test/utils.tsx`: `renderWithProviders(ui, {route, auth})`, `makeUser('bidder'|'auctioneer')`, `makeAuth(user)`, `mockFetch({'GET /api/x': {status, body}})`. Mock `@/shared/lib/turnstile` in tests that go through `api.ts` (see `Header.test.tsx`). `src/test/setup.ts` resets the language to English after each test.

## Notes for domain owners
- Stub pages only render a translated title: replace the body, keep the `data-testid`.
- `RealtimeBridge` (mounted once in `App`) already applies `wallet:updated` to the wallet cache and turns `lot:outbid` into a bell notification + toast; room pages only need `useLotSocket(lotId, handlers)` and, for visitors, polling with `RULES.VISITOR_POLL_MS`.
- Dark mode is `data-theme="dark"` on `<html>` (toggle in the header); style with the CSS variables in `tokens.css` (`--surface`, `--strong`, `--text-2`...) instead of hard-coded colors.

## Responsive, theme and accessibility (shared layer)
- Header: desktop as in the design; at <= 860px (`HEADER_COMPACT_QUERY`) it becomes logo + compact balance chip + bell + hamburger, and a modal drawer (`NavDrawer`) holds search, permission-based navigation, account actions, language and theme. Only one variant is rendered at a time, so test ids are never duplicated (`layout-menu-toggle`, `layout-drawer`, `layout-drawer-close`).
- Theme: `useTheme()` (`shared/lib/theme.ts`): manual choice in `localStorage('theme')`, else `prefers-color-scheme`, else light; `index.html` applies it before first paint. Use tokens only (`--gold-text` for gold as text, `--muted`, `--surface`...); all pairs in `tokens.css` are WCAG AA.
- Dialogs: `useDialogBehavior(ref, {active, onEscape})` (focus trap, Escape, scroll lock, focus restore) is shared by `Modal` and the drawer. `Tabs` has roving tabindex + arrow keys.
- Titles: `<PageShell title={t('...')} description={t('...')}>` (or `usePageTitle`) sets `<title>`/meta description; pages that do not pass one get the route default from `app/RouteEffects.tsx` (`common:pageTitle.*`). `RouteEffects` also restores scroll (top on new page, saved position on Back) and focuses `<main>` after in-app navigation.
- `Stage` lazy-loads images; pass `priority` for above-the-fold ones. `Countdown` announces only "last minute" and "ended" (polite).
- Accessibility check: `cd e2e && npx playwright test tests/a11y` (axe, serious/critical, en + pt-BR, light + dark, 390px drawer).
