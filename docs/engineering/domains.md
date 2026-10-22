# Domains reference

One section per domain of `apps/api/src`. Each section lists the responsibility, the public services (the only thing other domains may call), routes, tables, realtime events, tests and the owner folder. Overview and diagrams: [architecture.md](architecture.md). Route payloads: [api-reference.md](api-reference.md).

Conventions used below: `Db` = `PrismaClient | Tx`; `Tx` = Prisma transaction client; `Page<T>` = `{ items, page, pageSize, total }`; all money is integer cents; all times come from `ClockService`.

## Kernel (`src/shared`)

| Piece | Purpose |
|---|---|
| `PrismaService` (+ types `Tx`, `Db`) | Single Prisma client, connects on module init. Services accept `Db` so callers can compose transactions. |
| `ClockService` | `now(): Date`, `advance(ms)`, `setNow(date)`, `reset()`. The only source of time for business logic. |
| `AppError(code, data?, message?)` | `HttpException` carrying `{ code, message, data? }`; status comes from `ERRORS[code].status`. |
| `AllExceptionsFilter` | Turns any exception into the `ApiError` body (see api-reference). Registered in `createApp()`. |
| `ZodPipe(schema)` | Validates a body/query with the shared zod schemas; failure = `VALIDATION_FAILED { fields: [{ field, message }] }`. |
| `pseudonymFor(lotId, userId)` | First 4 hex chars (uppercase) of `HMAC-SHA256(PSEUDONYM_SECRET, "lotId:userId")`. Stable inside a lot, different across lots. |
| `@RequirePermission(...keys)`, `@RequireLogin()`, `@CurrentUser()` | Auth decorators consumed by the global `AuthGuard`. |
| `HealthController` | `GET /api/time` -> `{ serverNow }`; `GET /api/health` -> `{ ok: true }`. |

Tests: `apps/api/test/smoke.spec.ts` (boot, `/api/time`, base roles), plus every domain spec exercising the pieces.

## auth

**Responsibility:** sign-up, login/logout, session (JWT in httpOnly cookie, 7 days), RBAC as data (roles, permissions, role-permission links), and the global `AuthGuard` that attaches `req.user` and enforces permissions. Details: [rbac.md](rbac.md).

**Public services**

| Service | Signature |
|---|---|
| `AuthService` | `register(input: RegisterInput, res: Response): Promise<PublicUser>` (role must have `publicSignup`, e-mail unique, bcrypt cost 10, creates the wallet row, starts a session) |
| | `login(input: LoginInput, res: Response): Promise<PublicUser>` (single `INVALID_CREDENTIALS` message for wrong e-mail or password) |
| | `logout(res): void` (clears the `session` cookie) |
| | `userFromId(id: string): Promise<AuthUser \| null>` (user + role name + permissions from the database) |
| | `userFromToken(token?: string): Promise<AuthUser \| null>` (verifies the JWT; `null` when missing/invalid/expired; used by the guard and the socket handshake) |
| `RbacService` | `ensureBaseData(): Promise<void>` (idempotent upsert of the default permissions, roles and links; runs on module init) |
| | `permissionsOfRole(roleId): Promise<string[]>` |
| | `publicRoles(): Promise<{ name: string }[]>` |

**Routes:** `POST /auth/register` (201), `POST /auth/login` (200), `POST /auth/logout` (204), `GET /auth/me`, `GET /auth/roles`. All public.

**Tables:** `Role`, `Permission`, `RolePermission`, `User`.

**Events:** none.

