# API reference

Every HTTP route of the API with method, access rule, request and response examples, and the error catalog. Types, routes and error codes are defined in `packages/shared/src` (`dto.ts`, `routes.ts`, `errors.ts`, `events.ts`) and are the source of truth; the examples below were produced by running the real application and are consistent with those types. Behavioral conventions: [api-contract.md](api-contract.md). Realtime events: [realtime.md](realtime.md).

## 1. Conventions

| Topic | Rule |
|---|---|
| Base | prefix `/api`, JSON bodies and responses, UTF-8 |
| Language | the API speaks **English only** (messages, enums, error codes); the web translates by `code` |
| Money | integer **cents** (BRL) in every `*Cents` field |
| Time | ISO-8601 UTC strings. `serverNow` in lot responses is the server clock (countdowns follow it) |
| Pagination | `?page=1`, page size `RULES.PAGE_SIZE` = 12; response `Page<T> = { items, page, pageSize, total }` |
| Session | httpOnly cookie `session` (JWT, 7 days, `SameSite=Lax`), set by register/login |
| Turnstile on **writes** | header `cf-turnstile-response: <fresh token>` on every POST/PUT/PATCH/DELETE |
| Turnstile on **reads** | cookie `ts_pass` from `POST /api/turnstile/verify` on every GET (and on the socket handshake) |
| Exempt from Turnstile | `GET /api/health`, `POST /api/turnstile/verify`, `/api/test/*` only when `TEST_MODE=1` |
| Errors | `{ "code": "...", "message": "...", "data": { ... } }`; HTTP status comes from the code (table in section 4) |
| Guard order | Turnstile (403) -> authentication/permission (401/403) -> validation (400) -> business rules |
| Idempotency | optional `idempotencyKey` (8..80 chars) on `POST /lots/:id/bids` and `POST /wallet/deposit` |

Access column below: **public** = no session needed; **login** = any signed-in user; otherwise the required permission (`401 AUTH_REQUIRED` for visitors, `403 FORBIDDEN { permission }` otherwise). Every route also needs the Turnstile credential for its method (not repeated in each row).

## 2. Route index

| Method | Path | Access | Success | Section |
|---|---|---|---|---|
| GET | `/api/health` | public, no Turnstile | 200 | 3.1 |
| GET | `/api/time` | public | 200 | 3.1 |
| POST | `/api/turnstile/verify` | public, no Turnstile credential | 204 | 3.2 |
| POST | `/api/auth/register` | public | 201 | 3.3 |
| POST | `/api/auth/login` | public | 200 | 3.3 |
| POST | `/api/auth/logout` | public | 204 | 3.3 |
| GET | `/api/auth/me` | public | 200 | 3.3 |
| GET | `/api/auth/roles` | public | 200 | 3.3 |
| GET | `/api/wallet` | `wallet.view` | 200 | 3.4 |
| POST | `/api/wallet/deposit` | `wallet.deposit` | 200 | 3.4 |
| GET | `/api/wallet/entries` | `wallet.view` | 200 | 3.4 |
| GET | `/api/catalog/search` | `catalog.search` | 200 | 3.5 |
| GET | `/api/catalog/recent` | `catalog.search` | 200 | 3.5 |
| GET | `/api/catalog/items/:source/:id` | `catalog.search` | 200 | 3.5 |
| GET | `/api/lots` | public | 200 | 3.6 |
| POST | `/api/lots` | `lot.create` | 201 | 3.6 |
| GET | `/api/lots/mine` | `lot.view_own` | 200 | 3.6 |
| GET | `/api/lots/:id` | public (`viewer` only when signed in) | 200 | 3.6 |
| POST | `/api/lots/:id/cancel` | `lot.cancel` | 200 | 3.6 |
| POST | `/api/lots/:id/bids` | login, then `bid.place` | 201 | 3.7 |
| GET | `/api/lots/:id/audit` | public | 200 | 3.8 |
| GET | `/api/me/bids` | `bids.view_own` | 200 | 3.9 |
| GET | `/api/receipts/:code` | public | 200 | 3.9 |
| POST | `/api/test/reset`, `/api/test/clock`, `/api/test/run-closer`, `/api/test/catalog` | `TEST_MODE=1` only | 204 / 200 | 3.10 |

Socket.IO (`/socket.io`) is documented in [realtime.md](realtime.md).

