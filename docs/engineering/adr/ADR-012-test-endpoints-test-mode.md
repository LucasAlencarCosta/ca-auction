# ADR-012: Test endpoints guarded by `TEST_MODE`

- Status: Accepted
- Date: 2026-10-22

## Context

E2E tests must run against the real application (web, API, database) while controlling only two things: the clock (BR-QA-06) and the external catalog (BR-QA-07). They also need a known starting state (BR-QA-08) and a way to run closing on demand. Production behavior must not change, and these capabilities must not exist in production.

## Decision

- A dedicated `testing` domain exposes `POST /api/test/reset` (truncate all tables, reset clock and catalog mode, re-create roles/permissions, seed the base scenario), `POST /api/test/clock` (`now`, `advanceMs`, `reset`), `POST /api/test/run-closer`. The catalog domain exposes `POST /api/test/catalog` (`normal | down | rate_limited | no_image | no_title`, plus `missingIds`).
- Access control is a feature flag evaluated **on every request**: `TestModeGuard` throws 404 unless `TEST_MODE=1`; `CatalogService.setMode`/`ScryfallClient.setMode` are no-ops outside test mode. The routes are exempt from Turnstile only while `TEST_MODE=1`.
- The clock offset lives in `ClockService`; production code paths are identical in both modes (they always call `clock.now()`).
- History tampering is **not** an endpoint: tests tamper by direct SQL (BR-QA-10), exactly as an attacker would.
- The E2E harness serializes tests that change global state (clock, catalog mode) with a cross-process gate; Jest sets `TEST_MODE=1` by default through `test/env.ts`.

## Consequences

Positive:

- Real stack in E2E with deterministic time and a deterministic catalog; no test-only code branches in business logic.
- The surface disappears (404) when the flag is off; one switch to audit.

Negative:

- If `TEST_MODE=1` leaks into a production environment, anyone can wipe the database and move the clock. Nothing but configuration discipline prevents it today (a startup refusal when `NODE_ENV=production` and `TEST_MODE=1` would be a cheap hardening).
- The clock is process-global, so test mode is single-instance only and E2E tests using it must be exclusive.
- The reset endpoint truncates every table; E2E refuses to drop any database other than `leiloes_e2e`, but the endpoint itself trusts the flag.
- `run-closer` and `reset` look up domain services lazily through `ModuleRef` and dynamic imports so the testing domain never creates a hard dependency; a wrong module path therefore fails silently (answers `closed: 0`) instead of at compile time. This happened once and was fixed; the response-shape test alone does not catch it, so a test that actually closes a due lot through the endpoint is worth adding.

## Alternatives considered

- **Separate test build or a mock server:** diverges from production code; E2E would not test the real thing.
- **Mocking time in the browser only:** the server decides validity, so server time must move.
- **Dedicated admin API with authentication:** more machinery for something that must not exist in production at all.
- **Waiting real time in E2E:** minutes per test and flaky.
