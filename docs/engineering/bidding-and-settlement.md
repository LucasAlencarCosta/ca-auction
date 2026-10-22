# Bidding and settlement

Rules: BR-BID-01..11, BR-TIME-01..05, BR-WALLET-03..06, BR-SETTLE-01..07, BR-LOT-07/11, BR-AUD-04/07. Code: `apps/api/src/domains/auctions/application/{bidding,settlement,lots}`. Pure rules: `application/bidding/bid-rules.ts` and `packages/shared/src/rules.ts`.

## 1. Lot states are derived from the clock

A lot has no `state` column. `lotState(lot, now)` (shared) computes it:

| Condition (checked in this order) | State |
|---|---|
| `cancelledAt` set | `CANCELLED` |
| `closedAt` set | `ENDED` |
| `now < startsAt` | `SCHEDULED` |
| `now < endsAt` | `LIVE` |
| otherwise | `ENDED` |

`startsAt` is inclusive, `endsAt` (the **current** end) is **exclusive**: at exactly `endsAt` the lot is already `ENDED` and a bid is refused with `BID_LOT_ENDED` (BR-BID-01). Opening and "ending" therefore need no job; the ticker only performs the side effects (settlement, `lot:opened`). A lot that passed its end but is not yet settled already reads as `ENDED` and appears in "history".

## 2. Decision order for a bid

`POST /api/lots/:id/bids` -> `BiddingService.placeBid(userId, lotId, amountCents, idempotencyKey?)`. The **first failing check wins** (BR-BID-07); a refusal writes nothing and moves no money (BR-BID-06).

| # | Check | Where | Refusal (HTTP) |
|---|---|---|---|
| 0 | Fresh Turnstile token | `TurnstileGuard` | `TURNSTILE_FAILED` (403) |
| 1 | Signed in | `AuthGuard` (`@RequireLogin`) | `AUTH_REQUIRED` (401) |
| 2 | Body shape: `amountCents` is a number, `idempotencyKey` 8..80 chars if present | `ZodPipe(bidBodySchema)` | `VALIDATION_FAILED` (400) |
| 3 | Amount is a positive safe integer <= 2,147,483,647 | `assertValidAmount` | `BID_INVALID_AMOUNT` (400) |
| 4 | Holds `bid.place` | `assertMayBid` | `BID_AUCTIONEER_NOT_ALLOWED` (403) for the auctioneer role, otherwise `FORBIDDEN` (403) `{permission}` |
| 5 | Lot exists (row locked `FOR UPDATE`) | transaction | `LOT_NOT_FOUND` (404) |
| 6 | Idempotent replay of `(bidder, lot, key)`? | transaction | none: returns the original bid, **no side effects** |
| 7a | Lot cancelled | `assertBidAcceptable` | `BID_LOT_CANCELLED` (409) |
| 7b | Lot not started | | `BID_LOT_NOT_STARTED` (409) `{startsAt}` |
| 7c | Lot ended (end exclusive, server clock) | | `BID_LOT_ENDED` (409) |
| 8 | Bidder already leads | | `BID_ALREADY_LEADING` (409) `{currentBidCents}` |
| 9 | Amount below the minimum (starting bid for the first, `current + increment` afterwards) | | `BID_BELOW_MINIMUM` (409) `{minNextBidCents, currentBidCents}` |
| 10 | Whole amount fits the available balance | `PaymentsService.commit` | `BID_INSUFFICIENT_BALANCE` (409) `{availableCents, missingCents}` |

Notes:

- Steps 3 and 4 run **before** the transaction (no lock held for obviously invalid requests).
- Step 6 comes before the state checks, so retrying an accepted bid after the lot ended returns the original success rather than `BID_LOT_ENDED`. Reusing a key with a **different amount** returns the original bid (the key identifies the request, not the amount).
- Step 10 counts the amount already released: the previous leader is released in the same transaction before/after the bidder's commit, in an order that respects wallet lock order (section 3).

