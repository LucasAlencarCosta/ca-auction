# ADR-003: Per-lot HMAC hash chain for the audit

- Status: Accepted
- Date: 2026-10-22

## Context

Anyone must be able to inspect a lot's bid history and see whether it was tampered with, **including edits made directly in the database** (BR-AUD-01..05), with the exact point where trust breaks (`firstBrokenSeq`). Removing the **last** bids must also be detected, which a plain hash chain cannot do alone. The history includes extensions and cancellation/closing (BR-AUD-07). It must not depend on the external API (BR-AUD-08), must not leak identities (BR-PRIV-01), and is verified on every access, never stored (BR-AUD-02).

## Decision

- Each lot has a chain in `audit_entries`: `hash = HMAC-SHA256(AUDIT_SECRET, canonicalJson({ lotId, seq, type, payload, prevHash, createdAt }))`, first `prevHash = "GENESIS"`. Canonical JSON (sorted keys, no whitespace) removes dependence on `jsonb` ordering.
- The key is an environment secret **outside the database**, so a database-only attacker cannot recompute hashes (a plain SHA-256 chain could simply be rebuilt).
- Facts chained: `BID`, `EXTENSION`, `CANCELLED`, `CLOSED`, appended **inside the transaction that produced them**, under the lot lock.
- Anchors outside the chain: `lots.chainHead` (every append), `receipts.chainHead` (hash of `CLOSED`, also printed on the public receipt), `lots.bidCount`, and a field-by-field comparison with the `bids` table. These catch tail removal and edits made only in `bids`.
- Verification (`checkChain`, a pure function) runs on each request over a `RepeatableRead` snapshot and returns the first broken `seq`.
- The public view exposes 4-character pseudonyms only.

## Consequences

Positive:

- Detects altered value, author, time; removed middle or last entries; inserted and reordered entries; chains rebuilt with another secret; edits of the anchors ([audit-integrity.md](../audit-integrity.md) has the matrix and SQL recipes).
- Pure, deterministic, heavily unit-tested core; no external dependency.
- Cheap to write (one extra insert per fact).

Negative / limits:

- Whoever has both the secret and database write access can forge a valid chain.
- Consistent truncation of the tail (with every anchor rewritten) is undetectable by itself; external anchoring (publishing heads, signed proofs) would close it.
- The chain does not cross-check non-bid columns (`lots.finalCents`, wallet ledger).
- Verification cost is linear in the lot's entries, paid on every public read.

## Alternatives considered

- **Plain SHA-256 chain (no secret):** an attacker with DB access recomputes the whole chain. Rejected.
- **Database triggers / append-only table / revoking `UPDATE`:** prevents some edits but not a superuser, and the requirement is to **detect** tampering, including direct edits. Could complement the chain.
- **Merkle tree per lot:** better for proofs of inclusion, unnecessary here because lots have few entries and the page lists them all.
- **Digital signatures (asymmetric keys):** allow third-party verification without the secret, but need key management and the audit page already verifies server-side; a reasonable future step together with external anchoring.
- **External timestamping or a blockchain:** strongest, but out of scope and adds a third-party dependency (BR-AUD-08).
