# Casa Áurea Auctions (Casa Áurea Leilões)

> Português: [README.pt-BR.md](README.pt-BR.md)

Online auction house for collectible items (Magic: The Gathering cards, through the public [Scryfall](https://scryfall.com/docs/api) API). **Auctioneers** publish lots built from real cards, **bidders** deposit a simulated balance, bid live and receive a shareable **receipt**, and **anyone, without logging in,** can open the **audit page** of a lot and see whether its bid history was tampered with.

- **Live demo:** `https://TODO-your-deploy-url` (placeholder: filled in after the deploy, see [docs/engineering/deploy.md](docs/engineering/deploy.md))
- **Demo users:** see [Demo users](#demo-users-and-seed-data) (password `Demo@12345`)
- **Product docs** (Portuguese, Notion-ready): [docs/product](docs/product) · **Engineering docs** (English): [docs/engineering](docs/engineering) · **Rules for contributors and AI agents:** [CLAUDE.md](CLAUDE.md)

## Screenshots

<!-- Placeholders: add the images under docs/delivery/screenshots/ and keep these names. Demo videos go to docs/delivery/videos/. -->

| Showcase | Live room | Audit (intact) |
|---|---|---|
| ![Showcase](docs/delivery/screenshots/showcase.png) | ![Room](docs/delivery/screenshots/room.png) | ![Audit](docs/delivery/screenshots/audit-intact.png) |

| Audit (tampered) | Receipt | Wallet |
|---|---|---|
| ![Tampered](docs/delivery/screenshots/audit-tampered.png) | ![Receipt](docs/delivery/screenshots/receipt.png) | ![Wallet](docs/delivery/screenshots/wallet.png) |

## Features

- **Accounts and roles:** sign-up with a public role (bidder or auctioneer), login with a 7-day session cookie, roles and permissions stored as data (RBAC), no password recovery by design.
- **Wallet:** simulated deposits, total / committed / available balance, full ledger of every movement; amounts in integer cents (BRL).
- **Catalog:** search Scryfall, pick a card, the lot stores a full copy of the item so the auction keeps working if Scryfall goes down.
- **Lots:** start now or schedule, review screen, cancel only while there are no bids, one active lot per item.
- **Showcase:** Live / Scheduled / Ended tabs, paginated (12 per page), refreshed periodically.
- **Live room:** server-driven countdown, current bid and next minimum, standing ("Leading", "Outbid"), history with "You", real-time updates over Socket.IO for signed-in users, polling every 5 s for visitors, reconnection with resync.
- **Bidding engine:** one decision at a time per lot (row lock), every refusal has exactly one stable reason code, idempotent retries, anti-sniping extension.
- **Closing and settlement:** lots close on time even with nobody connected; the winner is debited, the auctioneer credited 100% (no commission), and a **public receipt** with an unguessable code is issued, all in one transaction.
- **Audit:** tamper-evident HMAC hash chain per lot, verified again on every request, public, pseudonymous (never names, e-mails or ids).
- **Bot protection:** Cloudflare Turnstile in invisible mode on every route.
- **Bilingual UI** (English and Brazilian Portuguese) and light/dark theme.
- **Delivery:** seed with a ready-made scenario, one-container Docker image, Docker Compose, deploy guide.

## Tech stack

| Area | Technology |
|---|---|
| API | NestJS 10, TypeScript, Prisma 5, PostgreSQL 16, Socket.IO, zod |
| Web | React 18, Vite, TypeScript, TanStack Query, React Router, i18next |
| Contract | `packages/shared`: DTO types, zod schemas, routes, events, error catalog, business constants (built with tsup) |
| Tests | Jest + `@swc/jest` (API), Vitest + Testing Library (web), Playwright (E2E, with demo videos) |
| Delivery | Docker (multi-stage), Docker Compose, Cloudflare Turnstile |

## Architecture summary

Modular monolith organised by domain (bounded context), mirrored in the back end and the front end. Full rules in [CLAUDE.md](CLAUDE.md), public service signatures in [docs/engineering/architecture.md](docs/engineering/architecture.md), routes in [docs/engineering/api-contract.md](docs/engineering/api-contract.md), per-domain reference in [docs/engineering/domains.md](docs/engineering/domains.md).

| Domain | Responsibility |
|---|---|
| `auth` | sign-up, login, session, RBAC as data, global guard |
| `payments` | wallet, simulated deposit, ledger, atomic commit / release / settle |
| `catalog` | Scryfall client, normalisation, cache of viewed items, test-mode simulation |
| `audit` | per-lot HMAC hash chain, verification, public audit view |
| `auctions` | lots, showcase, bidding engine, settlement, receipts, my bids |
| `security` | Cloudflare Turnstile guard, verify endpoint, read pass |
| `realtime` | Socket.IO gateway and `RealtimeService` facade |
| `testing` | `/api/test/*` (only with `TEST_MODE=1`): reset, clock, catalog simulation, run-closer |

```
apps/api/src/  main.ts  config.ts  shared/ (kernel)  domains/<domain>/{domain,application,infrastructure,presentation,__tests__}  seed/
apps/web/src/  app/  shared/{ui,layout,lib,i18n,styles}  domains/<domain>/{api,components,pages,i18n}
packages/shared/  e2e/  docs/  design/
```

Key decisions: money is integer cents; all business time comes from `ClockService` (never `new Date()`), which is what makes the time-based tests deterministic; bids lock the lot row first and the wallets afterwards in ascending user id (deadlock-free); domains talk through exported services, so any domain can later become its own service; every business rule has a `BR-*` id cited in code and tests ([docs/product/requirements.md](docs/product/requirements.md)).

## Quick start (local development)

Requirements: Node.js 22, npm 10+, PostgreSQL 16 (local, or `docker run -d --name leiloes-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=leiloes -p 5432:5432 postgres:16`).

```bash
npm install
cp .env.example apps/api/.env          # edit DATABASE_URL if your PostgreSQL user/password differ
npm run build:shared                   # the API imports the compiled contract
npm run db:migrate                     # prisma migrate deploy
npm run db:seed                        # demo users + lots (safe to run twice)
npm run dev:api                        # API on http://localhost:3001
npm run dev:web                        # web on http://localhost:5173 (proxies /api and /socket.io)
```

Open <http://localhost:5173>. With no configuration the web app uses Cloudflare's always-passing Turnstile test keys (see [Turnstile](#cloudflare-turnstile-invisible)). `npm run db:seed` prints the demo users, the receipt code and the lot ids.

To start over with a fresh demo scenario: set `TEST_MODE=1` in `apps/api/.env`, restart the API and `curl -X POST http://localhost:3001/api/test/reset` (wipes every table and seeds again), or recreate the database.

If you build the web app (`npm run build -w @leiloes/web`), the API also serves `apps/web/dist` (see `WEB_DIST`), so <http://localhost:3001> shows the production build.

## Docker Compose

```bash
printf 'JWT_SECRET=%s\nAUDIT_SECRET=%s\nPSEUDONYM_SECRET=%s\n' $(openssl rand -hex 32) $(openssl rand -hex 32) $(openssl rand -hex 32) > .env
docker compose up --build              # PostgreSQL 16 + the app
```

Open <http://localhost:3000>. The container applies the migrations, loads the demo scenario on an empty database (`SEED_ON_BOOT=1`) and serves API + web + sockets from one process. The image runs with `NODE_ENV=production`, which makes the API refuse to start with `TEST_MODE=1`, `TURNSTILE_ENFORCE=0` or missing/development-default secrets, so `docker-compose.yml` has **no defaults for `JWT_SECRET`, `AUDIT_SECRET` and `PSEUDONYM_SECRET`**: create a `.env` first (`printf 'JWT_SECRET=%s\nAUDIT_SECRET=%s\nPSEUDONYM_SECRET=%s\n' $(openssl rand -hex 32) $(openssl rand -hex 32) $(openssl rand -hex 32) > .env`), otherwise compose stops with a clear message. Copy from `.env.example` to change the other settings. The image and the deploy steps (Render, Fly.io, Railway, VPS), the Cloudflare dashboard steps and the rollback procedure are in [docs/engineering/deploy.md](docs/engineering/deploy.md).

## Configuration

All variables are documented in [.env.example](.env.example).

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `PORT` | PostgreSQL connection and listening port |
| `JWT_SECRET` | signs the session cookie and the Turnstile read pass |
| `AUDIT_SECRET` | HMAC key of the audit chain; **not stored in the database**; do not rotate (see below) |
| `PSEUDONYM_SECRET` | key of the per-lot bidder pseudonyms |
| `TURNSTILE_SECRET_KEY` | server-side Turnstile secret |
| `VITE_TURNSTILE_SITE_KEY` | public Turnstile site key, **build-time** variable of the web bundle (rebuild after changing it) |
| `COOKIE_SECURE` | `1` behind HTTPS |
| `TEST_MODE` | `1` enables `/api/test/*`; never in a public deployment |
| `SETTLEMENT_TICKER` | `1` (default) runs the open/close job every second and at boot |
| `WEB_DIST` | folder of the built web app to serve (default `apps/web/dist`) |
| `SEED_ON_BOOT` | `1` loads the demo scenario when the database has no demo users |

## Demo users and seed data

Password for all three: **`Demo@12345`**.

| Role | E-mail | Display name | Notes |
|---|---|---|---|
| Auctioneer | `auctioneer@demo.test` | Vintage Gallery | owns every seeded lot; received R$ 1,750.00 from the sold lot |
| Bidder | `bidder1@demo.test` | Marina Costa | R$ 20,000.00 total; leads "Lightning Bolt" (R$ 150.00 committed); won "Sol Ring" |
| Bidder | `bidder2@demo.test` | Rafael Lima | R$ 20,000.00 total; leads "Black Lotus" (R$ 8,000.00 committed) |

The seed (`apps/api/src/seed/scenario.ts`, data in `seed/cards.json`, real Scryfall cards) writes straight to the database through Prisma and the real `AuditService`, so the audit chains, wallets and the receipt are consistent and **INTACT**. Every time is relative to the moment of seeding.

| Lot (card) | State | What it demonstrates |
|---|---|---|
| Black Lotus | Live, ends in ~3 h | 8 bids alternating between both bidders, bidder2 leads at R$ 8,000.00 (next minimum R$ 8,250.00); long enough for a live evaluation |
| Lightning Bolt | Live, ends in ~20 min | 4 bids, bidder1 leads at R$ 150.00; close enough to see the end of an auction |
| 11 more cards (Ancestral Recall, Time Walk, Mox Sapphire, Mox Jet, Counterspell, Serra Angel, Shivan Dragon, Wrath of God, Jace, Tarmogoyf, Llanowar Elves) | Live, no bids, ending between 45 min and 3 days | 13 live lots in total, so the showcase paginates |
| Snapcaster Mage | Scheduled, opens in 1 h | opens by itself |
| Birds of Paradise | Scheduled, opens tomorrow | |
| Sol Ring | Ended, **sold** to bidder1 for R$ 1,750.00 | 6 bids, 3 anti-sniping extensions, CLOSED entry, receipt, wallet debit and credit |
| Swords to Plowshares | Ended, unsold | closed without bids, no money moved |
| Demonic Tutor | Cancelled | hidden from the showcase; the direct link says "cancelled" |

**Receipt of the sold lot:** the seed prints its code (receipt codes are random 12-character strings, so they change at every seeding). In the app: sign in as `bidder1@demo.test` and open **My bids** (history), where the receipt link is. The link has the form `/receipts/<code>` and is public.

Seeded lots keep living in real time: "ends in ~20 min" closes and settles by itself, and the 3 h lot too. Re-seed right before an evaluation (see [Quick start](#quick-start-local-development)).

## How to evaluate: a 10-minute guided tour

1. **Showcase (visitor, 1 min).** Open `/auctions`. Live tab: 13 lots in two pages ordered by nearest end; Scheduled: 2; Ended: 2; the cancelled lot is not listed. Open **Black Lotus**: you can read everything but, as a visitor, the room polls every 5 s instead of using the socket. Try to bid: you are sent to sign in and come back to the lot with the amount preserved.
2. **Sign up (1 min).** Create your own bidder account (the form lets you choose bidder or auctioneer). Switch the language (English / Português) and the theme in the header. Or sign in as `bidder1@demo.test`.
3. **Deposit (1 min).** In **Wallet** deposit R$ 500.00: total 500 / committed 0 / available 500 and a ledger entry appear immediately. (The seeded bidders already have R$ 20,000.00.)
4. **Bid (1 min).** In **Black Lotus** place the next minimum (R$ 8,250.00 for a seeded user). The room shows you as leading, the amount is committed in the wallet, and the history lists your bid as "You". Invalid attempts show one clear reason: below the minimum, bidding on a lot you already lead, insufficient balance.
5. **Be outbid in real time (2 min).** Open a second window (private mode) signed in as `bidder2@demo.test` and bid again on Black Lotus. In the first window you receive the outbid notice, your standing changes and the committed amount is released to your available balance without reloading.
6. **Anti-sniping (2 min).** A bid accepted when 2 minutes or less remain adds 2 minutes to the current end (up to 10 minutes in total per lot); the room announces the extension. Lightning Bolt ends in about 20 minutes: bid in its last 2 minutes. If you do not want to wait: sign in as the auctioneer, publish any card with the shortest duration (5 minutes, "start now") and bid after 3 minutes; or, in a local run with `TEST_MODE=1`, move the clock: `curl -X POST localhost:3001/api/test/clock -H 'content-type: application/json' -d '{"advanceMs": 1080000}'` (18 minutes), then bid.
7. **Closing and receipt (1 min).** When a lot ends it closes by itself: winner debited, auctioneer credited, a receipt created. Open the seeded receipt (see above) in a private window: item, final amount, auctioneer, winner **pseudonym** (e.g. "Bidder 7F3A"), number of bids and the history fingerprint; no name or e-mail.
8. **Audit (1 min).** From the receipt or the lot page open the audit page of **Sol Ring** (`/lots/<id>/audit`, no login): the seal says **Intact**, and the list shows every bid, the three extensions and the closing, with pseudonyms.
9. **Tamper and detect (1 min).** Follow [Tampering walkthrough](#tampering-walkthrough) and reload the audit page: the seal turns **Tampered** and states from which entry the history stops being trustworthy.
10. **Seller view (optional).** Sign in as `auctioneer@demo.test`: **Seller panel** shows each lot with its result and the total received (R$ 1,750.00); **New lot** searches Scryfall (needs internet), then a review screen and publish.

## Tamper-evident audit

**Technique: per-lot HMAC-SHA256 hash chain, verified again on every request.**

- Every fact of a lot is an `audit_entries` row: `BID`, `EXTENSION` (anti-sniping), `CANCELLED`, `CLOSED`. Each row has a `seq` (1, 2, 3...), an immutable copy of the fact (`payload`: bid id, bidder id, amount, time...), `prevHash` and `hash`.
- `hash = HMAC-SHA256(AUDIT_SECRET, canonicalJson({ lotId, seq, type, payload, prevHash, createdAt }))`. The canonical JSON has keys sorted at every level and no whitespace, so it does not depend on how PostgreSQL orders `jsonb` keys. The first entry has `prevHash = "GENESIS"`.
- The secret lives in the environment, **not in the database**. Someone who can only edit the database can change data but cannot compute a valid hash for the changed data.
- **The chain tip is anchored in three more places**, so that removing the *last* entries cannot hide: `lots.chainHead` (hash of the last entry), `receipts.chainHead` (hash of the `CLOSED` entry, i.e. a fingerprint of the whole history at settlement; the winner can keep it) and `lots.bidCount` (number of bid entries).
- **Verification recomputes everything on every call** (nothing is cached; no stored "seal"): it reads the lot, its entries and its rows of the `bids` table in one consistent snapshot, recomputes every hash and link, compares the tip with `lots.chainHead` and `receipts.chainHead`, compares the number of `BID` entries with `lots.bidCount`, and cross-checks each `BID` entry against the `bids` table (bidder, amount, time, order, missing or extra bids).
- It detects: an altered entry or bid (value, author or time), a removed entry in the middle (sequence gap), an inserted entry, reordered entries, removed *last* entries, and a `bids` table that disagrees with the chain, including edits made directly in the database. The result is `INTACT` or `TAMPERED` plus `firstBrokenSeq`: the first entry from which the sequence can no longer be trusted.
- The public view (`GET /api/lots/:id/audit`) shows pseudonyms only. The pseudonym is `HMAC(PSEUDONYM_SECRET, lotId:userId)` cut to 4 hex digits: stable inside one lot, different across lots, never reversible to a name, e-mail or id.
- Independent of the external API: it uses only data stored in the lot.

Implementation: `apps/api/src/domains/audit` (pure chain logic in `domain/chain.ts`). Details: [docs/engineering](docs/engineering).

### Tampering walkthrough

With the seeded database (Docker Compose: `docker compose exec db psql -U leiloes leiloes`; local: `psql "$DATABASE_URL"`). Table names are Prisma's; columns are camelCase and must be quoted.

```sql
-- 0) find the lots
SELECT id, title, "bidCount", "chainHead" FROM lots WHERE title IN ('Black Lotus', 'Lightning Bolt', 'Sol Ring');
```

Open `/lots/<id>/audit` before and after each step (reload: the verdict is recomputed). Run one step at a time, or restore the database between steps (re-seed).

```sql
-- 1) Alter a bid amount (the bids table disagrees with the chain). Expected: TAMPERED from seq 3.
UPDATE bids SET "amountCents" = "amountCents" + 100
 WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Black Lotus') AND seq = 3;

-- 2) Rewrite the audit entry itself (the stored hash no longer matches). Expected: TAMPERED from seq 2.
UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '1')
 WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Lightning Bolt') AND seq = 2;

-- 3) Remove the LAST entry to hide how the auction ended. Expected: TAMPERED, because the recomputed tip no longer
--    equals lots.chainHead / receipts.chainHead (the first missing seq is reported).
DELETE FROM audit_entries
 WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Sol Ring')
   AND seq = (SELECT max(seq) FROM audit_entries WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Sol Ring'));
```

Other things to try: delete a bid from `bids` (and its audit entry, "covering the tracks": the next entry's `prevHash` and the tip still break), change a bid's `"createdAt"` or `"bidderId"`, insert a row in `audit_entries`, swap two `seq` values. An attacker would also have to know `AUDIT_SECRET`; the project does not protect against someone who has both the database and that secret (see [Known limitations](#known-limitations-and-unexpected-behaviors)). The same three steps are automated in `apps/api/src/seed/__tests__/seed.spec.ts`, and the E2E suite tampers with the database in all the ways above (BR-QA-10).

## Auction timing and extension rules

- A lot is **Scheduled** before `startsAt`, **Live** from `startsAt` until its current end, then **Ended**. The end is **exclusive**: a bid received exactly at the end is refused. The server clock decides everything.
- **Anti-sniping:** a bid accepted when **2 minutes or less** remain moves the end to *current end + 2 minutes*. Outside that window the end does not change. The total extension of a lot is capped at **10 minutes** (5 extensions); beyond the cap bids in the window are still accepted but the end stays fixed. Each extension is an `EXTENSION` entry of the audit chain and an event in the room.
- Minimum duration of a lot: 5 minutes. Opening and closing happen on time even with nobody connected (a job runs every second and once at boot to catch up after downtime).
- Constants live in `packages/shared/src/rules.ts`.

## External API: Scryfall

- Items come only from the public Scryfall API (`/cards/search`, `/cards/:id`). Requests send `User-Agent: CasaAureaLeiloes/1.0` and `Accept: application/json` as Scryfall requires, are serialised with at least **100 ms** between calls (Scryfall asks for 50-100 ms) and time out after 5 s.
- Limits and failures: HTTP 429 becomes `SEARCH_RATE_LIMITED` (with `retryAfterSec`); network error, timeout or 5xx becomes `SEARCH_UNAVAILABLE` and the panel offers the 12 most recently viewed items from the database cache; a vanished item is `ITEM_UNAVAILABLE`. Search results are cached in memory for 60 s, viewed items in the database for 24 h.
- A lot stores a **full copy** of its item (title, set, image URL, attributes, source link) when it is created. Showcase, room, bids, wallet, audit and receipt never call Scryfall, so they keep working if it is down. Card images are loaded from Scryfall's image server with a fallback when the address fails. Source and credit are shown on each lot.
- The same item cannot be in two active lots (unique partial index in the database).
- Tests can simulate the API (`normal`, `down`, `rate_limited`, `no_image`, `no_title`) through `POST /api/test/catalog` when `TEST_MODE=1`.

## Cloudflare Turnstile (invisible)

- **Every** route requires Turnstile, public ones included, in **invisible** mode (no widget on screen).
- **Writes** (POST/PUT/PATCH/DELETE) carry the header `cf-turnstile-response` with a **fresh, single-use token** (valid 5 min at Cloudflare); the server validates it with `siteverify` before serving the route.
- **Reads** (GET) and the Socket.IO handshake use a **read pass**: a signed httpOnly cookie `ts_pass` valid 4 minutes, issued by `POST /api/turnstile/verify` after validating a token. The web app renews it before it expires.
- Missing, expired, reused or rejected token -> `403 TURNSTILE_FAILED`; if Cloudflare is unreachable everything is refused (fail closed). Exempt: `GET /api/health`, `POST /api/turnstile/verify`, and `/api/test/*` (only with `TEST_MODE=1`).
- The **secret** key is a runtime environment variable and never reaches the browser; the **site** key is public and is baked into the web bundle at build time (`VITE_TURNSTILE_SITE_KEY`).
- **Development and tests** use Cloudflare's test keys (the defaults): site key `1x00000000000000000000BB` (always passes, invisible) or `2x00000000000000000000BB` (always fails); secret `1x0000000000000000000000000000000AA` (always validates), `2x0000000000000000000000000000000AA` (always rejects), `3x0000000000000000000000000000000AA` ("token already used").
- Production: create an Invisible widget in the Cloudflare dashboard and add your domain, step by step in [docs/engineering/deploy.md](docs/engineering/deploy.md).
- Consequence for tools: `curl`/Postman need a token (writes) or the `ts_pass` cookie (reads) like the browser does.

## Internationalisation

The UI is bilingual: **English** (`en`, default fallback) and **Brazilian Portuguese** (`pt-BR`) with i18next. Every user-visible string is a key in `apps/web/src/**/i18n/{en,pt-BR}.json` or `shared/i18n/locales/*/common.json`; a parity test fails if a key exists in only one language. The language switcher stores the choice in `localStorage('locale')`; the first visit follows the browser. **The API only speaks English**: it returns stable codes (`BID_BELOW_MINIMUM`, ...) and the web translates them with the error data. Dates and money use `Intl` with the active language. Everything in the code (identifiers, comments, tests) is in English; product docs under `docs/product` are Portuguese.

## RBAC: roles and permissions as data

Every action is protected by a **permission** (`bid.place`, `wallet.deposit`, `lot.create`...), never by a role name. Roles, permissions and their links are database rows (`Role`, `Permission`, `RolePermission`); `Role.publicSignup` decides whether a role appears on the sign-up form. The auctioneer has no `bid.place`; the bidder has neither `lot.create` nor `lot.cancel`. The web hides menus by permission and the server always checks again (`403 FORBIDDEN` with the missing permission).

Add a permission: declare the key in `packages/shared/src/permissions.ts`, protect the route with `@RequirePermission(PERMISSIONS.X)`, grant it to roles in `DEFAULT_ROLES` (or with an `INSERT` into `RolePermission`). Add a role: two `INSERT`s (`Role`, `RolePermission`) or a Prisma upsert in the seed, no code change. Step by step with SQL and tests: [docs/engineering/rbac.md](docs/engineering/rbac.md).

## Testing

```bash
npm test                          # shared + API + web + E2E in one command
npm test -w @leiloes/shared       # Vitest (contract helpers: rules, money, roles)
npm test -w @leiloes/api          # Jest + @swc/jest (integration tests on a real PostgreSQL)
npm test -w @leiloes/web          # Vitest + Testing Library (includes the i18n parity test)
npm test -w @leiloes/e2e          # Playwright against the real API + web + PostgreSQL
npm run demo -w @leiloes/e2e      # narrated demo videos -> docs/delivery/videos
```

- **API:** each suite gets its own database cloned from a migrated template. Create it once (needs `psql` and a PostgreSQL user that can create databases): `npm run db:template -w @leiloes/api`. The scripts assume `postgresql://lucascosta@localhost:5432`; point them elsewhere with `TEST_DB_ADMIN_URL` (API) and `E2E_DB_ADMIN_URL` (E2E), e.g. `postgresql://postgres:postgres@localhost:5432`.
- **E2E:** first run `npx playwright install chromium`. The config builds and starts the API on port 3201 (`TEST_MODE=1`, database `leiloes_e2e`, recreated every run) and the web on 5201; Turnstile uses the Cloudflare test keys; only the **clock** (`/api/test/clock`) and the **external catalog** (`/api/test/catalog`) are simulated, so no test waits for real time. Tests create their own users and lots, run in parallel, use several browser contexts for concurrent users and tamper with the database directly with SQL. A failing test leaves an HTML report with screenshot and trace in `e2e/playwright-report`. More in [e2e/README.md](e2e/README.md).
- Every business rule (`BR-*`) and use case (`UC*`) maps to at least one test: [docs/product/use-cases-and-tests.md](docs/product/use-cases-and-tests.md), and the validation result in `docs/delivery`.
- `apps/api/src/seed/__tests__/seed.spec.ts` proves the seed: counts per area, audit intact for every lot, wallet invariants, receipt privacy, idempotency.

## Known limitations and unexpected behaviors

- **Simulated money.** Deposits are fake and instantly credited; there are no payments, invoices or password recovery.
- **No lot editing after publishing**, and a lot **with bids cannot be cancelled** (no refund flow). The review screen warns about it.
- **The leader cannot raise their own bid** (BR-BID-04); a bid below the minimum, on an ended lot or without balance is refused with a single reason (the order of checks is fixed, BR-BID-07).
- **A bid in the last 2 minutes moves the end**, so a countdown may grow; after 10 minutes of accumulated extension it stops moving.
- **The audit does not protect against someone who has both the database and `AUDIT_SECRET`**, and the chain tip is not published to an external system. If the secret is lost or changed, every lot with history reports `TAMPERED`.
- **Seeded times are relative to the seeding moment**: the demo lots end by themselves hours later; re-seed before showing them.
- **The auctioneer has no wallet screen** (no `wallet.view`); the amount received appears in the seller panel. Granting that permission is one SQL `INSERT`.
- **Every request needs Turnstile**, including API reads: scripts need a token or the read-pass cookie.
- **Single instance**: live events are delivered by the process the client is connected to; run one replica (data stays consistent with more, the live events do not).
- **The dev API also serves `apps/web/dist` when it exists** (stale builds can be confusing; delete the folder or set `WEB_DIST` elsewhere).
- Search needs internet access to Scryfall; when it is down only already-viewed items are offered.
- The first access after a deploy may be slow on free hosts (cold start).

## AI usage declaration

This project was developed with **Claude Code** (Anthropic) agents under the author's direction: several coordinated agents, each owning specific directories (back-end domains, web app, E2E, seed and delivery, documentation) under the rules in [CLAUDE.md](CLAUDE.md).

- **Where AI was used:** the requirements and business-rule catalogue, the architecture and engineering documents, the Prisma schema and migrations, all API domains, the web application and its translations, the unit, integration and E2E tests, the demo scenario, the Docker and deploy files, and this README.
- **How it was controlled:** the product specification, stack, hard rules (everything in English in code, i18n, domain structure, money in cents, a single clock) and the acceptance criteria were fixed up front; every rule has a `BR-*` id with at least one automated test; agents were not allowed outside their folders; a final validation pass re-checked the code, the traceability matrix in `docs/delivery` and the accuracy of this README against the running system.
- **What the author reviews:** the author set the specification, the stack and the hard rules up front, directs the agents, and personally reviews what is delivered: the requirements and business rules (`BR-*`), the results of the automated suites (Jest, Vitest, Playwright), the behaviour in a running instance and the accuracy of this README. Agent output is not accepted without that review.

## Deploy

Public URL: `https://TODO-your-deploy-url` (placeholder). Guide: [docs/engineering/deploy.md](docs/engineering/deploy.md).
