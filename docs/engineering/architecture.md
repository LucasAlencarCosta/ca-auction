# Architecture

> Scope: the API (`apps/api`) and the shared contract (`packages/shared`). The web app has its own pass later (see [i18n.md](i18n.md)).
> Everything below was written from the code in the repository, not from intentions. Where code and product docs disagree, the section says so ("Known deviations").

Casa Aurea Leiloes is a **modular monolith organized by bounded context (domain)**: one deployable NestJS process, one PostgreSQL database, one Socket.IO server. Each domain owns its code and its tables, exposes a Nest module with application services, and talks to other domains only through exported services. Controllers, gateways and guards are thin adapters.

Related documents: [domains.md](domains.md) (per-domain reference), [api-reference.md](api-reference.md), [rbac.md](rbac.md), [realtime.md](realtime.md), [security-turnstile.md](security-turnstile.md), [audit-integrity.md](audit-integrity.md), [bidding-and-settlement.md](bidding-and-settlement.md), [testing.md](testing.md), [adr/](adr/).

## 1. Domain map

```mermaid
flowchart TB
  subgraph Kernel["Shared kernel (apps/api/src/shared)"]
    PRISMA["PrismaService (Db / Tx types)"]
    CLOCK["ClockService"]
    ERR["AppError + AllExceptionsFilter"]
    ZOD["ZodPipe"]
    PSEUDO["pseudonymFor()"]
    DEC["RequirePermission / RequireLogin / CurrentUser"]
    HEALTH["GET /time, GET /health"]
  end

  SEC["security\n(Turnstile guard, read pass)"]
  AUTH["auth\n(sessions, RBAC, AuthGuard)"]
  PAY["payments\n(wallet, ledger)"]
  CAT["catalog\n(Scryfall, cache)"]
  AUD["audit\n(HMAC hash chain)"]
  RT["realtime\n(Socket.IO gateway + RealtimeService)"]
  TST["testing\n(/api/test/*, TEST_MODE=1)"]

  subgraph AUC["auctions"]
    READ["LotsReadService\n(read model)"]
    LOTS["lots / showcase / seller panel"]
    BID["bidding"]
    SET["settlement + ticker + receipts + my bids"]
  end

  SEC --> CLOCK
  AUTH --> PRISMA
  PAY --> PRISMA
  PAY --> RT
  CAT --> PRISMA
  AUD --> PRISMA
  AUD --> READ
  READ --> PRISMA
  LOTS --> CAT
  LOTS --> AUD
  LOTS --> READ
  LOTS --> RT
  BID --> AUTH
  BID --> PAY
  BID --> AUD
  BID --> READ
  BID --> RT
  SET --> PAY
  SET --> AUD
  SET --> READ
  SET --> RT
  RT --> AUTH
  RT --> SEC
  RT --> READ
  TST --> AUTH
  TST --> CAT
  TST -.->|"dynamic lookup"| SET
  TST --> CLOCK
```

| Domain | Folder | Nest module(s) | Owns tables |
|---|---|---|---|
| kernel | `src/shared` | `KernelModule` (global) | none |
| security | `src/domains/security` | `SecurityModule` (global) | none (stateless) |
| auth | `src/domains/auth` | `AuthModule` (global) | `Role`, `Permission`, `RolePermission`, `User` |
| payments | `src/domains/payments` | `PaymentsModule` | `wallets`, `wallet_entries` |
| catalog | `src/domains/catalog` | `CatalogModule` | `catalog_item_cache` |
| audit | `src/domains/audit` | `AuditModule` | `audit_entries` |
| auctions | `src/domains/auctions` | `AuctionsModule` = `LotsReadModule` + `LotsModule` + `BiddingModule` + `SettlementModule` | `lots`, `bids`, `receipts` |
| realtime | `src/domains/realtime` | `RealtimeModule` (global) | none (in-memory rooms) |
| testing | `src/domains/testing` | `TestingModule` | none (truncates everything on reset) |

`app.module.ts` imports `KernelModule, RealtimeModule, SecurityModule, AuthModule, PaymentsModule, CatalogModule, AuditModule, AuctionsModule, TestingModule`. **`SecurityModule` is imported before `AuthModule` on purpose**: both register an `APP_GUARD`, and Nest runs global guards in registration order, so Turnstile runs before authentication (covered by the test "TurnstileGuard runs BEFORE AuthGuard").