## 3. Routes

### 3.1 Kernel

`GET /api/health` -> `200 { "ok": true }` (always open, for probes).

`GET /api/time` -> `200`:

```json
{ "serverNow": "2030-01-01T12:00:00.000Z" }
```

Like any other read it needs the `ts_pass` cookie.

### 3.2 Turnstile

`POST /api/turnstile/verify`

```json
{ "token": "XXXX.DUMMY.TOKEN.XXXX" }
```

-> `204` and `Set-Cookie: ts_pass=<exp>.<signature>; Max-Age=240; Path=/; HttpOnly; SameSite=Lax`. Errors: `400 VALIDATION_FAILED` (no token), `403 TURNSTILE_FAILED` with `data.reason` in `TOKEN_INVALID | TOKEN_REUSED | VERIFICATION_UNAVAILABLE`. See [security-turnstile.md](security-turnstile.md).

### 3.3 Auth

`POST /api/auth/register` (validation: `displayName` 2..60, `email`, `password` 8..100, `role` must have `publicSignup`)

```json
{ "displayName": "Ana Souza", "email": "ana@example.com", "password": "secure-pass-1", "role": "bidder" }
```

-> `201` + `Set-Cookie: session=...; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax`:

```json
{ "id": "6b526281-2fd7-4ad3-968b-a0e400163cad", "displayName": "Ana Souza", "role": "bidder",
  "permissions": ["bid.place", "wallet.view", "wallet.deposit", "bids.view_own"] }
```

(`permissions` order is not guaranteed.) Errors: `409 EMAIL_ALREADY_REGISTERED`; `400 VALIDATION_FAILED`:

```json
{ "code": "VALIDATION_FAILED", "message": "Fix the indicated fields.",
  "data": { "fields": [ { "field": "displayName", "message": "String must contain at least 2 character(s)" },
                        { "field": "password", "message": "String must contain at least 8 character(s)" } ] } }
```

An unknown role, or a role without `publicSignup`, is `VALIDATION_FAILED` with `fields: [{ "field": "role", "message": "Role not available for sign-up." }]`. Field `message` strings come from zod/the service in English; the web maps by `field` and `code`.

`POST /api/auth/login` `{ "email": "ana@example.com", "password": "secure-pass-1" }` -> `200` `PublicUser` + session cookie. Error: `401 INVALID_CREDENTIALS` (same message for unknown e-mail and wrong password).

`POST /api/auth/logout` -> `204`, clears the `session` cookie.

`GET /api/auth/me` -> `200 { "user": PublicUser | null }`:

```json
{ "user": { "id": "6b526281-2fd7-4ad3-968b-a0e400163cad", "displayName": "Ana Souza", "role": "bidder", "permissions": ["bid.place", "wallet.view", "wallet.deposit", "bids.view_own"] } }
```

`GET /api/auth/roles` -> `200 { "roles": [ { "name": "auctioneer" }, { "name": "bidder" } ] }` (only roles with `publicSignup`, sorted by name).

### 3.4 Wallet (payments)

`GET /api/wallet` (`wallet.view`) -> `200 Wallet`:

```json
{ "totalCents": 50000, "committedCents": 10000, "availableCents": 40000 }
```

`POST /api/wallet/deposit` (`wallet.deposit`)

```json
{ "amountCents": 50000, "idempotencyKey": "dep-ana-0001" }
```

-> `200 Wallet` (`{ "totalCents": 50000, "committedCents": 0, "availableCents": 50000 }`). Repeating the same `idempotencyKey` returns the current wallet without crediting twice. Amount rules: positive integer, at most `RULES.MAX_DEPOSIT_CENTS` (100,000,000 = R$ 1,000,000.00). Over HTTP the request schema rejects bad amounts first, so zero, negative, fractional and oversized amounts answer `400 VALIDATION_FAILED` with `fields: [{ "field": "amountCents", "message": "Number must be greater than 0" }]` (or `Expected integer, received float`, `Number must be less than or equal to 100000000`). `DEPOSIT_INVALID_AMOUNT` is raised by the service itself (defense in depth) and is not reachable through the validated HTTP route.

`GET /api/wallet/entries?page=1` (`wallet.view`) -> `200 Page<WalletEntryView>`, newest first:

