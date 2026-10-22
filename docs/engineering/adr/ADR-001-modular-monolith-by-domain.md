# ADR-001: Modular monolith organized by domain

- Status: Accepted
- Date: 2026-10-22

## Context

The product has distinct areas (accounts and RBAC, wallet, external catalog, auctions, audit, bot protection, realtime) with different change rates and different non-functional demands (the bid path must be strongly consistent; the public audit and receipt reads must not compete with it, BR-PERF-05/06). The team works in parallel (several agents/people on different areas at once), and the project must be deliverable and reviewable as one repository with a single `npm run` experience. The requirements also ask that the architecture treats isolation "from the start" (BR-PERF-06).

## Decision

Build **one NestJS application** (one process, one PostgreSQL database) organized as **bounded contexts**:

- Each domain lives in `apps/api/src/domains/<domain>` with the same layers (`domain/`, `application/`, `infrastructure/`, `presentation/`, `__tests__/`) and one Nest module as its public surface. The web mirrors the same domain folders.
- A domain **owns its tables**. Others reach it only through an exported application service (for example `PaymentsService.commit`), never through its repositories.
- `auctions` is the only orchestrator; dependencies flow down the table in `CLAUDE.md` section 1.
- Cross-domain side effects for the UI are events through `RealtimeService`, emitted after commit.
- Contracts (DTOs, zod schemas, routes, events, error codes, business constants) are in `packages/shared`, consumed by API, web and E2E.

## Consequences

Positive:

- Simple deployment and local development; transactions can span domains where the business needs atomicity (bid = lot + wallet + audit in one transaction), which would be hard across services.
- Boundaries are explicit and enforced by convention and module imports, so extraction is possible later ([architecture.md](../architecture.md#8-extraction-path-to-separate-services)).
- Parallel work with low merge conflict: each owner touches its own folder.

Negative:

- Boundaries are conventions, not network walls. A few deviations exist (cycles at table level between realtime/audit and auctions via the read model; `catalog` reading `lots` for the "in auction" badge; see deviations D1, D2).
- One process: a CPU-heavy or crashing component affects everything; scaling is by cloning the whole app (fine at this scale; see scaling notes).
- The shared kernel (`PrismaService`, `ClockService`) is a coupling point by design.

## Alternatives considered

- **Microservices from day one:** distributed transactions for bid + wallet + audit, deployment and observability overhead, and no benefit at this size. Rejected.
- **Layered by technical type** (`controllers/`, `services/`, `repositories/`): easy to start, but ownership and extraction are blurred and domain rules scatter. Rejected.
- **Single module, no boundaries:** fastest initially, but the audit and payments rules need to be reviewable in isolation. Rejected.
