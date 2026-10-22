# Realtime (Socket.IO)

Rules: BR-PERF-01..06, BR-TIME-03/04, BR-SEC-05, UC21, UC26. Code: `apps/api/src/domains/realtime` (gateway, `RealtimeService`, handshake helpers); event names and payload types in `packages/shared/src/events.ts`.

## 1. Who uses what

| Audience | Mechanism | Cadence | Why |
|---|---|---|---|
| **Signed-in users inside a lot room** | Socket.IO push | immediate (goal <= 2 s, BR-PERF-03) | They bid; they need outbid notices and balance updates. |
| **Visitors** (no session) | Polling `GET /api/lots/:id` | every `RULES.VISITOR_POLL_MS` = **5 s** | Read-only, cannot hold a socket; their load is plain cacheable reads and never competes with bid transactions (BR-PERF-01/02/05). |
| **Everyone, showcase cards** | Polling `GET /api/lots?area=...` | every `RULES.SHOWCASE_POLL_MS` = **10 s** | Cards update by periodic query (BR-PERF-04). |

Sockets are for signed-in users only: the handshake refuses visitors. Decision record: [ADR-006](adr/ADR-006-socketio-signed-in-polling-visitors.md).

## 2. Connection and handshake

- Endpoint: Socket.IO default path `/socket.io`, default namespace `/`, **same origin as the web app** so the browser sends the cookies (in development the Vite dev server proxies `/socket.io` to the API). `@WebSocketGateway()` has no CORS configuration on purpose.
- Authentication runs in a Socket.IO **middleware** (`LotsGateway.afterInit` -> `server.use(...)`), before any connection exists:

```mermaid
flowchart TD
  H["Handshake with Cookie header"] --> S{"valid session cookie?\n(AuthService.userFromToken)"}
  S -- no --> E1["connect_error: AUTH_REQUIRED"]
  S -- yes --> Q{"Turnstile enforced?"}
  Q -- no --> OK
  Q -- yes --> P{"valid ts_pass cookie?\n(SecurityService.verifyPassFromCookieHeader)"}
  P -- no --> E2["connect_error: TURNSTILE_FAILED reason PASS_INVALID"]
  P -- yes --> OK["socket.data.userId = id\njoin room user:{id}\nconnected"]
```

- A refused handshake never becomes a connection. The client gets `connect_error`: `err.message` is the error `code` and `err.data` is the full `ApiError` body (`{ code, message, data? }`). Both failure reasons for the pass collapse into `PASS_INVALID` (missing, expired or forged).
- On success the socket automatically joins **`user:{userId}`** and nothing else.
- The session and the pass are checked **only at handshake time**. A socket stays connected after the pass expires (4 minutes) or after logout; the next (re)connection needs a fresh pass. Clients should therefore renew the pass (`POST /api/turnstile/verify`) before it expires and before reconnecting. By default Socket.IO does not retry on its own after a middleware refusal; the client must renew what failed and call `socket.connect()` again.

## 3. Rooms and isolation

| Room | Name helper | Joined by | Receives |
|---|---|---|---|
| `lot:{lotId}` | `lotRoom(lotId)` | client emits `lot:join {lotId}` | public lot events: `lot:bid`, `lot:extended`, `lot:opened`, `lot:closed`, `lot:cancelled` (pseudonyms only, no personal data) |
| `user:{userId}` | `userRoom(userId)` | automatically at connection | private events: `wallet:updated`, `lot:outbid`. All the user's tabs/sockets share the room. |

Isolation guarantees (all covered by `realtime.spec.ts`):

- Lot events reach only members of that lot's room.
- User events reach only that user's sockets.
- `lot:leave` stops lot events but keeps user events.
- A disconnected socket leaves every room and receives nothing.
- Nothing about one user's wallet or outbid state is sent to a lot room; events contain no names, e-mails or user ids.
- The server keeps **no per-client state** besides Socket.IO rooms (no subscription table, no cursors).

## 4. Client -> server events

| Event | Payload | Server behavior |
|---|---|---|
| `lot:join` | `{ lotId: string }` (non-empty, <= 64 chars) | Joins room `lot:{lotId}` **first** (so no event is missed between reading the snapshot and joining), then replies `lot:snapshot` with `LotRoom` including the `viewer` block for this user. If the lot does not exist the server leaves the room again and emits `error` with `LOT_NOT_FOUND`. |
| `lot:leave` | `{ lotId: string }` | Leaves the room. Malformed payloads are ignored. |

A malformed `lot:join` payload (missing/oversized/not a string) produces `error` with `VALIDATION_FAILED { fields: [{ field: 'lotId', message: 'lotId is required.' }] }`.