```json
{ "items": [
    { "id": "77cba9fe-240a-45f6-96ae-4fc60574b099", "type": "SETTLEMENT_DEBIT", "amountCents": 11000,
      "lotId": "2b43b424-0ce9-406f-b18a-3bec990500f1", "lotTitle": "Black Lotus", "createdAt": "2030-01-01T15:02:01.000Z" },
    { "id": "bde96d20-bbf0-44cd-9e1a-4968b3ecf1fe", "type": "DEPOSIT", "amountCents": 50000,
      "lotId": null, "lotTitle": null, "createdAt": "2030-01-01T12:00:00.000Z" } ],
  "page": 1, "pageSize": 12, "total": 2 }
```

`type` is one of `DEPOSIT | COMMIT | RELEASE | SETTLEMENT_DEBIT | SETTLEMENT_CREDIT`. A non-numeric `page` falls back to 1.

### 3.5 Catalog (external items)

All require `catalog.search` (auctioneers by default).

`GET /api/catalog/search?q=lotus&page=1` (`q` 1..200 chars, `page` 1..1000) -> `200`:

```json
{ "items": [ {
    "source": "scryfall", "sourceId": "bd8fa327-dd41-4737-8f19-2cf5eb1f7cdd", "title": "Black Lotus",
    "subtitle": "Vintage Masters · 2014", "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg",
    "attributes": [ { "key": "set", "value": "Vintage Masters" }, { "key": "rarity", "value": "bonus" },
                    { "key": "releaseDate", "value": "2014-06-16" }, { "key": "type", "value": "Artifact" },
                    { "key": "artist", "value": "Chris Rahn" } ],
    "sourceUrl": "https://scryfall.com/card/vma/4/black-lotus", "inActiveLot": false, "fromCache": false } ],
  "page": 1, "total": 1, "fromCache": false }
```

Attribute keys are language-neutral (`set`, `rarity`, `releaseDate`, `type`, `artist`); the web translates labels. `imageUrl` may be `null` (the web shows a fallback). Errors: `503 SEARCH_UNAVAILABLE` with `data.recent` (the last viewed `CatalogItem[]`), `429 SEARCH_RATE_LIMITED` with `data.retryAfterSec`, `400 VALIDATION_FAILED` (`q` required).

`GET /api/catalog/recent` -> `200 { "items": CatalogItem[] }` (up to 12 most recently fetched).

`GET /api/catalog/items/:source/:id` -> `200 CatalogItem`; `404 ITEM_UNAVAILABLE` for an unknown source or an item that no longer exists at the source.

### 3.6 Lots

`GET /api/lots?area=live&page=1&q=&minCents=&maxCents=&endsWithinMin=` (public; `area` default `live`) -> `200 ShowcasePage = Page<LotSummary> & { counts }`. Order: `live` = nearest current end first; `scheduled` = nearest start first; `ended` = most recent first. Cancelled lots never appear. `counts` honors the same filters. Filters compare against the current bid (or the starting bid while there are no bids).

```json
{ "items": [ {
    "id": "2b43b424-0ce9-406f-b18a-3bec990500f1", "title": "Black Lotus", "subtitle": "Vintage Masters · 2014",
    "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg", "state": "LIVE",
    "startsAt": "2030-01-01T12:00:00.000Z", "endsAt": "2030-01-01T15:00:00.000Z",
    "startingBidCents": 10000, "currentBidCents": 10500, "minNextBidCents": 11000, "bidCount": 2,
    "sellerName": "Casa Aurea", "outcome": null, "finalCents": null, "winnerPseudonym": null } ],
  "page": 1, "pageSize": 12, "total": 1, "counts": { "live": 1, "scheduled": 0, "ended": 0 } }
```

Errors: `400 VALIDATION_FAILED` (for example `area` not in `live | scheduled | ended`).

`POST /api/lots` (`lot.create`)

```json
{ "source": "scryfall", "sourceItemId": "bd8fa327-dd41-4737-8f19-2cf5eb1f7cdd",
  "startingBidCents": 10000, "minIncrementCents": 500,
  "startMode": "NOW", "endsAt": "2030-01-01T15:00:00.000Z", "description": "Mint condition." }
```