## 3. Locking

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant S as BiddingService
  participant DB as PostgreSQL (one transaction)
  participant P as PaymentsService
  participant AU as AuditService
  participant RT as RealtimeService

  C->>S: placeBid(userId, lotId, amount, key?)
  S->>S: assertValidAmount, assertMayBid
  S->>DB: BEGIN
  S->>DB: SELECT id FROM lots WHERE id = lotId FOR UPDATE
  Note over DB: bids on this lot now queue here, one at a time, in arrival order
  S->>DB: idempotency lookup (bidder, lot, key)
  S->>S: now = clock.now(), assertBidAcceptable(lot, ...)
  alt previous leader id < bidder id
    S->>P: release(previous leader) then commit(bidder)
  else
    S->>P: commit(bidder) then release(previous leader)
  end
  P->>DB: SELECT ... FROM wallets FOR UPDATE (ascending userId), UPDATE, ledger rows
  S->>DB: INSERT bid (seq = bidCount + 1), UPDATE lot (current bid, leader, bidCount, endsAt?)
  S->>AU: append BID (and EXTENSION)
  AU->>DB: INSERT audit_entries, UPDATE lots.chainHead
  S->>DB: COMMIT
  S->>RT: lot:bid, lot:extended?, lot:outbid, wallet:updated (x2)
  S-->>C: 201 PlaceBidResult
```

Rules of the road (every state-changing path follows them):

1. **Lot row first** (`SELECT ... FOR UPDATE`), **then wallets in ascending `userId`**. Two transactions can never wait on each other in a cycle. Bid, cancel and close all take the lot lock first; cancel and close touch no wallet or only the winner's and seller's (ascending).
2. A bid touches two wallets at most (bidder, previous leader). The code orders `release`/`commit` so the lower `userId` is locked first. A test cross-bids on two lots in opposite directions and asserts no deadlock.
3. The transaction has `maxWait` and `timeout` of 20 s (generous on purpose; the common case is milliseconds).
4. Realtime goes **after** the commit. An emit failure is logged (`post-commit emit failed`) and never undoes the accepted bid.
5. Defense in depth: `UNIQUE (lotId, seq)` on `bids`, the idempotency unique indexes, and the `wallet_non_negative` CHECK. If the CHECK ever fires inside `commit`, it is mapped to `BID_INSUFFICIENT_BALANCE`.

### Simultaneous bids (BR-BID-08)

Two bidders submit 120 at once on a lot at 110 (increment 10). Both pass the guards; the first to take the lot lock is accepted (current becomes 120); the second wakes up, **re-reads the lot under the lock**, and is refused with `BID_BELOW_MINIMUM { minNextBidCents: 130, currentBidCents: 120 }`. Order of arrival = order of lock acquisition. Verified by `bidding-concurrency.spec.ts`.

### Cancel versus first bid (BR-LOT-11)

`LotsService.cancel` takes the same lot lock and re-reads `bidCount`: if the bid committed first, cancel is refused with `LOT_CANCEL_HAS_BIDS`; if cancel committed first, the bid sees `cancelledAt` and gets `BID_LOT_CANCELLED`. Cancelling is idempotent for the same owner (an already cancelled lot is returned unchanged, no second audit entry).

### Wallet movements per bid

| Event | Wallet effect | Ledger |
|---|---|---|
| Bidder accepted (new leader) | `committed += amount` for the bidder | `COMMIT` |
| Previous leader outbid | `committed -= previousAmount` for the old leader | `RELEASE` |
| Lot closes SOLD | winner: `committed -= final`, `total -= final`; seller: `total += final` | `SETTLEMENT_DEBIT`, `SETTLEMENT_CREDIT` |

Available = `total - committed` is never stored. A bidder who bids on two lots cannot over-commit: the second `commit` sees the first one's committed amount under the wallet lock.

## 4. Idempotency

| Operation | Key | Constraint | Behavior on repeat |
|---|---|---|---|
| Place bid | optional `idempotencyKey` (8..80 chars) | `UNIQUE (bidderId, lotId, idempotencyKey)` | returns the original bid with the **current** room and wallet; no events, no ledger rows, no audit entries (BR-BID-09) |
| Deposit | optional `idempotencyKey` | `UNIQUE (userId, idempotencyKey)` on `wallet_entries` | returns the current wallet, no second credit, no event |
| Close lot | the lot itself | lot lock + `closedAt` re-check | second call returns `false`, nothing happens (BR-SETTLE-03) |
| Cancel lot | the lot itself | lot lock + `cancelledAt` check | returns the room unchanged |

Without a key, a double click produces two bids only if the second is still valid: the same bidder who now leads is refused with `BID_ALREADY_LEADING`, which is why the web should still send a key. Null keys do not collide (`NULL`s are distinct in PostgreSQL unique indexes).

## 5. Extension algorithm (anti-sniping, BR-TIME-01..03)

`computeExtension(endsAt, now, extendedMs)` (shared) is called with the lot's **current** end after the bid is accepted, using the same `now` as the acceptance:

```text
remaining = endsAt - now
if remaining > EXTENSION_WINDOW_MS (2 min)  or  extendedMs >= MAX_TOTAL_EXTENSION_MS (10 min):
    no change (addedMs = 0)
