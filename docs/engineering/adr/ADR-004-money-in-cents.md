# ADR-004: Money as integer cents

- Status: Accepted
- Date: 2026-10-22

## Context

Amounts (bids, balances, deposits, increments, receipts) must be exact: balances can never drift, comparisons like "bid >= current + increment" must be exact, and the audit hash must be reproducible. The currency is BRL with two decimal places (BR-WALLET-02). The API is consumed by a bilingual UI that formats values per locale.

## Decision

- Every monetary value is an **integer number of cents** in the API, shared types, database (`INTEGER` columns named `*Cents`), events and audit payloads.
- Conversion happens only at the edges: `parseMoneyToCents` (accepts `1.234,56`, `1234,56`, `1234.56`; rejects more than two decimals) and `formatMoney`/`Intl` for display, both in `packages/shared`.
- Validation: shared zod schemas require positive integers; bids are additionally limited to `2^31 - 1` cents (database `INTEGER`); deposits to `RULES.MAX_DEPOSIT_CENTS` (R$ 1,000,000.00).
- The wallet `CHECK` constraint guards the invariants in the database.

## Consequences

Positive:

- No floating point rounding anywhere; sums and comparisons are exact; hashes are stable.
- Same representation in JSON, SQL and TypeScript; trivial to test.

Negative:

- A 32-bit `INTEGER` caps a balance at about R$ 21.4 million; a very large total or many deposits could overflow and surface as a database error (a 500). The per-deposit cap makes this unlikely in practice; moving to `BIGINT` is a migration away if needed.
- Developers must remember the unit (`Cents` suffix everywhere is the mitigation). Multi-currency is out of scope; adding it needs a currency column.

## Alternatives considered

- **`DECIMAL`/`NUMERIC` in SQL and decimal strings in JSON:** exact, but more conversion code and string handling in every layer.
- **JavaScript floats:** rejected (rounding errors).
- **`BIGINT` cents:** avoids the overflow limit but requires bigint handling in JSON/JS; not needed at this scale.