`startMode` is `NOW` or `SCHEDULED` (then `startsAt` is required). -> `201 LotRoom` (below). Errors: `400 VALIDATION_FAILED` (every offending field at once, for example `{ "field": "startsAt", "message": "The start cannot be in the past." }`, `endsAt` "The end must be after the start." / "The lot must last at least 5 minutes."), `409 LOT_ITEM_ALREADY_AUCTIONED`, `404 ITEM_UNAVAILABLE`.

`GET /api/lots/:id` (public) -> `200 LotRoom`. `viewer` is `null` for visitors:

```json
{
  "id": "2b43b424-0ce9-406f-b18a-3bec990500f1", "title": "Black Lotus", "subtitle": "Vintage Masters · 2014",
  "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg", "state": "LIVE",
  "startsAt": "2030-01-01T12:00:00.000Z", "endsAt": "2030-01-01T15:02:00.000Z",
  "startingBidCents": 10000, "currentBidCents": 11000, "minNextBidCents": 11500, "bidCount": 3,
  "sellerName": "Casa Aurea", "outcome": null, "finalCents": null, "winnerPseudonym": null,
  "description": "Mint condition.",
  "attributes": [ { "key": "set", "value": "Vintage Masters" }, { "key": "rarity", "value": "bonus" } ],
  "source": "scryfall", "sourceUrl": "https://scryfall.com/card/vma/4/black-lotus",
  "minIncrementCents": 500, "originalEndsAt": "2030-01-01T15:00:00.000Z", "extendedMs": 120000,
  "serverNow": "2030-01-01T14:58:30.000Z", "leaderPseudonym": "F1AC",
  "history": [
    { "seq": 3, "pseudonym": "F1AC", "amountCents": 11000, "at": "2030-01-01T14:58:30.000Z" },
    { "seq": 2, "pseudonym": "B98A", "amountCents": 10500, "at": "2030-01-01T12:02:00.000Z" },
    { "seq": 1, "pseudonym": "F1AC", "amountCents": 10000, "at": "2030-01-01T12:01:00.000Z" } ],
  "receiptCode": null,
  "viewer": { "pseudonym": "F1AC", "status": "LEADING", "rank": 1, "myHighestCents": 11000 }
}
```

`state`: `SCHEDULED | LIVE | ENDED | CANCELLED`. `viewer.status`: `NONE | LEADING | OUTBID | WON | LOST`. `history` is newest first. `receiptCode` is filled only for the winner. A cancelled lot is still returned (state `CANCELLED`) so the direct link can show "lot cancelled". Unknown id: `404 LOT_NOT_FOUND`.

`GET /api/lots/mine?state=live&page=1` (`lot.view_own`; `state` optional: `live | scheduled | ended | cancelled`) -> `200 SellerPanel`:

```json
{ "totalReceivedCents": 11000,
  "counts": { "live": 0, "scheduled": 0, "ended": 1, "cancelled": 1 },
  "lots": { "items": [ { "id": "2b43b424-0ce9-406f-b18a-3bec990500f1", "title": "Black Lotus", "subtitle": "Vintage Masters · 2014",
      "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg", "state": "ENDED",
      "startsAt": "2030-01-01T12:00:00.000Z", "endsAt": "2030-01-01T15:02:00.000Z",
      "startingBidCents": 10000, "currentBidCents": 11000, "minNextBidCents": 11500, "bidCount": 3,
      "sellerName": "Casa Aurea", "outcome": "SOLD", "finalCents": 11000, "winnerPseudonym": "F1AC", "canCancel": false } ],
    "page": 1, "pageSize": 12, "total": 1 } }
```

`POST /api/lots/:id/cancel` (`lot.cancel`, no body) -> `200 LotRoom` with `state: "CANCELLED"`. Errors: `404 LOT_NOT_FOUND`, `403 LOT_NOT_OWNED`, `409 LOT_CANCEL_HAS_BIDS` (`data.bidCount`), `409 LOT_CANCEL_ENDED`. Cancelling an already cancelled lot returns it unchanged.

### 3.7 Bidding

`POST /api/lots/:id/bids` (login; the service then requires `bid.place`)

```json
{ "amountCents": 10000, "idempotencyKey": "bid-ana-0001" }
```

-> `201 PlaceBidResult = { bid, lot, wallet }`:

