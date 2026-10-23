# CLAUDE.md — Auction House (Casa Áurea Leilões)

Online auction house for collectible items (cards via the public Scryfall API). Auctioneers publish lots from external items;
bidders deposit simulated balance, bid live and receive a shareable receipt; anyone can audit a lot's bid history.
Stack: **TypeScript everywhere** — NestJS + Prisma + PostgreSQL (API), React + Vite (web), Socket.IO (realtime), Playwright (E2E).

## 0. Hard rules (non-negotiable)
1. **Everything in code is English**: identifiers, comments, commit messages, test names, DB columns, log messages, **API responses** (messages, enums, error codes). No Portuguese in `apps/` and `packages/`. **Exceptions:** (a) tests that assert the pt-BR translation itself (i18n, language switcher, formats) may contain the pt-BR text they verify; (b) brand and package names ("Casa Áurea", the `leiloes` scope/database prefix) stay as they are.
2. **The UI is bilingual via i18n** (`en` and `pt-BR`, i18next). Every user-visible string lives in locale files, never in components. Every key must exist in both languages (a parity test enforces it). The API only speaks English: the web translates by `code`/keys.
3. **Domain-oriented structure, mirrored in back and front** (see §2). A domain owns its code; other domains use it only through its public API (`index.ts` / exported service).
4. **Reusable components**: build from the shared UI kit (`apps/web/src/shared/ui`); extract a component the second time you need it; domain components compose shared ones.
5. Money = integer **cents** (BRL). Time = `ClockService.now()` on the API (never `new Date()` in business logic); the web follows the server clock.
6. Every business rule has an ID (`BR-*`, see `docs/product/requirements.md`) cited in code comments/tests where enforced, and at least one automated test.
7. Product docs (for Notion) are Portuguese under `docs/product`; engineering docs are English under `docs/engineering`; delivery tracking under `docs/delivery`.

## 1. Domains
| Domain | Responsibility | Depends on |
|---|---|---|
| `auth` | sign-up, login, session (JWT cookie), RBAC (roles/permissions as data), global `AuthGuard` | kernel |
| `payments` | wallet (total / committed / available), simulated deposit, ledger entries, atomic commit/release/settle | kernel, realtime |
| `catalog` | external item provider (Scryfall), normalization, cache of viewed items, test-mode simulation | kernel |
| `audit` | tamper-evident per-lot hash chain (HMAC), verification, public audit view | kernel, auctions (read model only) |
| `auctions` | lots (create/cancel/scheduling), showcase, bidding engine (anti-sniping), settlement + receipts, my-bids, lot read model | kernel, auth (`AuthService.userFromId`), payments, audit, catalog, realtime |
| `security` | Cloudflare Turnstile (invisible): global guard, verify endpoint, read pass | kernel |
| `realtime` | Socket.IO gateway + `RealtimeService` facade (infrastructure) | auth, security (read pass at handshake), auctions (read model) |
| `testing` | `/api/test/*` endpoints (only when `TEST_MODE=1`): reset, clock, run-closer | everything |
Dependency rule: arrows only point down the table's "Depends on". `auctions` is the only domain that orchestrates others.
**Known cycles (accepted, documented as D1 in `docs/engineering/architecture.md`):** `auctions <-> audit` and `auctions <-> realtime`. They exist because `audit` and `realtime` need the lot read model (`LotsReadService`) that lives in `auctions`, while `auctions` calls `AuditService.append` and `RealtimeService.emit*`. Nest never sees a circular dependency: `RealtimeModule` is `@Global` and the read model is its own provider with no further dependencies. On extraction both sides switch to a `LotSnapshotPort` interface. `catalog -> auctions` (read-only `inActiveLot` badge, D2) is the only other upward read. No other cycles are allowed. Cross-domain
calls go through exported services (e.g. `PaymentsService`), never through another domain's repositories/Prisma models directly (shared kernel Prisma is allowed for read-only joins in the read model).
Domains communicate synchronously via services; side effects for the UI go through `RealtimeService`. Because boundaries are explicit, any domain can be extracted into its own service later (its tables, public service interface and routes are already isolated).

## 2. Folder architecture (identical idea in back and front)
```
apps/api/src/
  main.ts  app.module.ts  config.ts
  shared/                      # kernel: prisma, clock, errors, zod pipe, auth decorators, pseudonym
  domains/<domain>/
    <domain>.module.ts         # Nest module = the domain's public surface
    domain/                    # pure types & rules (no Nest/Prisma imports); created only when the domain has such rules
                               # (auth and auctions have none: auctions keeps its pure rules in application/bidding/bid-rules.ts)
    application/               # use-case services (the public API of the domain)
    infrastructure/            # repositories, external clients (Scryfall, Cloudflare)
    presentation/              # controllers, gateways, guards (HTTP/WS adapters)
    __tests__/                 # specs (Jest + SWC)
  seed/                        # demo/test scenario
apps/web/src/
  app/                         # main.tsx, App.tsx, router, providers (Query, i18n, Auth, Toast, Turnstile)
  shared/
    ui/                        # reusable kit: Button, Chip, Banner, Stage, Money, Countdown, FormField, Modal, Toast, EmptyState, Tabs, Pagination, DataTable...
    layout/                    # Header, Footer, LanguageSwitcher, PageShell
    lib/                       # api client, turnstile, socket, server clock, format (Intl), query client
    i18n/                      # i18n init + locales/{en,pt-BR}/common.json (errors.*, enums, formats)
    styles/                    # design tokens + base CSS
  domains/<domain>/            # auth | payments | catalog | auctions | audit | security
    api/                       # request functions + react-query hooks
    components/                # domain components (compose shared/ui)
    pages/                     # route components (thin: compose components + hooks)
    i18n/{en,pt-BR}.json       # namespace = domain name
    index.ts                   # public exports of the domain
packages/shared/               # contract: DTO types, zod schemas, routes, events, error catalog, business constants/helpers
e2e/                           # Playwright (tests/, demo/ videos, support/)
docs/                          # product (PT), engineering (EN), delivery
design/                        # UI prototypes and the annotated screen guide (visual reference)
```

