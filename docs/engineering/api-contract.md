# API contract (front ↔ back)

Types, routes, errors and events live in `packages/shared/src` (source of truth, import from `@leiloes/shared`). This file describes behavior; [api-reference.md](api-reference.md) has request/response examples for every route and the full error table with `data` payloads; [realtime.md](realtime.md) covers the socket protocol.
**The API speaks English only.** The web app translates by error `code` and enum keys (see `i18n.md`).

## Conventions
- Prefix `/api`. JSON. Amounts in **cents** (integers). Dates ISO-8601 UTC. Lists are paginated (`?page=1`, `RULES.PAGE_SIZE`) and return `Page<T>`.
- **Error body** always `{ code, message, data? }` (`ApiError`) with the HTTP status from `ERRORS`. The web never re-implements a rule to explain a refusal.
- **Clock**: every lot response carries `serverNow`; countdowns use the server clock (BR-TIME-04).
- **Session**: httpOnly cookie `session` (JWT, 7 days, SameSite=Lax). **Turnstile** (BR-SEC): writes (POST/PUT/PATCH/DELETE) carry header `cf-turnstile-response` with a NEW token; reads (GET) and the socket handshake require cookie `ts_pass` (4-minute pass issued by `POST /api/turnstile/verify`). Missing/invalid → 403 `TURNSTILE_FAILED` with `data.reason` (`TOKEN_MISSING`, `TOKEN_INVALID`, `TOKEN_REUSED`, `PASS_MISSING`, `PASS_INVALID`, `PASS_EXPIRED`, `VERIFICATION_UNAVAILABLE`; see [security-turnstile.md](security-turnstile.md)). Exempt: `GET /api/health`, `POST /api/turnstile/verify`, `/api/test/*` (only with TEST_MODE=1).
- **Idempotency**: optional `idempotencyKey` on bids and deposits; repeating the same key does not duplicate.
- **Permissions**: routes with a permission require login (401 `AUTH_REQUIRED`) and the permission (403 `FORBIDDEN`). No permission listed = public.

## Operations
| Operation | Route | Permission | Input | Output | Refusals |
|---|---|---|---|---|---|
| Verify Turnstile | POST /turnstile/verify | — | `{token}` | 204 + cookie `ts_pass` | TURNSTILE_FAILED |
| Server time | GET /time | — | — | `{serverNow}` | |
| Sign up | POST /auth/register | — | RegisterInput | 201 PublicUser + session | EMAIL_ALREADY_REGISTERED, VALIDATION_FAILED |
| Login | POST /auth/login | — | LoginInput | PublicUser + session | INVALID_CREDENTIALS |
| Logout | POST /auth/logout | — | — | 204 | |
| Who am I | GET /auth/me | — | — | `{user: PublicUser \| null}` | |
| Public roles | GET /auth/roles | — | — | `{roles: {name}[]}` | |
| View wallet | GET /wallet | wallet.view | — | Wallet | |
| Deposit | POST /wallet/deposit | wallet.deposit | DepositInput | Wallet (200) | VALIDATION_FAILED (`fields: amountCents`; the request schema rejects zero, negative, fractional and > `MAX_DEPOSIT_CENTS` before the service, so `DEPOSIT_INVALID_AMOUNT` is a service-level guard not reachable over HTTP) |
| Ledger | GET /wallet/entries | wallet.view | page | Page<WalletEntryView> | |
| Search items | GET /catalog/search?q&page | catalog.search | q, page | `{items: CatalogItem[], page, total, fromCache}` | SEARCH_UNAVAILABLE (data.recent), SEARCH_RATE_LIMITED (data.retryAfterSec) |
| Recent items | GET /catalog/recent | catalog.search | — | `{items: CatalogItem[]}` | |
| View item | GET /catalog/items/:source/:id | catalog.search | — | CatalogItem | ITEM_UNAVAILABLE |
| Create lot | POST /lots | lot.create | CreateLotInput | 201 LotRoom | VALIDATION_FAILED (data.fields), LOT_ITEM_ALREADY_AUCTIONED, ITEM_UNAVAILABLE |
| Showcase | GET /lots?area=live\|scheduled\|ended&page&q&minCents&maxCents&endsWithinMin | — | | ShowcasePage | |
| My lots | GET /lots/mine?state&page | lot.view_own | | SellerPanel | |
| Lot room | GET /lots/:id | — | | LotRoom (`viewer` only when signed in) | LOT_NOT_FOUND |
| Cancel lot | POST /lots/:id/cancel | lot.cancel | — | LotRoom | LOT_CANCEL_HAS_BIDS, LOT_CANCEL_ENDED, LOT_NOT_OWNED, LOT_NOT_FOUND |
| Place bid | POST /lots/:id/bids | login, then bid.place (checked in the service) | BidInput | PlaceBidResult (201) | all BID_* (order in BR-BID-07), AUTH_REQUIRED, FORBIDDEN, LOT_NOT_FOUND |
| Audit | GET /lots/:id/audit | — | | AuditView | LOT_NOT_FOUND |
| My bids | GET /me/bids?tab=participating\|history&page | bids.view_own | | Page<MyBidItem> | |
| Receipt | GET /receipts/:code | — | | ReceiptView | RECEIPT_NOT_FOUND |

Showcase order: `live` = nearest current end; `scheduled` = nearest start; `ended` = most recent. Cancelled lots never appear. The response carries `counts` for the three areas.
Item attributes are `{key, value}` (keys: set, rarity, releaseDate, type, artist) and pseudonyms are 4-char codes: the web translates labels.

## Realtime (Socket.IO, default path `/socket.io`)
Signed-in users only (handshake requires `session` + `ts_pass`, otherwise refuse). Visitors poll `GET /lots/:id` every `RULES.VISITOR_POLL_MS`; the showcase every `RULES.SHOWCASE_POLL_MS`.
- Client → server: `lot:join {lotId}` (server replies `lot:snapshot` = LotRoom with `viewer`), `lot:leave {lotId}`. On reconnect the client re-emits `lot:join` and gets a fresh full snapshot.
- Server → room `lot:{id}`: `lot:bid` (LotBidEvent), `lot:extended`, `lot:opened`, `lot:closed`, `lot:cancelled`.
- Server → room `user:{id}`: `wallet:updated` (Wallet), `lot:outbid` (OutbidEvent).
- Events carry `bid.seq`/`serverNow`; clients ignore repeated/out-of-order events. The `POST /bids` response already counts as an update.
- Handshake refusals arrive as `connect_error` with `err.data = ApiError` (`AUTH_REQUIRED`, or `TURNSTILE_FAILED` with `data.reason`); errors after connecting arrive as an `error` event with the same body.

## Test endpoints (TEST_MODE=1 only, never in production)
`POST /api/test/reset` (wipe + seed base scenario), `POST /api/test/clock` `{now?: iso, advanceMs?: number, reset?: true}` → `{serverNow}`, `POST /api/test/run-closer` (close due lots now, returns `{closed}`), `POST /api/test/catalog` `{mode: 'normal'|'down'|'rate_limited'|'no_image'|'no_title', missingIds?: string[]}`. History tampering in tests is done directly in the database (BR-QA-10).
