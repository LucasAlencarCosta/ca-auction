# ADR-006: Socket.IO for signed-in users, polling for visitors

- Status: Accepted
- Date: 2026-10-22

## Context

Bidders need near-instant updates (new bid, extension, outbid, balance) with a target of 2 seconds or less (BR-PERF-03). Visitors only read and may be numerous; their load must never delay or break bids, closing or settlement (BR-PERF-01/02/05). The room must survive reconnections with the state resynchronized (UC21). Authentication and the anti-bot pass must also apply to the realtime channel (BR-SEC-05).

## Decision

- **Signed-in users** connect with **Socket.IO** (`/socket.io`, same origin so cookies travel). The handshake middleware requires the `session` cookie and, when Turnstile is enforced, a valid `ts_pass`; refusal is a `connect_error` carrying an `ApiError`.
- Rooms: `lot:{id}` (public lot events, joined with `lot:join`, answered by a full `lot:snapshot`) and `user:{id}` (private `wallet:updated`, `lot:outbid`, joined automatically).
- **Visitors never open a socket**; they poll `GET /api/lots/:id` every 5 s (`VISITOR_POLL_MS`), and every client polls the showcase every 10 s (`SHOWCASE_POLL_MS`).
- The server keeps no per-client state besides rooms; reconnect = reconnect + re-emit `lot:join` + fresh snapshot. Events carry `bid.seq` and `serverNow`; clients ignore duplicates.
- Events are emitted after commit through `RealtimeService`; failures are logged and never undo a bid.

## Consequences

Positive:

- Visitor traffic is plain, cacheable HTTP reads with no locks and no socket connections: it cannot starve the bid path (and can be served from replicas or separate instances).
- Bidders get push updates within milliseconds; reconnection logic is trivial and robust.
- One authentication story (the same cookies) for HTTP and sockets.

Negative:

- Visitors see changes up to 5 s late (acceptable and specified).
- Sessions and passes are checked only at handshake; a long-lived socket outlives a logout or an expired pass until it reconnects.
- With several API instances the in-memory rooms need the Redis adapter and sticky sessions ([architecture.md](../architecture.md#9-scaling-notes)).
- Two update mechanisms to maintain (push and poll), both returning the same `LotRoom` shape to limit duplication.

## Alternatives considered

- **Polling for everyone:** simple, but too slow and too heavy for competitive bidding.
- **WebSockets for everyone, including visitors:** visitor connection count would scale with audience and compete for server resources; contradicts BR-PERF-03.
- **Server-Sent Events:** one-way and simple, but bidders also need acknowledgements/room joins and Socket.IO gives rooms, reconnection and fallback transports out of the box.
- **PostgreSQL `LISTEN/NOTIFY` fan-out:** useful later to feed multiple instances, not needed for a single instance.