else:
    addedMs   = min(EXTENSION_STEP_MS (2 min), MAX_TOTAL_EXTENSION_MS - extendedMs)
    endsAt'   = endsAt + addedMs          // option B: from the current end, not from now
    extendedMs' = extendedMs + addedMs
```

| Situation | Outcome |
|---|---|
| Bid with 5:00 left | end unchanged, no event, no audit entry |
| Bid with 1:30 left | `endsAt += 2:00`, so 3:30 remain; `lot:extended` + audit `EXTENSION` |
| Exactly 2:00 left | inside the window (inclusive); 2:00.001 left is outside (tested) |
| Fifth extension | `extendedMs` reaches 10:00 (cap) |
| Bid inside the window after the cap | bid **accepted**, end **unchanged**, no extension event/entry (BR-TIME-02) |
| Refused bids | never extend (the extension is computed only after acceptance, in the same transaction) |

The maximum total life of a lot is `originalEndsAt + 10 min`. The step is trimmed to the remaining budget (`min(...)`) so the cap holds even if the constants change. The audit chain records an `EXTENSION` entry right after the `BID` entry (same `at`), and `lots.endsAt` / `lots.extendedMs` are updated in the same statement as the bid (`originalEndsAt` is kept for display).

## 6. Closing and settlement

### Triggers

| Trigger | Where |
|---|---|
| Every second | `SettlementTicker.tick()` (`setInterval` 1000 ms, `unref`'d) |
| At boot, before serving | `onApplicationBootstrap` runs one `tick()` first, so lots that ended while the server was down are closed (BR-TIME-05) |
| On demand in tests | `POST /api/test/run-closer` (answers `{ closed }`), or calling the service directly |

`SETTLEMENT_TICKER=0` disables the timer (Jest drives the service by hand). Overlapping passes are skipped (`running` flag). A pass does: `announceOpened(since, now)` (emit `lot:opened` for lots whose `startsAt` is in `(since, now]` and not yet ended), then `closeDueLots()`.

### `closeDueLots` and `closeLot`

`closeDueLots()` selects lots with `endsAt <= now AND closedAt IS NULL AND cancelledAt IS NULL`, oldest end first, and calls `closeLot(id)` for each in its own transaction. A failure on one lot is logged and does not block the others; it is retried on the next tick because its transaction rolled back. It returns how many lots **this call** closed.

```mermaid
sequenceDiagram
  autonumber
  participant T as Ticker or caller
  participant S as SettlementService.closeLot
  participant DB as PostgreSQL (one transaction)
  participant P as PaymentsService
  participant AU as AuditService
  participant RT as RealtimeService

  T->>S: closeLot(lotId)
  S->>DB: BEGIN, SELECT ... FROM lots WHERE id FOR UPDATE
  S->>DB: read lot, skip if closed or cancelled or endsAt > now (an extension may have moved it)
  alt no bids (UNSOLD)
    S->>AU: append CLOSED {outcome UNSOLD, winnerId null, finalCents null}
    S->>DB: UPDATE lot outcome UNSOLD, closedAt
  else leader exists (SOLD)
    S->>P: settle(winner, seller, finalCents)
    P->>DB: lock both wallets (ascending), winner committed and total down, seller total up, two ledger rows
    S->>AU: append CLOSED {outcome SOLD, winnerId, finalCents}
    S->>DB: UPDATE lot outcome SOLD, winnerId, finalCents, closedAt
    S->>DB: INSERT receipt (code, amount, bidCount, chainHead = CLOSED hash)
  end
  S->>DB: COMMIT
  S->>RT: lot:closed to lot:{id}
  S->>RT: wallet:updated to winner and seller (SOLD only)
  S-->>T: true
