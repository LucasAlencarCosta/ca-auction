# Flow demo videos

Ten short narrated videos (1280x800, H.264 MP4, no audio) covering every flow of the system. Each one is recorded by a Playwright `demo` spec against the real API, web and PostgreSQL; the only simulated things are the server clock (`/api/test/clock`), the external catalog (`/api/test/catalog`) and Cloudflare Turnstile (documented test keys). Captions are shown on screen in English with a smaller Portuguese (pt-BR) line underneath. Every video starts from a freshly reset database (`POST /api/test/reset`), and the actor shown on screen is one recorded browser page; the other people in a scenario act through API calls that are narrated by a caption.

Files live in `docs/delivery/videos/flows/`.

| Video | Flow | Use cases | Business rules shown | Duration |
|---|---|---|---|---|
| [01-auth.mp4](videos/flows/01-auth.mp4) | Sign-up (bidder and auctioneer), sign-in, wrong password, menus per role, language switch en/pt-BR, dark mode | UC01, UC02, UC03, UC25, UC28 | BR-USER-01..04, BR-RBAC-04, BR-SEC-09 | 1:07 |
| [02-showcase.mp4](videos/flows/02-showcase.mp4) | Visitor tour: home, live/scheduled/ended tabs, countdown cards, pagination (12 per page), search, price and "ends within" filters, visitor room | UC10, UC11, UC24 | BR-LOT-05, BR-LOT-06, BR-PERF-01, BR-PERF-04, BR-TIME-05 | 1:00 |
| [03-auctioneer.mp4](videos/flows/03-auctioneer.mp4) | Auctioneer: item search (Scryfall), conditions, "start now" lot and scheduled lot, review warning, publish, seller panel | UC06, UC07, UC09 | BR-LOT-01..04, BR-LOT-09, BR-LOT-10, BR-EXT-01..03 | 1:08 |
| [04-wallet.mp4](videos/flows/04-wallet.mp4) | Wallet: three balances, deposit validation errors (zero, negative, 3 decimals, maximum), valid and quick deposits, ledger, commitment by a bid in real time | UC04, UC05 | BR-WALLET-01..04, BR-WALLET-07 | 0:58 |
| [05-bidding.mp4](videos/flows/05-bidding.mp4) | Live bidding: refusals (below minimum, insufficient balance), accepted bid, outbid in real time by another user, leading again, form blocked while leading, history with "You" | UC12, UC13, UC21 | BR-BID-01..04, BR-BID-11, BR-WALLET-03..06, BR-PRIV-03 | 1:07 |
| [06-anti-sniping.mp4](videos/flows/06-anti-sniping.mp4) | Anti-sniping: no extension outside the last 2 minutes, "+2 min" badge and notice, repeated extensions up to the 10-minute cap, cap note (controllable clock) | UC14 | BR-TIME-01..04, BR-BID-01, BR-AUD-07 | 0:56 |
| [07-settlement.mp4](videos/flows/07-settlement.mp4) | Closing without anyone connected, winner panel, wallet debit and ledger, receipt, receipt link opened as a visitor (pseudonym only), auctioneer panel with total received | UC15, UC16, UC17, UC09, UC19 | BR-SETTLE-01..07, BR-WALLET-08, BR-PRIV-01, BR-PRIV-04, BR-TIME-05 | 1:13 |
| [08-audit.mp4](videos/flows/08-audit.mp4) | Public audit: INTACT with every entry, then direct SQL tampering of a bid amount and reload: TAMPERED with the first broken entry, in English and pt-BR | UC18, UC19 | BR-AUD-01..05, BR-PRIV-03, BR-QA-10 | 1:05 |
| [09-resilience.mp4](videos/flows/09-resilience.mp4) | External catalog DOWN: showcase, room, audit and receipt keep working; item search degrades with a message and recent items; a cached item is still published | UC20, UC06 | BR-EXT-01..04, BR-AUD-08, BR-LOT-01 | 1:04 |
| [10-security-rbac.mp4](videos/flows/10-security-rbac.mp4) | Invisible Turnstile (no widget, `ts_pass` cookie, `cf-turnstile-response` header on writes), visitor redirect with `?next=`, forbidden pages for the wrong role, cancel rules: no bids (confirm), with bids (disabled), bid arriving during the confirmation | UC27, UC03, UC08, UC23 | BR-SEC-01..05, BR-USER-03, BR-RBAC-06, BR-RBAC-07, BR-LOT-06..08, BR-LOT-11 | 1:40 |

`docs/delivery/videos/presentation.mp4` (if present) is the commercial video and is not produced by these specs.

## How the videos are produced

| Piece | Where |
|---|---|
| Specs (one per video) | `e2e/demo/NN-name.demo.spec.ts` |
| Caption helper (`step(page, en, pt?, { at, holdMs })`) | `e2e/demo/helpers.ts` |
| Shared kit: reset before each spec, clock/catalog restore, sign-in by cookies, clock jumps that keep the read pass valid, video saving | `e2e/demo/kit.ts` |
| Raw recordings (one webm per spec, git-ignored) | `docs/delivery/videos/webm/NN-name.webm` (Playwright's own `videos/raw` folder is wiped on every run) |
| Conversion to MP4 | `e2e/demo/render.sh` -> `docs/delivery/videos/flows/NN-name.mp4` |

### Record and render

```bash
# 1) record (starts API + web + database through the Playwright config; ~12 minutes for the ten specs)
npm run demo -w @leiloes/e2e                       # or one flow: npx playwright test --project=demo 05-bidding
# 2) convert to MP4 (H.264, yuv420p, faststart, crf 23); FFMPEG defaults to ffmpeg from the PATH
FFMPEG=/path/to/ffmpeg npm run demo:render -w @leiloes/e2e     # or: FFMPEG=... e2e/demo/render.sh 05-bidding
```

To record beside the regular test stack without disturbing it, use a private stack: `E2E_API_PORT=3211 E2E_WEB_PORT=5211 E2E_DB_NAME=leiloes_e2e_demo npm run demo -w @leiloes/e2e` (the database name must start with `leiloes_e2e`). A failed spec keeps its recording under `docs/delivery/videos/webm/failed/` so the failure can be watched.

Because the demos reset the database and move the server clock, never run them against the stack used by the regular suite at the same time.
