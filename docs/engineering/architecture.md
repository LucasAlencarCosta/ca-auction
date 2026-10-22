# Architecture

See `CLAUDE.md` §1–2 for the domain map and folder layout. This file fixes the **public service interfaces** between domains (implement exactly these signatures).

Modular monolith organized by bounded context. Each domain exposes a Nest module + application services; controllers/gateways are adapters. Extraction path: a domain can become an independent service because (1) it owns its tables, (2) callers depend on a service interface, (3) UI side effects go through events.

## Interfaces
- `PaymentsService` (`domains/payments/application/payments.service.ts`):
  `getWallet(userId, db?) → Wallet`; `commit(tx, userId, cents, lot:{id,title}, ) ` (locks wallet FOR UPDATE; throws `BID_INSUFFICIENT_BALANCE {availableCents, missingCents}`); `release(tx, userId, cents, lot)`; `settle(tx, {winnerId, sellerId, cents, lot})` (winner: committed−=c,total−=c, SETTLEMENT_DEBIT; seller: total+=c, SETTLEMENT_CREDIT; lock both wallets in ascending userId); `deposit(userId, cents, idempotencyKey?) → Wallet`; `entries(userId, page) → Page<WalletEntryView>`; `emitWallet(userId)`.
- `AuditService` (`domains/audit/application/audit.service.ts`): `append(tx, lotId, type, payload, at)` (caller already holds the lot row lock; computes seq/prevHash/hash with HMAC-SHA256 over canonical JSON using `cfg().auditSecret`; updates `lots.chainHead` in the same tx); `verify(lotId)`; `getAuditView(lotId) → AuditView`. Payloads: BID `{bidId,bidderId,amountCents,at}`, EXTENSION `{endsAt,extendedMs,addedMs,at}`, CANCELLED `{at}`, CLOSED `{outcome,winnerId,finalCents,at}`.
- `LotsReadService` (already implemented): `summary(lot)`, `getRoom(lotId, viewerId|null, db?)`.
- `BiddingService.placeBid(userId, lotId, amountCents, idempotencyKey?) → PlaceBidResult`.
- `SettlementService.closeDueLots(): Promise<number>` (idempotent; used by the 1 s job, at boot and by `/test/run-closer`); `closeLot(lotId)`.
- `CatalogService`: `search(q,page)`, `getItem(source,id)`, `recent()`, `snapshotFor(source,id)` (used when creating a lot), `setMode(mode, missingIds?)` (test mode).
- `AuthService.userFromToken(cookie)` (socket handshake), `RbacService.ensureBaseData()`, `SecurityService.verifyPassFromCookieHeader(header)` (socket handshake).
- Test helpers: `apps/api/test/helpers.ts` → `signup(t, 'bidder'|'auctioneer')`, `fund(t, userId, cents)`.

## Locking order (deadlock-free)
Inside one transaction: lot row first (`SELECT … FOR UPDATE`), then wallets by ascending `userId`.