### Dependency rules

1. A domain may use another domain only through the other domain's **exported service** (for example `PaymentsService.commit`), never through its repositories or controllers.
2. `auctions` is the only domain that **orchestrates** others (payments + audit + catalog + realtime inside one use case).
3. Side effects aimed at the UI go through `RealtimeService` and are emitted **after** the database transaction commits.
4. Pure rules live in `domain/` files with no Nest and no Prisma imports (`wallet.ts`, `chain.ts`, `turnstile.rules.ts`, `handshake.ts`, `clock-input.ts`) or in `packages/shared` (`rules.ts`: `lotState`, `minAcceptableBid`, `computeExtension`). They are unit-testable without a database.
5. Business logic never calls `new Date()`; it uses `ClockService.now()` (see [ADR-005](adr/ADR-005-server-clock.md)).
6. Money is integer cents everywhere (see [ADR-004](adr/ADR-004-money-in-cents.md)).
7. Every refusal is `throw new AppError(CODE, data?)` with a code from `packages/shared/src/errors.ts`.
8. Authorization is by permission, never by role name (see [rbac.md](rbac.md)).

### Known deviations from the rules above

These exist in the code today. They are documented here so nobody is surprised; none of them changes behavior.

| # | Deviation | Where | Impact / path to fix |
|---|---|---|---|
| D1 | Cycles at table level: `realtime -> auctions` (read model) and `auctions -> realtime` (facade); `audit -> auctions` (read model) and `auctions -> audit`. Broken in code by (a) `RealtimeModule` being `@Global`, and (b) the read model living in its own `LotsReadModule`/provider with no further dependencies. | `realtime.module.ts`, `audit.module.ts` | On extraction, both sides must depend on an interface (`LotSnapshotPort`) instead of the concrete `LotsReadService`. |
| D2 | `CatalogService.decorate()` reads the `lots` table directly to compute `inActiveLot` (BR-LOT-10 badge). | `catalog.service.ts` | Read-only join through the shared Prisma client. On extraction it becomes a query port `ActiveItemsPort.isActive(source, sourceId)` served by auctions. |
| D3 | **Resolved.** `BiddingService.assertMayBid` used to compare `user.role === 'auctioneer'`. It now chooses `BID_AUCTIONEER_NOT_ALLOWED` when the user holds `lot.create` and not `bid.place`, and `FORBIDDEN` otherwise: no role name is read anywhere. | `bidding.service.ts` | Tested with a custom role (`bidding.spec.ts`, "BR-RBAC-01 ... by permission"). |
| D4 | `POST /lots/:id/bids` is decorated with `@RequireLogin()` (not `@RequirePermission('bid.place')`); the service enforces `bid.place` after the lot-independent checks so the auctioneer gets its own code. Visitors still get `AUTH_REQUIRED`. | `bidding.controller.ts` | Same externally observable contract as BR-BID-05/07. |
| D5 | **BR-SEC-07 is partly met** (decision, [ADR-007](adr/ADR-007-turnstile-write-token-read-pass.md)): with Cloudflare down, verification and every write fail closed, but reads and the socket of a client that already holds a valid `ts_pass` keep working until the pass expires (TTL 4 min), because reads never call Cloudflare. Accepted to keep public reads available; the pass is signed, short-lived and cannot be renewed without Cloudflare. | `security.service.ts`, `turnstile.rules.ts` | Test: "Cloudflare being down does not affect holders of a valid pass". Stricter option: shorter pass TTL or a Cloudflare health flag consulted on reads. |
| D6 | **BR-WALLET-07/08, auctioneer statement** (decision): the seller credit is recorded in the ledger (`SETTLEMENT_CREDIT`), but the auctioneer has no `wallet.view` and no wallet screen; received money appears as the total in the seller panel (`GET /lots/mine`, `totalReceivedCents`) and per lot. A separate statement for the auctioneer is out of scope. | `rbac.md`, `sellerPanel.ts` | To enable it later: `INSERT` a `RolePermission` row giving `wallet.view` to `auctioneer` (no code change) and expose the menu entry by permission. |
| D7 | `audit` reads `lots`, `bids` and `receipts` and writes `lots.chainHead` in the same transaction as the appended entry (the anchor must be atomic with the chain, BR-AUD-04). It is the only cross-domain table write. | `audit.service.ts` | On extraction, `append` returns the new head and `auctions` stores it, or both run in one shared transaction. |