```json
{ "bid": { "seq": 1, "pseudonym": "F1AC", "amountCents": 10000, "at": "2030-01-01T12:01:00.000Z" },
  "lot": { "...": "LotRoom for the bidder, with viewer.status LEADING" },
  "wallet": { "totalCents": 50000, "committedCents": 10000, "availableCents": 40000 } }
```

Repeating the same `idempotencyKey` returns `201` with the original `bid` and the current `lot`/`wallet`, and produces no events. Refusals (first failing wins, see [bidding-and-settlement.md](bidding-and-settlement.md#2-decision-order-for-a-bid)):

| Case | Response |
|---|---|
| visitor | `401 AUTH_REQUIRED` |
| auctioneer | `403 BID_AUCTIONEER_NOT_ALLOWED` |
| other role without `bid.place` | `403 FORBIDDEN { permission: "bid.place" }` |
| not a positive integer of cents (for example 100.5) | `400 BID_INVALID_AMOUNT` |
| `amountCents` not a number | `400 VALIDATION_FAILED` |
| unknown lot | `404 LOT_NOT_FOUND` |
| cancelled / not started / ended | `409 BID_LOT_CANCELLED` / `BID_LOT_NOT_STARTED {startsAt}` / `BID_LOT_ENDED` |
| already leading | `409 BID_ALREADY_LEADING {currentBidCents}` |
| below the minimum | `409 BID_BELOW_MINIMUM {minNextBidCents, currentBidCents}` (`currentBidCents` is `null` before the first bid) |
| balance | `409 BID_INSUFFICIENT_BALANCE {availableCents, missingCents}` |

```json
{ "code": "BID_BELOW_MINIMUM", "message": "Your bid is below the minimum accepted.",
  "data": { "minNextBidCents": 10500, "currentBidCents": 10000 } }
```

### 3.8 Audit

`GET /api/lots/:id/audit` (public, recomputed on every call) -> `200 AuditView`:

```json
{ "lot": { "id": "2b43b424-0ce9-406f-b18a-3bec990500f1", "title": "Black Lotus", "subtitle": "Vintage Masters · 2014",
           "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg", "state": "ENDED",
           "startsAt": "2030-01-01T12:00:00.000Z", "endsAt": "2030-01-01T15:02:00.000Z",
           "startingBidCents": 10000, "currentBidCents": 11000, "minNextBidCents": 11500, "bidCount": 3,
           "sellerName": "Casa Aurea", "outcome": "SOLD", "finalCents": 11000, "winnerPseudonym": "F1AC",
           "minIncrementCents": 500, "originalEndsAt": "2030-01-01T15:00:00.000Z" },
  "status": "INTACT", "firstBrokenSeq": null, "verifiedAt": "2030-01-01T15:02:01.000Z",
  "entries": [
    { "seq": 1, "type": "BID", "pseudonym": "F1AC", "amountCents": 10000, "at": "2030-01-01T12:01:00.000Z", "meta": null, "ok": true },
    { "seq": 2, "type": "BID", "pseudonym": "B98A", "amountCents": 10500, "at": "2030-01-01T12:02:00.000Z", "meta": null, "ok": true },
    { "seq": 3, "type": "BID", "pseudonym": "F1AC", "amountCents": 11000, "at": "2030-01-01T14:58:30.000Z", "meta": null, "ok": true },
    { "seq": 4, "type": "EXTENSION", "pseudonym": null, "amountCents": null, "at": "2030-01-01T14:58:30.000Z",
      "meta": { "addedMs": 120000, "extendedMs": 120000, "endsAt": "2030-01-01T15:02:00.000Z" }, "ok": true },
    { "seq": 5, "type": "CLOSED", "pseudonym": "F1AC", "amountCents": 11000, "at": "2030-01-01T15:02:01.000Z", "meta": { "outcome": "SOLD" }, "ok": true } ] }
```

Entry `type`: `BID | EXTENSION | CANCELLED | CLOSED`. A tampered history has `"status": "TAMPERED"`, `firstBrokenSeq: <n>` and `ok: false` on rows from `n` on. Technique and tamper recipes: [audit-integrity.md](audit-integrity.md). Unknown lot: `404 LOT_NOT_FOUND`.

### 3.9 My bids and receipts

`GET /api/me/bids?tab=participating&page=1` (`bids.view_own`; `tab`: `participating` (default) = open lots, `history` = ended lots; cancelled lots appear in neither) -> `200 Page<MyBidItem>`; `MyBidItem = LotSummary & { viewerStatus, rank, myHighestCents, receiptCode }`:

```json
{ "items": [ { "id": "2b43b424-0ce9-406f-b18a-3bec990500f1", "title": "Black Lotus", "subtitle": "Vintage Masters · 2014",
    "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg", "state": "ENDED",
    "startsAt": "2030-01-01T12:00:00.000Z", "endsAt": "2030-01-01T15:02:00.000Z",
    "startingBidCents": 10000, "currentBidCents": 11000, "minNextBidCents": 11500, "bidCount": 3,
    "sellerName": "Casa Aurea", "outcome": "SOLD", "finalCents": 11000, "winnerPseudonym": "F1AC",
    "viewerStatus": "WON", "rank": 1, "myHighestCents": 11000, "receiptCode": "3AGMR55MBTEM" } ],
  "page": 1, "pageSize": 12, "total": 1 }
```

Ordered by the user's latest bid, newest first.

`GET /api/receipts/:code` (public) -> `200 ReceiptView`:

```json
{ "code": "3AGMR55MBTEM", "lotId": "2b43b424-0ce9-406f-b18a-3bec990500f1", "title": "Black Lotus",
  "subtitle": "Vintage Masters · 2014", "imageUrl": "https://cards.scryfall.io/normal/front/b/d/bd8fa327.jpg",
  "finalCents": 11000, "issuedAt": "2030-01-01T15:02:01.000Z", "sellerName": "Casa Aurea",
  "winnerPseudonym": "F1AC", "bidCount": 3, "source": "scryfall",
  "chainHead": "56ade882ba2a536f855fb0d56496274b93a4339be26bf1a433ea5124aab6f86f" }
```

No names, e-mails or ids of bidders. Unknown code: `404 RECEIPT_NOT_FOUND`. The audit link is `/lots/<lotId>/audit`.

### 3.10 Test endpoints (`TEST_MODE=1` only)

They do not exist otherwise (answered as `404`, see section 4) and are exempt from Turnstile only while `TEST_MODE=1`. Never enable in production.

| Route | Body | Response |
|---|---|---|
| `POST /api/test/reset` | none | `204`; truncates every table, resets the clock and catalog mode, recreates roles/permissions, seeds the demo scenario (users, 18 lots, receipt; see [domains.md](domains.md#seed-srcseed)) |
| `POST /api/test/clock` | `{ "now"?: ISO, "advanceMs"?: int, "reset"?: bool }` (strict; applied in the order reset, now, advanceMs; `{}` just reads) | `200 { "serverNow": "..." }`; invalid input `400 VALIDATION_FAILED` |
| `POST /api/test/run-closer` | none | `200 { "closed": <n> }`: number of lots closed by this call (0 when none is due) |
| `POST /api/test/catalog` | `{ "mode": "normal" \| "down" \| "rate_limited" \| "no_image" \| "no_title", "missingIds"?: string[] }` | `200 { "mode": "...", "missingIds": [...] }` |

## 4. Error codes

Body shape (`ApiError`): `{ "code": ErrorCode, "message": string, "data"?: object }`. Messages are English defaults; clients translate by `code` and use `data` for interpolation.

| Code | HTTP | Default message | `data` | Raised when |
|---|---|---|---|---|
| `VALIDATION_FAILED` | 400 | Fix the indicated fields. | `{ fields: [{ field, message }] }` | body/query fails zod; lot business validation (all fields at once); unknown or non-public role at sign-up |
| `AUTH_REQUIRED` | 401 | Sign in to continue. | none | protected route without a valid session; socket handshake without session |
| `INVALID_CREDENTIALS` | 401 | Incorrect email or password. | none | login failure (never says which field) |
| `FORBIDDEN` | 403 | Your profile cannot perform this action. | `{ permission }` | signed in without the required permission |
| `BID_AUCTIONEER_NOT_ALLOWED` | 403 | Auctioneers cannot place bids. | none | auctioneer role bids |
| `LOT_NOT_OWNED` | 403 | You can only manage your own lots. | none | cancelling someone else's lot |
| `TURNSTILE_FAILED` | 403 | We could not confirm you are human. Try again. | `{ reason }` (`TOKEN_MISSING`, `TOKEN_INVALID`, `TOKEN_REUSED`, `PASS_MISSING`, `PASS_INVALID`, `PASS_EXPIRED`, `VERIFICATION_UNAVAILABLE`) | missing/invalid/reused token or pass; Cloudflare down (fail closed) |
| `LOT_NOT_FOUND` | 404 | Lot not found. | none | unknown lot id (see the filter note below) |
| `ITEM_UNAVAILABLE` | 404 | This item is no longer available at the source. | none | unknown catalog source or the item vanished |
| `RECEIPT_NOT_FOUND` | 404 | Receipt not found. | none | unknown receipt code |
| `EMAIL_ALREADY_REGISTERED` | 409 | An account with this email already exists. | none | sign-up with a used e-mail |
| `LOT_ITEM_ALREADY_AUCTIONED` | 409 | This item is already in another active lot. | none | item in a Scheduled/Live lot (pre-check or unique index) |
| `LOT_CANCEL_HAS_BIDS` | 409 | This lot already received bids and cannot be cancelled. | `{ bidCount }` | cancel after the first bid |
| `LOT_CANCEL_ENDED` | 409 | This lot has already ended. | none | cancel after the end |
| `BID_LOT_NOT_STARTED` | 409 | This lot has not started yet. | `{ startsAt }` | bid before start |
| `BID_LOT_ENDED` | 409 | This lot has already ended. | none | bid at or after the (current, extended) end |
| `BID_LOT_CANCELLED` | 409 | This lot was cancelled. | none | bid on a cancelled lot |
| `BID_ALREADY_LEADING` | 409 | You are already winning this lot. | `{ currentBidCents }` | the leader bids again |
| `BID_BELOW_MINIMUM` | 409 | Your bid is below the minimum accepted. | `{ minNextBidCents, currentBidCents }` | amount under the minimum (also after losing a race) |
| `BID_INSUFFICIENT_BALANCE` | 409 | Insufficient available balance for this bid. | `{ availableCents, missingCents }` | the whole amount does not fit the available balance |
| `BID_INVALID_AMOUNT` | 400 | Enter a valid amount with up to two decimal places. | none | not a positive safe integer of cents, or above 2,147,483,647 |
| `DEPOSIT_INVALID_AMOUNT` | 400 | Enter a deposit amount greater than zero with up to two decimal places. | none | service-level guard; not reachable via HTTP (see 3.4) |
| `SEARCH_RATE_LIMITED` | 429 | Too many searches in a short time. Try again shortly. | `{ retryAfterSec }` | provider answered 429 |
| `SEARCH_UNAVAILABLE` | 503 | Item search is unavailable right now. You can still use recently viewed items. | `{ recent: CatalogItem[] }` | provider down or timed out |
| `INTERNAL_ERROR` | 500 | Something went wrong. Please try again shortly. | none | unexpected exception (logged server-side) |

Evaluation order for a request: Turnstile, then authentication and permission, then validation, then business rules (and for bids the order in BR-BID-07).

**Behavior of the global exception filter for non-business errors** (worth knowing for clients and tests): an `HttpException` without a `code` is mapped to `LOT_NOT_FOUND` when its status is 404, otherwise to `VALIDATION_FAILED`, keeping its original HTTP status and message. Concretely, an unknown route answers `404 { "code": "LOT_NOT_FOUND", "message": "Cannot GET /api/nope" }`, a malformed JSON body answers `400 { "code": "VALIDATION_FAILED", "message": "Expected property name or '}' in JSON at position 1 ..." }`, and `/api/test/*` outside `TEST_MODE` answers `404 { "code": "LOT_NOT_FOUND", "message": "Not Found" }` (with Turnstile enforced and `TEST_MODE` off it is refused earlier with `403 TURNSTILE_FAILED`, because the exemption only applies in test mode). Other thrown errors become `500 INTERNAL_ERROR`. `POST /api/test/catalog` outside test mode is the one route that answers `404 { "code": "NOT_FOUND", "message": "Not found." }`, a code that is not in the shared catalog.

## 5. Socket.IO errors

Handshake refusals arrive as `connect_error` whose `err.data` is an `ApiError` (`AUTH_REQUIRED`, or `TURNSTILE_FAILED` with `data.reason = "PASS_INVALID"`). Errors after connecting (bad `lot:join` payload, unknown lot) arrive as an `error` event with the same body. See [realtime.md](realtime.md).
