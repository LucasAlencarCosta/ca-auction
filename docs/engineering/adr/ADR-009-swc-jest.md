# ADR-009: Jest with SWC and template databases

- Status: Accepted
- Date: 2026-10-22

## Context

BR-QA-03 requires back-end unit tests in Jest with SWC (`@swc/jest`). The suite is mostly integration-style (real PostgreSQL, locks, concurrency, sockets) because the interesting behavior lives in transactions. It must stay fast enough to run constantly, and suites must not interfere with each other.

## Decision

- **Jest 29 + `@swc/jest`** as the transformer (Rust compiler, no type-check): target `es2022`, `legacyDecorator` and `decoratorMetadata` enabled (required by Nest dependency injection), `keepClassNames`, CommonJS output. `moduleNameMapper` resolves `@leiloes/shared` to its TypeScript source so no build step is required. Types are checked separately by `npm run typecheck -w @leiloes/api`.
- **Real PostgreSQL, no database mocks.** `npm run db:template -w @leiloes/api` builds `leiloes_template` once (`prisma migrate deploy`); each suite calls `createTestApp()`, which creates `leiloes_t_<random>` with `CREATE DATABASE ... TEMPLATE leiloes_template`, boots the full `AppModule`, and drops the database in `close()`.
- `test/env.ts` (jest `setupFiles`) sets safe defaults: `TURNSTILE_ENFORCE=0`, `TEST_MODE=1`, `SETTLEMENT_TICKER=0`; configuration is read on demand (`cfg()`), so specs can override per suite.
- Time is frozen with `jest.spyOn(clock, 'now')`; Cloudflare is replaced with a fake `fetch`; the external catalog is stubbed per spec; sockets use a real server on port 0 with `socket.io-client`.

## Consequences

Positive:

- Fast startup and re-runs (SWC), real isolation per suite, parallel workers (`maxWorkers: 4`) with no shared state; production constraints (partial unique index, `CHECK`) are present in every test database.
- Concurrency and lock behavior are tested against the real engine, which is where the risk is.

Negative:

- SWC does not type-check, so type errors surface only through `npm run typecheck -w @leiloes/api`.
- The template database must be rebuilt after every migration, and nobody may be connected to it while it is copied.
- Requires a local PostgreSQL server (role `lucascosta` by default; override with `TEST_DB_ADMIN_URL`).
- `legacyDecorator` + metadata is SWC-specific configuration that must stay aligned with `tsconfig` (`experimentalDecorators`, `emitDecoratorMetadata`).

## Alternatives considered

- **ts-jest:** type-checks but is much slower with this many suites.
- **Vitest for the API:** fast, but BR-QA-03 specifies Jest + SWC, and Nest decorators/metadata are better trodden under Jest.
- **SQLite or pg-mem:** lacks `FOR UPDATE`, partial indexes and the exact PostgreSQL semantics under test.
- **One shared test database with truncation:** serializes suites and leaks state; per-suite databases are cheap with templates.