## 2. Layers inside a domain

```
domains/<domain>/
  <domain>.module.ts      Nest module = public surface
  domain/                 pure types and rules (no Nest / Prisma)
  application/            use-case services = the domain's public API
  infrastructure/         external clients and adapters (Scryfall, Cloudflare)
  presentation/           controllers, gateways, guards (HTTP / WS adapters)
  __tests__/              Jest specs
```

| Domain | `domain/` | `application/` | `infrastructure/` | `presentation/` |
|---|---|---|---|---|
| auth | (empty) | `auth.service.ts`, `rbac.service.ts` | (empty) | `auth.controller.ts`, `auth.guard.ts` |
| payments | `wallet.ts` | `payments.service.ts` | (empty) | `payments.controller.ts` |
| catalog | `catalog.types.ts` | `catalog.service.ts` | `scryfall.client.ts`, `scryfall.normalizer.ts` | `catalog.controller.ts`, `catalog-test.controller.ts` |
| audit | `chain.ts` | `audit.service.ts` | (empty) | `audit.controller.ts` |
| auctions | (empty; pure rules are in `packages/shared/src/rules.ts` and `application/bidding/bid-rules.ts`) | `lots-read.service.ts`, `lots/*`, `bidding/*`, `settlement/*` | (empty) | `lots/`, `bidding/`, `settlement/` controllers |
| security | `turnstile.rules.ts` | `security.service.ts` | `cloudflare-turnstile.client.ts` | `turnstile.controller.ts`, `turnstile.guard.ts` |
| realtime | `handshake.ts` | `realtime.service.ts` | (empty) | `lots.gateway.ts` |
| testing | `clock-input.ts` | `testing.service.ts` | (empty) | `testing.controller.ts`, `test-mode.guard.ts` |

`auctions` is split into feature modules, each importing only what it needs:

| Module | Imports | Provides | Controllers |
|---|---|---|---|
| `LotsReadModule` | none | `LotsReadService` | none |
| `LotsModule` | `LotsReadModule`, `CatalogModule`, `AuditModule` | `LotsService`, `ShowcaseService`, `SellerPanelService` | `LotsController` |
| `BiddingModule` | `LotsReadModule`, `PaymentsModule`, `AuditModule` | `BiddingService` | `BiddingController` |
| `SettlementModule` | `LotsReadModule`, `PaymentsModule`, `AuditModule` | `SettlementService`, `SettlementTicker`, `ReceiptsService`, `MyBidsService` | `ReceiptsController`, `MyBidsController` |

## 3. Request lifecycle