## 5. Server -> client events

| Event | Constant | Room | Payload type | Emitted when |
|---|---|---|---|---|
| `lot:snapshot` | `EVT.SNAPSHOT` | the requesting socket only | `LotRoom` (with `viewer`) | answer to `lot:join` |
| `lot:bid` | `EVT.BID` | `lot:{id}` | `LotBidEvent` | a bid is accepted (after commit) |
| `lot:extended` | `EVT.EXTENDED` | `lot:{id}` | `LotExtendedEvent` | the accepted bid moved the end (BR-TIME-03); emitted right after `lot:bid` |
| `lot:opened` | `EVT.OPENED` | `lot:{id}` | `{ lotId, serverNow }` | ticker detects a scheduled lot whose start fell in the last tick window |
| `lot:closed` | `EVT.CLOSED` | `lot:{id}` | `LotClosedEvent` | settlement committed |
| `lot:cancelled` | `EVT.CANCELLED` | `lot:{id}` | `{ lotId, serverNow }` | cancellation committed |
| `wallet:updated` | `EVT.WALLET` | `user:{id}` | `Wallet` | deposit, bid (bidder and previous leader), settlement (winner and seller) |
| `lot:outbid` | `EVT.OUTBID` | `user:{id}` (previous leader) | `OutbidEvent` | someone outbids the user |
| `error` | `SOCKET_ERROR_EVENT` | the requesting socket only | `ApiError` | bad `lot:join` payload, unknown lot, unexpected failure |

All timestamps are ISO-8601 UTC; `serverNow` is the server clock at emission (the web derives its clock offset from it).

### Payload examples

`lot:bid` (`LotBidEvent`):

```json
{
  "lotId": "6f1c2b0e-8a53-4b7e-9d3a-1c4e5f6a7b8c",
  "bid": { "seq": 3, "pseudonym": "7F3A", "amountCents": 12000, "at": "2030-01-01T12:58:30.000Z" },
  "currentBidCents": 12000,
  "minNextBidCents": 12500,
  "bidCount": 3,
  "leaderPseudonym": "7F3A",
  "endsAt": "2030-01-01T13:00:30.000Z",
  "serverNow": "2030-01-01T12:58:30.000Z"
}
```

`lot:extended` (`LotExtendedEvent`; here the cap is not reached, a full +2 min was added):

```json
{
  "lotId": "6f1c2b0e-8a53-4b7e-9d3a-1c4e5f6a7b8c",
  "endsAt": "2030-01-01T13:00:30.000Z",
  "extendedMs": 120000,
  "addedMs": 120000,
  "serverNow": "2030-01-01T12:58:30.000Z"
}
```

`lot:closed` (`LotClosedEvent`; unsold lots have `outcome: "UNSOLD"`, `finalCents: null`, `winnerPseudonym: null`):

```json
{
  "lotId": "6f1c2b0e-8a53-4b7e-9d3a-1c4e5f6a7b8c",
  "outcome": "SOLD",
  "finalCents": 12000,
  "winnerPseudonym": "7F3A",
  "serverNow": "2030-01-01T13:00:31.000Z"
}
```

`lot:opened` and `lot:cancelled`:

```json
{ "lotId": "6f1c2b0e-8a53-4b7e-9d3a-1c4e5f6a7b8c", "serverNow": "2030-01-01T12:00:01.000Z" }
```

`wallet:updated` (`Wallet`) and `lot:outbid` (`OutbidEvent`):

```json
{ "totalCents": 50000, "committedCents": 12000, "availableCents": 38000 }
```

```json
{ "lotId": "6f1c2b0e-8a53-4b7e-9d3a-1c4e5f6a7b8c", "title": "Black Lotus", "currentBidCents": 12000 }
```

`error`:

```json
{ "code": "LOT_NOT_FOUND", "message": "Lot not found." }
```

`connect_error` (`err.data`):

```json
{ "code": "TURNSTILE_FAILED", "message": "We could not confirm you are human. Try again.", "data": { "reason": "PASS_INVALID" } }
```

## 6. Ordering, duplicates and idempotency