**Tests:** `auth/__tests__/auth.spec.ts` (4 tests: sign-up of both roles with permissions, duplicate e-mail / short password / unknown role, single credentials message and session persistence, public roles). Permission enforcement is exercised in the specs of the protected routes (see [rbac.md](rbac.md#6-tests)).

**Owner folder:** `apps/api/src/domains/auth`.

## security

**Responsibility:** invisible Cloudflare Turnstile on every route (BR-SEC-01..09): a global guard, the token verification, the signed 4-minute read pass. Details: [security-turnstile.md](security-turnstile.md).

**Public services**

| Service | Signature |
|---|---|
| `SecurityService` | `verifyToken(token, ip?): Promise<{ success, errorCodes }>` (throws `TURNSTILE_FAILED {reason: VERIFICATION_UNAVAILABLE}` when Cloudflare is unreachable, fail closed) |
| | `assertToken(token, ip?): Promise<void>` (throws `TOKEN_MISSING` / `TOKEN_REUSED` / `TOKEN_INVALID`) |
| | `issuePass(res): void` (sets the `ts_pass` cookie) |
| | `checkPass(value): TurnstileFailReason \| null` (`null` = valid) |
| | `hasValidPass(req): boolean` |
| | `verifyPassFromCookieHeader(header): boolean` (used by the socket handshake) |
| `CloudflareTurnstileClient` (infrastructure) | `siteverify(token, ip?)`: form-urlencoded POST, 4 s timeout, never caches |

**Routes:** `POST /turnstile/verify` (204, exempt from the guard).

**Tables:** none. **Events:** none.

**Tests:** `security/__tests__/turnstile.spec.ts` (29 tests with a simulated Cloudflare: verify, reads/pass, writes/token, exemptions, guard order, handshake helpers).

**Owner folder:** `apps/api/src/domains/security`.

## payments

**Responsibility:** the wallet (total / committed / available), simulated deposit, the ledger, and the atomic commit / release / settle operations used by auctions. Enforces BR-WALLET-01..08.

**Public services (`PaymentsService`)**

| Method | Behavior |
|---|---|
| `getWallet(userId, db?: Db): Promise<Wallet>` | Reads balances; creates the zeroed row if missing. |
| `commit(tx: Tx, userId, cents, lot: {id, title}): Promise<Wallet>` | Locks the wallet `FOR UPDATE`; refuses with `BID_INSUFFICIENT_BALANCE {availableCents, missingCents}` when `cents` does not fit in `total - committed`; writes a `COMMIT` ledger entry. Does not emit. |
| `release(tx, userId, cents, lot): Promise<Wallet>` | Gives `cents` back to available (`RELEASE` entry). Does not emit. |
| `settle(tx, { winnerId, sellerId, cents, lot }): Promise<{ winner, seller }>` | Locks both wallets in ascending `userId`; winner: `committed -= c`, `total -= c`, `SETTLEMENT_DEBIT`; seller: `total += c`, `SETTLEMENT_CREDIT`. Does not emit. |
| `deposit(userId, cents, idempotencyKey?): Promise<Wallet>` | Validates `0 < cents <= RULES.MAX_DEPOSIT_CENTS` (else `DEPOSIT_INVALID_AMOUNT`); wallet lock serializes the user's deposits; repeating `(userId, idempotencyKey)` returns the current wallet without a second credit; emits `wallet:updated` after commit. |
| `entries(userId, page): Promise<Page<WalletEntryView>>` | Ledger, newest first (`createdAt desc, id desc`), page size `RULES.PAGE_SIZE`. |
| `emitWallet(userId): Promise<void>` | Emits `wallet:updated` to room `user:{id}`; callers invoke it after their transaction commits. |

Ledger timestamps per user are strictly increasing (`nextEntryTime` adds 1 ms when the clock is frozen or two entries share a millisecond), so the statement order is stable.

**Routes:** `GET /wallet` (`wallet.view`), `POST /wallet/deposit` (`wallet.deposit`, 200), `GET /wallet/entries?page` (`wallet.view`).

**Tables:** `wallets` (CHECK `wallet_non_negative`), `wallet_entries` (types `DEPOSIT`, `COMMIT`, `RELEASE`, `SETTLEMENT_DEBIT`, `SETTLEMENT_CREDIT`; unique `(userId, idempotencyKey)`).

**Events emitted:** `wallet:updated` (payload `Wallet`) to `user:{id}`.

**Tests:** `payments/__tests__/payments.spec.ts` (24), `payments/__tests__/wallet-rules.spec.ts` (6, pure rules); concurrency of wallets in `auctions/__tests__/bidding-concurrency.spec.ts`.

**Owner folder:** `apps/api/src/domains/payments`.

## catalog

**Responsibility:** the only door to the external item provider (Scryfall): search, normalization into `CatalogItem`, cache of viewed items (fallback when the provider is down), snapshot for new lots, and test-mode simulation of the provider (BR-EXT-01..06, BR-QA-07).

**Public services (`CatalogService`)**

| Method | Behavior |
|---|---|
| `search(q, page = 1): Promise<{ items, page, total, fromCache }>` | In-memory TTL cache of 60 s per `(query, page)`, max 200 entries; provider failure -> `SEARCH_UNAVAILABLE {recent}`, 429 -> `SEARCH_RATE_LIMITED {retryAfterSec}`. Every result is stored in `catalog_item_cache`. |
| `getItem(source, id): Promise<CatalogItem>` | Serves the cached copy for 24 h; otherwise asks the provider. Unknown source / vanished item -> `ITEM_UNAVAILABLE`. |
| `recent(): Promise<CatalogItem[]>` | Last 12 items by `fetchedAt`. |
| `snapshotFor(source, id): Promise<CatalogItem>` | Used when creating a lot: confirms with the provider that the item still exists; falls back to the cached copy only if the provider **fails** (not if the item vanished). |
| `setMode(mode, missingIds?)` | Test-mode simulation: `normal`, `down`, `rate_limited`, `no_image`, `no_title`; `missingIds` answer "not found". No effect unless `TEST_MODE=1`. |

Every returned item is decorated with `inActiveLot` (a non-cancelled, non-closed lot exists for it) and `fromCache`. `ScryfallClient` serializes calls with a 100 ms minimum interval, 5 s timeout and the required `User-Agent`.

**Routes:** `GET /catalog/search?q&page`, `GET /catalog/recent`, `GET /catalog/items/:source/:id` (all `catalog.search`); `POST /test/catalog` (TEST_MODE only, 404 otherwise).

**Tables:** `catalog_item_cache` (reads `lots` for `inActiveLot`, deviation D2 in the architecture).

**Events:** none.

**Tests:** `catalog/__tests__/catalog.spec.ts` (26, with fixtures in `__tests__/fixtures/cards.ts`).

**Owner folder:** `apps/api/src/domains/catalog`.

## audit

**Responsibility:** tamper-evident per-lot history. Appends facts to an HMAC hash chain inside the caller's transaction, recomputes verification on every read, serves the public audit view. Details: [audit-integrity.md](audit-integrity.md).

**Public services (`AuditService`)**

| Method | Behavior |
|---|---|
| `append<T extends AuditType>(tx, lotId, type: T, payload: AuditPayloads[T], at: Date): Promise<ChainEntry>` | Computes `seq`, `prevHash`, `hash` (`HMAC-SHA256(AUDIT_SECRET, canonical JSON)`), inserts the entry and sets `lots.chainHead`. The caller already holds the lot row lock. |
| `verify(lotId): Promise<VerifyResult>` | `{ status: 'INTACT' \| 'TAMPERED', firstBrokenSeq, problems[], verifiedAt }`; `LOT_NOT_FOUND` for an unknown lot. |
| `getAuditView(lotId): Promise<AuditView>` | Public view with pseudonyms only; reads lot + chain + bids in one `RepeatableRead` snapshot. |

Payloads: `BID { bidId, bidderId, amountCents, at }`, `EXTENSION { endsAt, extendedMs, addedMs, at }`, `CANCELLED { at }`, `CLOSED { outcome, winnerId, finalCents, at }`. Pure logic (`canonicalJson`, `computeHash`, `buildEntry`, `checkChain`) is in `domain/chain.ts`.

**Routes:** `GET /lots/:id/audit` (public).

**Tables:** `audit_entries` (writes); reads `lots`, `bids`, `receipts`.

**Events:** none.

**Tests:** `audit/__tests__/chain.spec.ts` (16, pure), `audit/__tests__/audit.spec.ts` (33, integration with tampering and privacy). Shared fixture: `apps/api/test/audit-fixtures.ts`.

**Owner folder:** `apps/api/src/domains/audit`.

## auctions

**Responsibility:** lots (create / cancel / states derived from the clock), the public showcase, the seller panel, the bidding engine with anti-sniping, settlement and receipts, my-bids, and the lot read model. The only domain that orchestrates others. Details: [bidding-and-settlement.md](bidding-and-settlement.md).

**Public services**

| Service | Signature |
|---|---|
| `LotsReadService` | `summary(lot, now?): LotSummary`; `getRoom(lotId, viewerId \| null, db?): Promise<LotRoom>` (history newest first; `viewer` block with pseudonym, status, rank and highest bid when a viewer is given; `receiptCode` only for the winner) |
| `LotsService` | `create(sellerId, input: CreateLotInput): Promise<LotRoom>`; `cancel(sellerId, lotId): Promise<LotRoom>` |
| `ShowcaseService` | `list(area: 'live' \| 'scheduled' \| 'ended', page, filters?: { q, minCents, maxCents, endsWithinMin }): Promise<ShowcasePage>` |
| `SellerPanelService` | `mine(sellerId, state?: 'live' \| 'scheduled' \| 'ended' \| 'cancelled', page): Promise<SellerPanel>` |
| `BiddingService` | `placeBid(userId, lotId, amountCents, idempotencyKey?): Promise<PlaceBidResult>` |
| `SettlementService` | `closeDueLots(): Promise<number>`; `closeLot(lotId): Promise<boolean>`; `announceOpened(since, now): Promise<number>` |
| `SettlementTicker` | `tick(): Promise<void>`; runs at boot and every 1000 ms unless `SETTLEMENT_TICKER=0` |
| `ReceiptsService` | `get(code): Promise<ReceiptView>` (`RECEIPT_NOT_FOUND`) |
| `MyBidsService` | `list(userId, tab: 'participating' \| 'history', page): Promise<Page<MyBidItem>>` |

Pure helpers: `application/bidding/bid-rules.ts` (`assertValidAmount`, `assertBidAcceptable`, `MAX_BID_CENTS`), `application/lots/lot-filters.ts` (Prisma `where` for derived states), `application/settlement/viewer-standing.ts`, `receipt-code.ts`; shared rules in `packages/shared/src/rules.ts`.

**Routes**

| Route | Permission | Handler |
|---|---|---|
| `GET /lots` | public | showcase |
| `POST /lots` | `lot.create` | create lot (201) |
| `GET /lots/mine` | `lot.view_own` | seller panel |
| `GET /lots/:id` | public | lot room |
| `POST /lots/:id/cancel` | `lot.cancel` | cancel (200) |
| `POST /lots/:id/bids` | login (+ `bid.place` in the service) | place bid (201) |
| `GET /receipts/:code` | public | receipt |
| `GET /me/bids?tab&page` | `bids.view_own` | my bids |

(`GET /lots/:id/audit` belongs to the audit domain; `GET /lots/mine` is declared before `:id` so `mine` is not read as an id.)

**Tables:** `lots`, `bids`, `receipts` (writes), and through services: `wallets` / `wallet_entries` (payments), `audit_entries` (audit).

**Events emitted** (all via `RealtimeService`, after commit): `lot:bid`, `lot:extended`, `lot:outbid` (to the previous leader), `wallet:updated`, `lot:closed`, `lot:opened`, `lot:cancelled`. Lot creation emits nothing (the showcase polls).

**Tests (`auctions/__tests__`)**

| Spec | Tests | Covers |
|---|---|---|
| `bidding.spec.ts` | 24 | F06 acceptance scenario, decision order, balance, idempotency, events, audit, permissions |
| `bidding-time.spec.ts` | 6 | Extension window, cap, trimming, refused bids |
| `bidding-concurrency.spec.ts` | 4 | Simultaneous bids, balance across lots, no deadlock, wallet invariants |
| `lots-create.spec.ts` | 17 | Validation, immutability of the copy, BR-LOT-10, permissions |
| `lots-cancel.spec.ts` | 13 | Ownership, with bids, ended, idempotent cancel, cancel vs first bid |
| `lots-showcase.spec.ts` | 15 | Areas, orders, counts, filters, pagination |
| `lots-seller-panel.spec.ts` | 8 | Seller panel, results, total received |
| `settlement.spec.ts` | 12 | Settlement atomicity, idempotency, concurrency, downtime catch-up, events |
| `settlement-ticker.spec.ts` | 4 | Automatic close/open with nobody connected, boot catch-up |
| `settlement-receipts.spec.ts` | 10 | Receipt privacy and content, my-bids tabs |

Support kits: `bidding.test-kit.ts`, `lots-support.ts`, `settlement-support.ts`.

**Owner folder:** `apps/api/src/domains/auctions`.

## realtime

**Responsibility:** Socket.IO gateway (signed-in users only) and the `RealtimeService` facade other domains use to emit. Infrastructure, not business logic. Details: [realtime.md](realtime.md).

**Public services**

| Service | Signature |
|---|---|
| `RealtimeService` | `emitToLot(lotId, event, payload)`; `emitToUser(userId, event, payload)`; `server?: Server` (attached by the gateway on init; without it every emit is a no-op) |
| `LotsGateway` | `afterInit(server)` installs the auth middleware; handlers for `lot:join` and `lot:leave` |

**Routes (socket):** namespace `/`, path `/socket.io`. Client events `lot:join {lotId}`, `lot:leave {lotId}`.

**Tables:** none (rooms are in memory).

**Events:** `lot:snapshot`, `lot:bid`, `lot:extended`, `lot:opened`, `lot:closed`, `lot:cancelled`, `wallet:updated`, `lot:outbid`, and the `error` event carrying an `ApiError`.

**Tests:** `realtime/__tests__/realtime.spec.ts` (19: handshake, rooms, isolation, reconnection, helpers).

**Owner folder:** `apps/api/src/domains/realtime`.

## testing

**Responsibility:** `/api/test/*` helpers for automated tests (BR-QA-06/07/08). Every route answers 404 unless `TEST_MODE=1`. Exposes no provider to the rest of the app. See [ADR-012](adr/ADR-012-test-endpoints-test-mode.md).

**Public services (`TestingService`)**

| Method | Behavior |
|---|---|
| `reset(): Promise<void>` | `TRUNCATE ... RESTART IDENTITY CASCADE` over every `public` table except `_prisma*`, resets the clock, sets the catalog mode to `normal`, `ensureBaseData()`, then `seedScenario()` (the demo scenario, see the Seed section). |
| `setClock({ reset?, now?, advanceMs? }): { serverNow }` | Applied in that order: reset, then `now`, then `advanceMs`. |
| `runCloser(): Promise<{ closed: number }>` | Calls `SettlementService.closeDueLots()` (resolved lazily through `ModuleRef`) and returns how many lots it closed. |

**Routes:** `POST /test/reset` (204), `POST /test/clock` (200), `POST /test/run-closer` (200), and `POST /test/catalog` from the catalog domain. All outside TEST_MODE: 404 (and exempt from Turnstile only inside TEST_MODE).

**Tables:** none (truncates all).

**Tests:** `testing/__tests__/testing.spec.ts` (7).

**Owner folder:** `apps/api/src/domains/testing`.

## Seed (`src/seed`)

`seedScenario(prisma, clock): Promise<SeedResult>` builds the demo and test scenario. It writes straight through Prisma and `AuditService.append` (no HTTP), replaying every lot's story in time order exactly as the bidding and settlement engines do (same wallet movements, same HMAC chain), **in one transaction**, so audit chains, `chainHead`, `bidCount`, receipts and wallets are consistent and `INTACT`. All times are relative to `clock.now()`.

| Content | Detail |
|---|---|
| Users (password `Demo@12345`, constant `SEED_PASSWORD`) | `auctioneer@demo.test` (Vintage Gallery), `bidder1@demo.test` (Marina Costa), `bidder2@demo.test` (Rafael Lima); each bidder ends with R$ 20,000.00 total (`SEED_BIDDER_BALANCE_CENTS`) |
| Lots (18, real Scryfall cards from `cards.json`) | 13 live (one with 8 bids ending in about 3 h, one with 4 bids ending in about 20 min, eleven without bids), 2 scheduled (in 1 h and in 1 day), 1 ended and sold with a receipt (three anti-sniping extensions), 1 ended without bids, 1 cancelled |
| Idempotence | when the demo auctioneer already exists nothing is written and the existing ids are returned (`skipped: true`) |

Entry points: `npm run db:seed -w @leiloes/api` (`run.ts`: Prisma + real clock, prints credentials, receipt code and lot ids), `POST /api/test/reset` (after the truncate), and `SEED_ON_BOOT=1` (in `main.ts`: seeds once on an empty database, never aborts boot on failure). Because the chain is signed with `AUDIT_SECRET`, a database seeded with one secret and served with another reports every seeded lot as `TAMPERED`. Test: `seed/__tests__/seed.spec.ts`.