```

Properties:

- **Atomic (BR-SETTLE-03):** money, audit `CLOSED`, lot result and receipt are written in one transaction; if any step throws, nothing persists and no event is emitted (test: "all-or-nothing... the retry succeeds").
- **Exactly once:** the lot lock plus the `closedAt`/`endsAt` re-check under the lock make concurrent closers (several ticks, several instances, the test endpoint) safe; `UNIQUE (receipts.lotId)` is a backstop. Test: "concurrent closes settle exactly once".
- **Extension-safe (BR-TIME-01):** the due list is computed before locking, but the end is re-read under the lock; a bid that extended the lot in between makes `closeLot` return `false`.
- **Never fails for balance (BR-SETTLE-04):** the amount has been committed since the bid was accepted; settlement only moves it.
- **No commission (BR-SETTLE-05):** the seller receives 100% of `finalCents`.
- **No bids (BR-SETTLE-02):** `UNSOLD`, no money, no receipt, the `CLOSED` entry still extends the audit chain.
- **Downtime (BR-TIME-05):** a lot closed long after its end uses the data it has; `closedAt` is the closing time (clock now), not the scheduled end.

### Receipt (BR-SETTLE-06)

| Field | Source |
|---|---|
| `code` | `generateReceiptCode()`: 12 symbols from a 31-symbol alphabet without ambiguous characters (no `0 O 1 I L`) drawn from a CSPRNG with rejection sampling, about 59 bits; `UNIQUE` in the database |
| `finalCents`, `bidCount`, `issuedAt` | final amount, `lots.bidCount`, closing time |
| `winnerPseudonym` | `pseudonymFor(lotId, winnerId)`; **no** name, e-mail or id |
| `sellerName` | the auctioneer's display name (BR-PRIV-04) |
| `chainHead` | hash of the `CLOSED` audit entry: fingerprint of the whole history, shown on the receipt and used as an audit anchor (see [audit-integrity.md](audit-integrity.md)) |

Public route `GET /api/receipts/:code`; the winner also sees `receiptCode` in the lot room and in "my bids". The receipt only reads local data, so it works with the catalog API down (BR-EXT-02).

## 7. Lot creation notes (BR-LOT-01..04, 10)

`LotsService.create` validates every field and reports all offending fields at once (`VALIDATION_FAILED { fields }`): positive starting bid and increment, valid start (not in the past; `NOW` starts at the server clock), end after start, minimum duration 5 minutes. A fast pre-check returns `LOT_ITEM_ALREADY_AUCTIONED`; the **partial unique index** `lots_one_active_per_item` is the real guarantee (a unique violation `P2002` maps to the same code). `CatalogService.snapshotFor` confirms the item still exists (or uses the cache if the provider fails) and the lot stores a full copy (title, subtitle, image, attributes, source URL), so every later screen works with the external API down. The item is released for a new lot when the lot is cancelled or closed (`cancelledAt`/`closedAt` set); between the end time and the next ticker pass (under a second) an ended-but-unsettled lot still holds the item.

## 8. Tests

| Concern | Spec |
|---|---|
| Acceptance scenario, decision order, balance, idempotency, events | `bidding.spec.ts` (24) |
| Extension window/cap | `bidding-time.spec.ts` (6) |
| Concurrency, deadlocks, wallet invariants | `bidding-concurrency.spec.ts` (4) |
| Settlement, atomicity, idempotency, downtime | `settlement.spec.ts` (12) |
| Ticker | `settlement-ticker.spec.ts` (4) |
| Receipt, privacy, my bids | `settlement-receipts.spec.ts` (10) |
| Cancel vs bid | `lots-cancel.spec.ts` (13) |
