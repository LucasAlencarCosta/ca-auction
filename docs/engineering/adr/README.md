# Architecture Decision Records

One short record per decision that shaped the system: context, decision, consequences, alternatives. Status values: *Accepted* (in force), *Superseded by ADR-xxx*. To add one, copy the structure of an existing record, take the next number, and add it to the table.

| ADR | Title | Status |
|---|---|---|
| [ADR-001](ADR-001-modular-monolith-by-domain.md) | Modular monolith organized by domain | Accepted |
| [ADR-002](ADR-002-postgres-row-locks-for-bids.md) | PostgreSQL row locks serialize bids | Accepted |
| [ADR-003](ADR-003-hmac-hash-chain.md) | Per-lot HMAC hash chain for the audit | Accepted |
| [ADR-004](ADR-004-money-in-cents.md) | Money as integer cents | Accepted |
| [ADR-005](ADR-005-server-clock.md) | Server clock and `ClockService` | Accepted |
| [ADR-006](ADR-006-socketio-signed-in-polling-visitors.md) | Socket.IO for signed-in users, polling for visitors | Accepted |
| [ADR-007](ADR-007-turnstile-write-token-read-pass.md) | Turnstile: write token and read pass | Accepted |
| [ADR-008](ADR-008-prisma.md) | Prisma as data layer, raw SQL where it matters | Accepted |
| [ADR-009](ADR-009-swc-jest.md) | Jest with SWC and template databases | Accepted |
| [ADR-010](ADR-010-partial-unique-index-active-lot.md) | Partial unique index: one active lot per item | Accepted |
| [ADR-011](ADR-011-english-code-and-i18n.md) | English code and API, bilingual UI via i18n | Accepted |
| [ADR-012](ADR-012-test-endpoints-test-mode.md) | Test endpoints guarded by `TEST_MODE` | Accepted |