- Events are emitted **after** the database commit, from `BiddingService.publish`, `SettlementService.afterCommit`, `LotsService.cancel`, `PaymentsService.deposit`, and `SettlementTicker`. A failed emit is logged and never undoes the transaction.
- Emission is not serialized with the commit order: two quick bids on the same lot commit in order, but each emit runs after its own commit and the two could cross on the wire. Every `lot:bid` carries `bid.seq`; clients must apply by `seq`, ignore anything already seen or older, and refetch `GET /lots/:id` (or re-join) if a gap appears. The `PlaceBidResult` returned by `POST /bids` already counts as an update for the bidder who sent it.
- An idempotent replay of a bid (same `idempotencyKey`) returns the original result and emits **nothing**.
- `lot:opened` can be emitted more than once when several API instances run the ticker (see [architecture.md](architecture.md#9-scaling-notes)); clients treat it as "refresh".

## 7. Sequence diagrams

### Connect and join

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (signed in)
  participant GW as LotsGateway
  participant Auth as AuthService
  participant Sec as SecurityService
  participant Read as LotsReadService

  B->>GW: Socket.IO handshake (Cookie: session, ts_pass)
  GW->>Auth: userFromToken(session)
  Auth-->>GW: AuthUser
  GW->>Sec: verifyPassFromCookieHeader(cookie)
  Sec-->>GW: true
  GW-->>B: connected (socket joins user:{id})
  B->>GW: lot:join { lotId }
  GW->>GW: client.join(lot:{lotId})
  GW->>Read: getRoom(lotId, userId)
  Read-->>GW: LotRoom with viewer
  GW-->>B: lot:snapshot
```

### A bid reaches everyone

```mermaid
sequenceDiagram
  autonumber
  participant A as Bidder A (socket)
  participant API as POST /lots/:id/bids
  participant DB as PostgreSQL
  participant RT as RealtimeService
  participant B as Bidder B (socket, previous leader)
  participant V as Visitor (polling)

  A->>API: bid 12000 (Turnstile token + session)
  API->>DB: BEGIN, lock lot, commit funds, release B, insert bid, audit
  DB-->>API: COMMIT
  API-->>A: 201 PlaceBidResult (counts as an update)
  API->>RT: emitToLot(lot:bid), emitToLot(lot:extended)?
  RT-->>B: lot:bid
  RT-->>A: lot:bid (ignored: seq already applied)
  API->>RT: emitToUser(B, lot:outbid)
  RT-->>B: lot:outbid
  API->>RT: emitWallet(A), emitWallet(B)
  RT-->>A: wallet:updated
  RT-->>B: wallet:updated
  V->>API: GET /lots/:id (every 5 s)
  API-->>V: LotRoom (no viewer)
```

### Reconnection

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant GW as LotsGateway

  C--xGW: connection drops (network, deploy)
  Note over C: UI shows "reconnecting", bid button disabled
  C->>GW: reconnect with cookies (renew ts_pass first if older than 4 min)
  GW-->>C: connected (user:{id} room again)
  C->>GW: lot:join { lotId } (re-emitted for every open lot room)
  GW-->>C: lot:snapshot (full state, includes everything missed)
  Note over C: UI replaces local state with the snapshot, enables bidding
```

Because the server remembers nothing about the client and the snapshot is complete (history, current bid, end, viewer status), reconnection needs no replay log. Test: "after a drop, a new connection + lot:join returns a fresh snapshot with what was missed".

### Visitor polling

```mermaid
sequenceDiagram
  autonumber
  participant V as Visitor browser
  participant API as GET /api/lots/:id
  participant DB as PostgreSQL

  loop every 5 s
    V->>API: GET /lots/:id (cookie ts_pass)
    API->>DB: read lot, bids (no locks)
    DB-->>API: rows
    API-->>V: LotRoom { serverNow, endsAt, history, viewer: null }
  end
  Note over V: countdown follows serverNow offset between polls
```

Visitors never connect to the socket (refused with `AUTH_REQUIRED`), never hold locks, and never touch the bid transaction path: a flood of visitors cannot delay accepted bids, balances, closing or settlement (BR-PERF-01/02).

## 8. Testing

`realtime/__tests__/realtime.spec.ts` (19 tests) runs a real HTTP + Socket.IO server on a random port with `socket.io-client`:

- handshake: signed-in connects and joins; visitor, invalid and tampered sessions refused; missing pass refused when Turnstile is enforced; valid pass accepted; pass alone is not enough;
- join/leave: unknown lot, malformed payload, room isolation, broadcast to two users, leave keeps user events;
- user room: `emitToUser` reaches only that user's sockets (all tabs); sockets join only their user room;
- reconnection: fresh snapshot after a drop; disconnected sockets stop receiving;
- helpers: `readCookie`, `parseLotId`, `RealtimeService` no-op without a server.

Events emitted by the engines are asserted in `bidding.spec.ts` (bid, extension, outbid, wallet), `settlement.spec.ts` (closed, wallets after commit) and `settlement-ticker.spec.ts` (opened exactly once). End-to-end realtime behavior with two browser contexts belongs to the Playwright suite (UC21).
