# ADR-005: Server clock and `ClockService`

- Status: Accepted
- Date: 2026-10-22

## Context

Who wins depends on time: a bid is valid only if received strictly before the current end (BR-BID-01), the anti-sniping window is relative to that end (BR-TIME-01), scheduled lots open and close by themselves (BR-TIME-05), and clients' clocks cannot be trusted (BR-TIME-04). Automated tests must verify time rules (2-minute window, 10-minute cap, exact end instant) without waiting real time (BR-QA-06), and E2E must travel in time against the real stack without changing production behavior.

## Decision

- **All time decisions are made on the server**, with a single injectable `ClockService.now()` (`apps/api/src/shared/clock.service.ts`). Business code never calls `new Date()` or `Date.now()` (a hard rule in `CLAUDE.md`).
- Lot state is **derived** from the clock (`lotState(lot, now)`: no stored state column apart from `cancelledAt`/`closedAt`), with `startsAt` inclusive and the current `endsAt` exclusive. Showcase and my-bids queries take `now` from the service, never from the database.
- Every lot response carries `serverNow`; realtime events carry it too. The web computes an offset and renders countdowns from it.
- `ClockService` holds an `offsetMs`. In production it is always 0. In `TEST_MODE=1` the testing domain exposes `POST /api/test/clock` (`now`, `advanceMs`, `reset`) to move it, and Jest freezes it with `jest.spyOn(clock, 'now')`.
- A 1-second ticker (plus a catch-up at boot) performs side effects of time passing (settlement, `lot:opened`), but correctness of "is this bid in time" never depends on it.

## Consequences

Positive:

- One authority for time; fairness is decidable and testable to the millisecond (window inclusive at 2:00.000, exclusive at 2:00.001).
- Deterministic tests with no sleeps; E2E can jump to the end of a lot.
- Derived state removes a class of "state drifted from time" bugs.

Negative:

- The clock is process-global: E2E tests that touch it must run exclusively (see the gate in [testing.md](../testing.md)), and `TEST_MODE` must never be enabled in production or with several instances.
- A horizontally scaled deployment relies on instances having reasonably synchronized system clocks (NTP) because each instance's `ClockService` uses its own `Date.now()`; ordering of bids is by lock order, not by timestamp, so skew affects only boundary decisions (end of lot).
- Derived "ENDED" precedes the stored `closedAt` by up to one tick; code that needs the settled result must read `outcome`/`closedAt`, not the derived state.

## Alternatives considered

- **Database `now()`:** a single clock for all instances, but harder to control in tests and mixes time sources (the rest of the logic uses application time).
- **Client time or trusting client timestamps:** violates BR-TIME-04.
- **Fake timers only in unit tests:** would not cover E2E time travel through the real server.
- **Stored state machine updated by a job:** introduces windows where the stored state disagrees with the clock, and makes tests slower.
