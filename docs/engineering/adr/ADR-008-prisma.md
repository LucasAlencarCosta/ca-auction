# ADR-008: Prisma as the data layer, raw SQL where it matters

- Status: Accepted
- Date: 2026-10-22

## Context

The API is TypeScript end to end. It needs a typed data layer, reproducible migrations, JSON columns (item attributes, audit payloads), and convenient test databases. It also needs a few things an ORM does not express: `SELECT ... FOR UPDATE`, ordered multi-row locks, a partial unique index, a `CHECK` constraint, `TRUNCATE ... CASCADE`, and `RepeatableRead` snapshots.

## Decision

- Use **Prisma** (`@prisma/client` 5.x) with the schema in `apps/api/prisma/schema.prisma`; one migration (`20261022231826_init`) that also carries the hand-written SQL (partial unique index, wallet `CHECK`). The schema is complete; further changes are **new migrations only** (`prisma migrate dev --create-only`), then `npm run db:template -w @leiloes/api`.
- `PrismaService` extends the client; services accept a `Db = PrismaClient | Tx` so callers compose transactions (`prisma.$transaction(async (tx) => ...)`).
- Use **`$queryRaw` for locks** (`SELECT id FROM lots WHERE id = $1 FOR UPDATE`; wallets `ANY(...) ORDER BY "userId" FOR UPDATE`), and `$executeRawUnsafe` only in the test reset (table names come from `pg_tables`, quoted). Constraint violations are mapped to domain errors (`P2002` -> `LOT_ITEM_ALREADY_AUCTIONED`; the `wallet_non_negative` check -> `BID_INSUFFICIENT_BALANCE`).
- Tables use Prisma defaults for the auth models (`User`, `Role`, ...) and `@@map` snake_case for the rest; ids are client-generated UUID strings; timestamps are `timestamp(3)` in UTC.

## Consequences

Positive:

- Typed queries and results shared with the services; migrations versioned in the repository; fast test setup from a migrated template database.
- Raw SQL is limited to places where its semantics are the point (locks), so reviewers can find them easily.

Negative:

- Two query styles in the codebase; the lock statements bypass the type system (ids and column names are checked only at runtime).
- Raw SQL against Prisma-created tables needs quoted camelCase identifiers (`"lotId"`) and explicit ids (Prisma, not the database, generates UUIDs), which matters to anyone writing SQL by hand (RBAC scripts, tamper recipes).
- Interactive transactions hold a connection; pool size matters under load.

## Alternatives considered

- **TypeORM / MikroORM:** comparable features; Prisma's schema-first migrations and generated types were preferred.
- **Knex / Kysely with hand-written SQL everywhere:** maximal control, more boilerplate for the CRUD-heavy parts.
- **Raw `pg` only:** no types or migrations tooling.