### HTTP

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant X as Express (cookie-parser)
  participant T as TurnstileGuard (global)
  participant A as AuthGuard (global)
  participant G as Route guards such as TestModeGuard
  participant P as ZodPipe
  participant H as Controller and Service
  participant F as AllExceptionsFilter

  C->>X: HTTP /api/...
  X->>T: req.cookies available
  alt exempt route (GET /health, POST /turnstile/verify, /test/* in TEST_MODE)
    T-->>A: pass
  else write (POST/PUT/PATCH/DELETE)
    T->>T: header cf-turnstile-response then Cloudflare siteverify on every request
  else read (GET)
    T->>T: cookie ts_pass: signature + expiry (no Cloudflare call)
  end
  T-->>F: TURNSTILE_FAILED 403 {reason} (on failure)
  A->>A: session cookie -> req.user (or null)
  A->>A: @RequirePermission / @RequireLogin
  A-->>F: AUTH_REQUIRED 401 or FORBIDDEN 403 {permission} (on failure)
  A->>G: continue
  G->>P: continue (TestModeGuard: 404 when TEST_MODE != 1)
  P-->>F: VALIDATION_FAILED 400 {fields[]} (on failure)
  P->>H: validated DTO
  H-->>F: AppError(code, data) or unexpected error
  F-->>C: { code, message, data? } with the status from ERRORS
```

Key points:

- **Order is fixed:** cookie parsing, Turnstile, auth/permissions, route guards, validation pipes, controller, service. A bot is refused before it can probe which routes need a session.
- Routes without `@RequirePermission` or `@RequireLogin` are **public**; `req.user` is still attached when a valid session exists (the lot room uses it to compute the `viewer` block).
- `AuthGuard` loads the user and the role permissions from the database on every request, so permission changes in the database take effect immediately (no re-login).
- `AllExceptionsFilter` is registered by `createApp()` in `main.ts` (and by `test/app.ts`); it is **not** an `APP_FILTER`. Any new bootstrap path must register it. It maps non-coded HTTP exceptions (a 404 for an unknown route, malformed JSON...) to `LOT_NOT_FOUND` / `VALIDATION_FAILED` (see [api-reference.md](api-reference.md#4-error-codes)).
- The global prefix `api` is set in `createApp()`. Socket.IO lives at `/socket.io` (outside the prefix).

### WebSocket

Guards are HTTP-only (`ctx.getType() !== 'http'` returns `true`). The gateway authenticates in a Socket.IO middleware: valid `session` cookie, then (if enforced) valid `ts_pass` cookie. Details in [realtime.md](realtime.md).

## 4. Data model

Source of truth: `apps/api/prisma/schema.prisma` and the single migration `20261022231826_init` (which also contains the two hand-written constraints below). Schema is complete; changes go in **new migrations only**, then `npm run db:template -w @leiloes/api`.

```mermaid
erDiagram
  Role ||--o{ User : "has"
  Role ||--o{ RolePermission : "grants"
  Permission ||--o{ RolePermission : "granted by"
  User ||--o| wallets : "owns"
  User ||--o{ wallet_entries : "ledger"
  User ||--o{ lots : "sells (SellerLots)"
  User ||--o{ bids : "places"
  lots ||--o{ bids : "has"
  lots ||--o{ audit_entries : "chain"
  lots ||--o| receipts : "settles into"

  Role {
    string id PK
    string name UK
    boolean publicSignup
  }
  Permission {
    string id PK
    string key UK
  }
  RolePermission {
    string roleId PK
    string permissionId PK
  }
  User {
    string id PK
    string email UK
    string passwordHash
    string displayName
    string roleId FK
    datetime createdAt
  }
  wallets {
    string userId PK
    int totalCents
    int committedCents
  }
  wallet_entries {
    string id PK
    string userId FK
    string type
    int amountCents
    string lotId
    string lotTitle
    string idempotencyKey
    datetime createdAt
  }
  catalog_item_cache {
    string source PK
    string sourceId PK
    json snapshot
    datetime fetchedAt
  }
  lots {
    string id PK
    string sellerId FK
    string source
    string sourceItemId
    string title
    json attributes
    int startingBidCents
    int minIncrementCents
    datetime startsAt
    datetime originalEndsAt
    datetime endsAt
    int extendedMs
    int currentBidCents
    string leaderId
    int bidCount
    datetime cancelledAt
    datetime closedAt
    string outcome
    string winnerId
    int finalCents
    string chainHead
  }
  bids {
    string id PK
    string lotId FK
    int seq
    string bidderId FK
    int amountCents
    string idempotencyKey
    datetime createdAt
  }
  audit_entries {
    string id PK
    string lotId FK
    int seq
    string type
    json payload
    string prevHash
    string hash
    datetime createdAt
  }
  receipts {
    string id PK
    string code UK
    string lotId UK
    string winnerId
    string sellerId
    int amountCents
    int bidCount
    string chainHead
    datetime issuedAt
  }
```

Notes on the diagram:

- `catalog_item_cache` has no relationships: it is a cache keyed by `(source, sourceId)`; lots keep their own full copy of the item.
- `lots.leaderId`, `lots.winnerId`, `receipts.winnerId`, `receipts.sellerId` and `wallet_entries.lotId` are plain strings (no foreign keys): they are denormalized facts, and keeping them FK-free makes later extraction of domains easier.
- Physical table names: `Role`, `Permission`, `RolePermission`, `User` keep Prisma's PascalCase (always quoted in SQL); the others are `wallets`, `wallet_entries`, `catalog_item_cache`, `lots`, `bids`, `audit_entries`, `receipts`. Column names are camelCase and must be quoted in raw SQL (`"lotId"`).
- Timestamps are `timestamp(3)` **without time zone**, stored as UTC.
- IDs are `TEXT` (UUID strings generated by Prisma client-side, **not** by a database default): raw `INSERT`s must supply an `id` (for example `gen_random_uuid()::text`).

### Constraints that carry business rules

| Constraint | Table | Rule | Effect |
|---|---|---|---|
| `lots_one_active_per_item` (partial unique index on `(source, "sourceItemId") WHERE "cancelledAt" IS NULL AND "closedAt" IS NULL`) | `lots` | BR-LOT-10 | One active lot per external item, across auctioneers; the check and the insert are one atomic statement. See [ADR-010](adr/ADR-010-partial-unique-index-active-lot.md). |
| `wallet_non_negative` (`CHECK totalCents >= 0 AND committedCents >= 0 AND committedCents <= totalCents`) | `wallets` | BR-WALLET-06 | Last barrier: even a logic bug cannot produce a negative or over-committed balance. `PaymentsService.commit` maps a violation to `BID_INSUFFICIENT_BALANCE`. |
| `UNIQUE (lotId, seq)` | `bids`, `audit_entries` | BR-BID-10, BR-AUD | Sequence numbers cannot collide even if the row lock were bypassed. |
| `UNIQUE (bidderId, lotId, idempotencyKey)` | `bids` | BR-BID-09 | Idempotent bid retries. |
| `UNIQUE (userId, idempotencyKey)` | `wallet_entries` | BR-WALLET-02 | Idempotent deposits. |
| `UNIQUE (code)`, `UNIQUE (lotId)` | `receipts` | BR-SETTLE-03/06 | One receipt per lot, unguessable code. |
| indexes `lots(endsAt)`, `lots(startsAt)`, `lots(sellerId)`, `bids(bidderId)`, `wallet_entries(userId, createdAt)` | | BR-PERF | Showcase, ticker and ledger queries. |

## 5. Public service interfaces

These are the seams between domains (and the first things to turn into network contracts on extraction). More detail per domain is in [domains.md](domains.md).

| Service | File | Signatures |
|---|---|---|
| `PaymentsService` | `payments/application/payments.service.ts` | `getWallet(userId, db?: Db): Promise<Wallet>`; `commit(tx: Tx, userId, cents, lot: {id, title}): Promise<Wallet>` (locks wallet FOR UPDATE; throws `BID_INSUFFICIENT_BALANCE {availableCents, missingCents}`); `release(tx, userId, cents, lot): Promise<Wallet>`; `settle(tx, {winnerId, sellerId, cents, lot}): Promise<{winner: Wallet; seller: Wallet}>` (locks both wallets in ascending userId); `deposit(userId, cents, idempotencyKey?): Promise<Wallet>`; `entries(userId, page): Promise<Page<WalletEntryView>>`; `emitWallet(userId): Promise<void>` |
| `AuditService` | `audit/application/audit.service.ts` | `append(tx, lotId, type, payload, at: Date): Promise<ChainEntry>` (caller already holds the lot lock; updates `lots.chainHead` in the same tx); `verify(lotId): Promise<VerifyResult>`; `getAuditView(lotId): Promise<AuditView>` |
| `LotsReadService` | `auctions/application/lots-read.service.ts` | `summary(lot, now?): LotSummary`; `getRoom(lotId, viewerId \| null, db?): Promise<LotRoom>` |
| `BiddingService` | `auctions/application/bidding/bidding.service.ts` | `placeBid(userId, lotId, amountCents, idempotencyKey?): Promise<PlaceBidResult>` |
| `SettlementService` | `auctions/application/settlement/settlement.service.ts` | `closeDueLots(): Promise<number>` (idempotent); `closeLot(lotId): Promise<boolean>`; `announceOpened(since: Date, now: Date): Promise<number>` |
| `CatalogService` | `catalog/application/catalog.service.ts` | `search(q, page?): Promise<SearchResult>`; `getItem(source, id): Promise<CatalogItem>`; `recent(): Promise<CatalogItem[]>`; `snapshotFor(source, id): Promise<CatalogItem>`; `setMode(mode, missingIds?)` (no effect unless `TEST_MODE=1`) |
| `AuthService` / `RbacService` | `auth/application/*` | `userFromId(id)`, `userFromToken(cookie)`; `ensureBaseData()`, `permissionsOfRole(roleId)`, `publicRoles()` |
| `SecurityService` | `security/application/security.service.ts` | `assertToken(token, ip?)`, `issuePass(res)`, `checkPass(value)`, `verifyPassFromCookieHeader(header)` |
| `RealtimeService` | `realtime/application/realtime.service.ts` | `emitToLot(lotId, event, payload)`, `emitToUser(userId, event, payload)`; no-op when no Socket.IO server is attached (unit tests) |
| `ClockService` | `shared/clock.service.ts` | `now()`, `advance(ms)`, `setNow(date)`, `reset()` |

Test helpers: `apps/api/test/helpers.ts` -> `signup(t, role)`, `fund(t, userId, cents)`; `apps/api/test/audit-fixtures.ts` -> `createLotWithBids`.

## 6. Transactions and locking order (deadlock-free)

Inside one `prisma.$transaction`:

1. `SELECT id FROM lots WHERE id = $1 FOR UPDATE` (the lot row first),
2. then the wallets involved, `SELECT ... FROM wallets WHERE "userId" = ANY(...) ORDER BY "userId" FOR UPDATE`, **always in ascending `userId`**,
3. then writes (bid, lot, ledger, audit),
4. realtime events only **after** the commit; a failed emit is logged and never undoes the transaction.

Operations that take locks: placing a bid, cancelling a lot, closing a lot (lot lock + wallets), deposits (wallet lock only). Full discussion in [bidding-and-settlement.md](bidding-and-settlement.md#3-locking).

## 7. Configuration

Read on demand by `cfg()` (`apps/api/src/config.ts`), so tests can change variables between suites.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | HTTP port |
| `DATABASE_URL` | `postgresql://lucascosta@localhost:5432/leiloes` | PostgreSQL |
| `JWT_SECRET` | `dev-jwt-secret-change-me` | Signs the session JWT **and** the Turnstile read pass (HMAC) |
| `AUDIT_SECRET` | `dev-audit-secret-change-me` | HMAC key of the audit chain; must stay outside the database |
| `PSEUDONYM_SECRET` | `dev-pseudonym-secret-change-me` | HMAC key of bidder pseudonyms |
| `TURNSTILE_SECRET_KEY` | `1x0000000000000000000000000000000AA` | Cloudflare secret (the default is the always-passes test secret) |
| `TURNSTILE_ENFORCE` | `1` | `0` disables the guard (unit tests of other domains only) |
| `TEST_MODE` | off | `1` enables `/api/test/*`, catalog simulation and the Turnstile exemption of `/api/test/*` |
| `COOKIE_SECURE` | off | `1` adds `Secure` to `session` and `ts_pass` cookies (set it behind HTTPS) |
| `SETTLEMENT_TICKER` | on | `0` disables the 1 s closing/opening ticker (unit tests drive the service directly) |
| `WEB_DIST` | `apps/web/dist` next to the API | Folder of the built web app; when it contains `index.html` the API serves it (single-container deploy, section 7.1) |
| `SEED_ON_BOOT` | off | `1` loads the demo scenario at boot if the demo users do not exist |
| `TEST_DB_ADMIN_URL` | `postgresql://lucascosta@localhost:5432` | Jest: server used to create per-suite databases and the template |
| `E2E_DB_ADMIN_URL` | same | Playwright: server used to recreate `leiloes_e2e` |

**Production guard:** `assertSafeConfig()` (same file, called first by `bootstrap()`) throws at startup when `NODE_ENV=production` and `TEST_MODE=1`, or any of the three secrets is unset/empty/equal to the development default, or `TURNSTILE_ENFORCE=0` (see [deploy.md](deploy.md#2-environment-variables)). Production must also use real Turnstile keys; the defaults are public in this repository. `AUDIT_SECRET` is permanent: changing it makes every lot with history report `TAMPERED`. The API has no dotenv loader; see [README.md](README.md#quick-start-local) and [deploy.md](deploy.md) for how variables reach the process.

### 7.1 Single-process serving of the web app

`bootstrap()` in `main.ts` (not `createApp()`, so tests are unaffected) can serve the built web app from the same process: static files with long-lived caching for fingerprinted `/assets/*` and `no-cache` for `index.html`, plus an SPA fallback to `index.html` for any `GET` outside `/api`, `/socket.io` and `/assets`. It does nothing when the build is absent (API-only development). The static shell is served by Express middleware before Nest's router, so it is **not** behind the Turnstile guard; every `/api` route is. Details of building and hosting: [deploy.md](deploy.md).

## 8. Extraction path to separate services

The monolith is built so that any domain can be pulled out without rewriting its callers. Three properties make that true today: (1) each domain owns its tables, (2) callers depend on a service interface (section 5), (3) UI side effects are events published through `RealtimeService`.

```mermaid
flowchart LR
  subgraph Edge["Edge / API gateway"]
    GW["HTTP + WS routing"]
  end
  subgraph MonolithToday["Monolith today"]
    A1[auctions]
    P1[payments]
    AU1[audit]
    R1[realtime]
  end
  subgraph Later["After extraction"]
    A2["auctions-svc\n(lots, bidding, settlement)"]
    P2["payments-svc\n(wallets, ledger)"]
    AU2["audit-svc\n(chain, verify, public view)"]
    R2["realtime-svc\n(Socket.IO + Redis adapter)"]
    BUS[("event bus / outbox")]
  end
  GW --> A2
  A2 -->|"gRPC/HTTP: commit, release, settle"| P2
  A2 -->|"append (same tx -> outbox)"| AU2
  A2 --> BUS
  P2 --> BUS
  BUS --> R2
  GW --> R2
```

| Candidate | What moves | Interface that already exists | What must change |
|---|---|---|---|
| **realtime** (first, cheapest) | `LotsGateway`, `RealtimeService` | `emitToLot` / `emitToUser`; snapshot via `LotsReadService.getRoom` | Replace in-process calls by consuming events from a bus (or keep it in-process and add the Redis adapter, section 9). The gateway needs a `LotSnapshotPort` instead of importing `LotsReadService` (D1). |
| **security** | `TurnstileGuard`, `SecurityService`, Cloudflare client | Stateless: pass = HMAC cookie, token check = outbound HTTP | Becomes a gateway filter / edge worker. Needs the shared `JWT_SECRET` (or its own pass secret) to keep existing passes valid. |
| **catalog** | `CatalogService`, Scryfall client, `catalog_item_cache` | `snapshotFor`, `getItem`, `search`, `recent` | `inActiveLot` (D2) becomes a call/event from auctions; the in-memory search cache and rate-limit queue move to a shared store. |
| **payments** | wallets, ledger | `commit`, `release`, `settle` take a `Tx` today | The hard one: bids need `commit` + `release` atomically with the lot update. Options: (a) keep the wallet and the lot in one service (recommended: they share an atomic invariant), (b) saga with reservations: auctions asks `reserve(userId, cents, lotId, key)`, payments answers, auctions rolls back by `release`. All calls already carry a lot reference and are idempotent-friendly. |
| **audit** | `AuditService`, `audit_entries`, chain code | `append(tx, ...)`, `verify`, `getAuditView` | `append` must stop taking the caller's transaction: write an **outbox** row in the auctions transaction and let audit consume it in order per lot (chain order = lot sequence). `lots.chainHead` is then maintained by audit and read by auctions. The pure `chain.ts` moves unchanged. |
| **auctions** | lots, bids, receipts, bidding, settlement | `placeBid`, `closeDueLots`, `getRoom`, showcase | Stays the core service; it keeps the lot row lock as its concurrency primitive. The ticker needs leader election (section 9). |

Event contract that already decouples the UI: `packages/shared/src/events.ts` (`EVT`, `LotBidEvent`, `LotExtendedEvent`, `LotClosedEvent`, `OutbidEvent`, `Wallet`). These payloads are what an event bus would carry. Routes are all under `/api/<area>`, so path-based routing at a gateway needs no code change.

## 9. Scaling notes

**What is stateless:** HTTP handlers, session (JWT in a cookie), Turnstile read pass (HMAC in a cookie, verified with a shared secret), the audit chain (all state in PostgreSQL), pseudonyms (HMAC). A second API instance behind a load balancer works for HTTP as long as it shares `DATABASE_URL`, `JWT_SECRET`, `AUDIT_SECRET`, `PSEUDONYM_SECRET`.

**What is per-instance state and must change before running N instances:**

| State | Where | Problem with N instances | Remedy |
|---|---|---|---|
| Socket.IO rooms | `LotsGateway` / `RealtimeService.server` (in memory) | `server.to('lot:x').emit()` only reaches sockets connected to the same instance, so a bid accepted on instance A is not pushed to bidders on B. | Add `@socket.io/redis-adapter` in `LotsGateway.afterInit` (`server.adapter(createAdapter(pub, sub))`); `emitToLot/emitToUser` then fan out across instances unchanged. Use sticky sessions (or WebSocket-only transport) at the load balancer. |
| Closing ticker | `SettlementTicker` (`setInterval` 1 s, `lastTick` in memory) | Every instance runs it. **Safety is already guaranteed**: `closeLot` takes `FOR UPDATE` on the lot and re-checks `closedAt`/`endsAt` under the lock, so concurrent closers settle exactly once (tested: "concurrent closes settle exactly once"). **Efficiency and events are not**: N instances poll N times per second, and `announceOpened` would emit `lot:opened` N times (clients ignore duplicates, but it is noise). | Run the ticker on one leader: `pg_try_advisory_lock(<const>)` held by the ticking instance (re-acquired on failover), or a dedicated worker process with the ticker enabled and `SETTLEMENT_TICKER=0` elsewhere. Keep `closeLot` idempotent exactly as is. |
| Catalog search cache + Scryfall queue | `CatalogService.searchCache`, `ScryfallClient.chain` | Cache is per instance; the 100 ms politeness interval is per instance (aggregate rate is N x 10 req/s). | Move cache to Redis and rate-limit centrally (or route all Scryfall calls through one worker). Item cache in PostgreSQL is already shared. |
| `ClockService` offset | `shared/clock.service.ts` | Only non-zero in `TEST_MODE`; irrelevant in production. | None. Never enable `TEST_MODE` with multiple instances. |

**Database is the concurrency authority.** Contention is per lot (bids on the same lot serialize on one row lock) and per wallet; different lots proceed in parallel. Throughput of a single hot lot is bounded by the latency of one bid transaction (a handful of statements). Interactive transactions use `maxWait`/`timeout` of 20 s in `placeBid`; size the Prisma pool (`connection_limit`) so the bursty path (many bidders on a few lots) does not starve public reads.

**Isolating visitors (BR-PERF-01/02/05):** visitors only issue `GET`s and never take locks. Public reads (`GET /lots`, `GET /lots/:id`, audit, receipts) can be served by read replicas or a separate API instance group without code changes in the services (the audit view already uses its own `RepeatableRead` read-only snapshot). The polling cadence is set by the shared constants `VISITOR_POLL_MS` (5 s) and `SHOWCASE_POLL_MS` (10 s). A CDN can absorb receipt/audit pages only if the Turnstile read pass requirement is relaxed for static assets (the API itself always requires the pass).

**Locking strategy summary**

| Concern | Mechanism |
|---|---|
| Bids on one lot are processed one at a time, in arrival order | `SELECT ... FOR UPDATE` on the lot row (arrival order = lock acquisition order) |
| A wallet is never over-committed | wallet row `FOR UPDATE` (ascending `userId`), balance check under the lock, `wallet_non_negative` CHECK as backstop |
| Cancel vs first bid | both take the lot lock; whoever locks first wins (BR-LOT-11) |
| Close vs late bid | both take the lot lock; `closeLot` re-reads `endsAt` under the lock (an extension committed meanwhile moves it) |
| Same item in two lots | partial unique index (a fast pre-check exists only for a friendlier error) |
| Double submit | idempotency unique constraints for bids and deposits |
| Audit chain sequence | caller holds the lot lock; `UNIQUE (lotId, seq)` as backstop |
| Consistent audit read | `RepeatableRead` read-only snapshot over lot + chain + bids |

## 10. Quality gates tied to the architecture

- A business rule has an ID (`BR-*`) cited in code comments and tests where enforced (see [testing.md](testing.md) for the coverage map).
- All code, identifiers, log messages, API messages and error codes are English; the UI is bilingual via i18n ([i18n.md](i18n.md)).
- API responses never include names, e-mails or user IDs in public views (audit, receipt, room history): bidders appear as 4-character pseudonyms.