## 3. Backend conventions
- Errors: `throw new AppError('CODE', data?)` with codes from `packages/shared/src/errors.ts` (English). Validate input with `ZodPipe(schema)` using the shared zod schemas.
- Authorization: `@RequirePermission(PERMISSIONS.X)` / `@RequireLogin()`; current user via `@CurrentUser()`. Routes without a decorator are public. Never check role names.
- Transactions & locks (BR-BID-08, BR-WALLET-06): inside `prisma.$transaction`, first `SELECT … FOR UPDATE` the lot row, then the wallets involved in ascending `userId`. Emit realtime events after commit.
- Public service interfaces (exact signatures in `docs/engineering/architecture.md`): `PaymentsService` (getWallet, commit, release, settle, deposit, entries, emitWallet), `AuditService` (append, verify, getAuditView), `LotsReadService` (summary, getRoom), `BiddingService.placeBid`, `SettlementService.closeDueLots/closeLot`, `CatalogService` (search, getItem, recent, snapshotFor, setMode).
- Turnstile (BR-SEC): writes need header `cf-turnstile-response` (fresh token each), reads and the socket need the `ts_pass` cookie. Dev/E2E use Cloudflare test keys (see `docs/engineering/security-turnstile.md`). `TURNSTILE_ENFORCE=0` only in unit tests of other domains.
- Production guard: `assertSafeConfig()` (`config.ts`, called by `bootstrap()`) makes the API refuse to start when `NODE_ENV=production` with `TEST_MODE=1`, `TURNSTILE_ENFORCE=0`, or `JWT_SECRET`/`AUDIT_SECRET`/`PSEUDONYM_SECRET` unset or equal to the dev defaults (see `docs/engineering/deploy.md`).
- Prisma schema is complete; add NEW migrations only (`npx prisma migrate dev --create-only --name x`), then `npm run db:template -w @leiloes/api`.

## 4. Frontend conventions
- Routes live in `app/router.tsx` (lazy pages from `domains/*/pages`). Pages are thin; logic in hooks (`domains/*/api`), UI in components.
- Data: TanStack Query. Realtime: `shared/lib/socket` hook for signed-in users; visitors poll (`RULES.VISITOR_POLL_MS`). Countdown from server clock offset (`useServerClock`).
- i18n: `useTranslation('<domain>')`; common strings in `common`. Errors: `t('common:errors.' + code, data)`. Enum/state labels via keys (`common:lotState.LIVE`, `common:viewerStatus.LEADING`...). Item attributes: `catalog:attributes.<key>`. Pseudonym: `auctions:bidderPseudonym` with `{code}`. Format money/dates with `Intl` using the active language (`shared/lib/format`). Language switcher persists to `localStorage('locale')`; default from browser, fallback `en`.
- Styling: design tokens + classes from `design/styles.css` (ported to `shared/styles`). Dark mode via `data-theme` (optional feature).
- Test ids: `data-testid="<domain>-<element>"` in kebab-case; E2E uses them (and role/text only when i18n-stable).
- A domain imports another domain only via its `index.ts`.

## 5. Testing & quality (BR-QA)
- Shared contract unit: Vitest (`npm test -w @leiloes/shared`, tests in `packages/shared/test`).
- API unit/integration: Jest with **@swc/jest** (`npm test -w @leiloes/api`, helper `apps/api/test/app.ts` → isolated DB per suite from `leiloes_template`).
- Web unit: Vitest + Testing Library (`npm test -w @leiloes/web`), including the i18n parity test.
- E2E: Playwright (`npm test -w @leiloes/e2e`): real API + web + Postgres, Turnstile test keys, controllable clock (`/api/test/clock`), simulated catalog (`/api/test/catalog`), tampering via direct SQL. Demo videos: `npm run demo -w @leiloes/e2e` → `docs/delivery/videos/`.
- Local DB: Postgres 16 at `localhost:5432` (role `lucascosta`). Databases: `leiloes` (dev), `leiloes_template` (tests), `leiloes_e2e` (E2E).
- Business-rule citations are enforced: `apps/api/test/traceability.spec.ts` fails when a `BR-*` of `docs/product/requirements.md` has no citation in production code or in a test.
- Commands: `npm run build:shared` after changing `packages/shared`; `npm run dev:api` (3001), `npm run dev:web` (5173).

## 6. Docs map
`docs/product/` (PT, Notion-ready): vision, requirements (business rules `BR-*`), user stories, flows, use cases & test mapping, glossary.
`docs/engineering/` (EN): architecture, API contract, RBAC, i18n, realtime, Turnstile, testing, audit integrity, ADRs, README/runbook.
`docs/delivery/`: progress tracker, requirements traceability matrix (validation result), demo videos index.
Notion export: every file is plain Markdown with tables; import the `docs/` folder as-is.

## 7. Working with parallel agents
Each agent owns specific directories (listed in its brief). Do not edit files outside your scope; shared contract changes (`packages/shared`, Prisma) must be announced in your final report. Do not commit (the orchestrator does). Do not leave servers running; ports: web 5200–5299, API 3200–3299 for ad-hoc runs. New dependency: `npm install <pkg> -w <workspace>`.
