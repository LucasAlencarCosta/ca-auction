# ADR-002: PostgreSQL row locks serialize bids

- Status: Accepted
- Date: 2026-10-22

## Context

Simultaneous bids must be processed one at a time in arrival order, and the loser must be re-evaluated against the new current bid (BR-BID-08). A bid is only valid if the whole amount fits the bidder's available balance, and balances must never go negative even with simultaneous bids on different lots (BR-WALLET-05/06). Accepting a bid touches the lot (current bid, leader, end time), the bidder's wallet, the previous leader's wallet, the bid list and the audit chain, all of which must commit together or not at all. Cancel vs first bid (BR-LOT-11) and close vs late bid have the same shape.

## Decision

Use **pessimistic row locks inside one interactive transaction**:

1. `SELECT id FROM lots WHERE id = $1 FOR UPDATE` first (per-lot serialization point).
2. Then the wallets involved, `ORDER BY "userId" ... FOR UPDATE`, always in **ascending `userId`**.
3. Re-read the lot **under the lock**, decide (BR-BID-07 order), write bid, lot, ledger and audit entry, commit.
4. Emit realtime events only after the commit.

The same lot-first protocol is used by cancel and by settlement. Defense in depth: `UNIQUE (lotId, seq)` on bids and audit entries, the idempotency unique indexes, and a `CHECK` constraint on wallets (`totalCents >= 0`, `committedCents >= 0`, `committedCents <= totalCents`).

## Consequences

Positive:

- Correctness is easy to reason about: the order of lock acquisition **is** the order of arrival; the second bidder naturally sees the first bid.
- Works with any number of API instances (the database is the authority); no distributed lock needed.
- No retry loops; no lost updates; a consistent snapshot for the audit append (sequence numbers cannot race).
- Deadlock freedom follows from a global lock order (lot, then wallets by id); verified by a crossed-bids concurrency test.

Negative:

- Bids on the **same** lot are serialized; the throughput of one very hot lot is bounded by the transaction latency (acceptable: tens of statements, milliseconds).
- Transactions hold a pooled connection while locked; the pool must be sized for bursts (timeouts are 20 s).
- Contention shows up as waiting, not errors, so slow transactions must be avoided inside the lock (the Turnstile call is deliberately outside).

## Alternatives considered

- **Optimistic concurrency** (version column, retry on conflict): under a hot lot most attempts conflict and retry; users would see spurious failures and ordering would be less predictable.
- **`SERIALIZABLE` isolation:** correct but needs retry logic for serialization failures, and the abort rate on a hot lot is high.
- **In-process queue or mutex per lot:** correct only for a single instance, loses the guarantee when scaled, and is lost on crash.
- **Redis distributed lock:** adds infrastructure and a second source of truth; the database lock already covers the data being protected.
- **Event sourcing / single writer per lot:** elegant but a much larger change than the problem needs.
