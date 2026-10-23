# Presentation video

`docs/delivery/videos/presentation.mp4`: a voiceless, commercial-style film of the whole system (3:33, 1920x1080, 30 fps, H.264 yuv420p, BT.709, faststart, about 30 MB, no audio). Text overlays carry the story.

It is produced by a script, not edited by hand: the real stack is driven by Playwright, every scene is captured as its own clip, and ffmpeg stitches the clips with crossfades. Re-rendering after a UI change takes about 6 minutes.

## Storyboard

| Time | Scene (clip) | What happens |
|---|---|---|
| 0:00 | `00-intro` | Animated title card: "Casa Áurea, online auctions for collectibles", floating cards, tech chips (TypeScript, NestJS, React + Vite, PostgreSQL + Prisma, Socket.IO, Turnstile, Playwright, i18next) |
| 0:04 | `01-showcase` | Visitor on the public home: featured lot, live / scheduled / ended sections, smooth scroll, countdowns; then the Auctions page and its Scheduled / Ended / Live tabs |
| 0:27 | `02-signup-wallet` | Sign up as a bidder (typed form), simulated deposit of R$ 5,000: the Total and Available cards animate, ledger gets the deposit row |
| 0:54 | `03-live-room` | Live lot room (price box, timer, history). Bid, get outbid in realtime by a rival (driven through the API), win it back, then the anti-sniping moment: the test clock jumps to the last 100 s, a late bid shows the "+2 min" extension badge, bid again |
| 1:36 | `04-auctioneer` | Auctioneer panel with stats; Scryfall search typed live (`bayou set:vma`), choose the card, conditions (starting bid, increment, scheduled start), review, publish, scheduled lot listed |
| 2:05 | `05-settlement` | Timer reaches zero, the closer runs, "You won this lot!" panel appears by itself, receipt page with its unguessable code, "Copy link" |
| 2:31 | `06-audit` | Public audit page: INTACT seal and every entry verified; caption explains the HMAC hash chain; a terminal card types the `UPDATE bids ...` that edits a bid straight in PostgreSQL (done for real with the `TestDb` helper); reload shows TAMPERED, "break starts here" on entry #3 and every later entry flagged |
| 2:58 | `07-language-theme` | One sweep on the home and a room: EN to PT-BR, light to dark, scroll, back to EN |
| 3:19 | `08-montage` | Quality montage: Domain-oriented NestJS + React, Realtime sockets, Invisible Turnstile, RBAC as data, 383 Playwright E2E tests, Jest + SWC and Vitest, Bilingual UI |
| 3:28 | `09-outro` | Outro card with the repository and live-demo placeholders (`github.com/<your-user>/casa-aurea-auctions`, `https://TODO-your-deploy-url`) and the docs folders |

Scenes 01, 02, 03, 04, 06 and 07 are lightly time-lapsed in the render (x1.08 to x1.25) to keep the film tight; the settlement scene is real time.

## How it is made

Code lives in `e2e/promo/`:

| File | Role |
|---|---|
| `presentation.promo.spec.ts` | The whole choreography (one Playwright test, project `promo`). Sets the stage, then records the scenes in order |
| `lib/overlay.ts` | Browser-side props injected in every page: SVG arrow cursor that glides along an eased curve and ripples on click, eased smooth scrolling, gold lower-third captions with fade, pulsing gold ring, typed "terminal" card, dark curtain to hide loading skeletons |
| `lib/stage.ts` | Node-side helpers: `click`, `type`, `hover`, `scrollBy/To/ToEl`, `caption/say`, `ring`, `settle` (waits for fonts and images) |
| `lib/recorder.ts` | High quality capture: Chrome DevTools `Page.startScreencast` (JPEG q92 frames with timestamps), re-timed to a constant 30 fps near-lossless H.264 clip per scene. Used instead of Playwright's `recordVideo` (VP8 at about 1 Mbit/s blurs text) |
| `cards/cards.html` | Animated HTML for the intro, montage and outro cards (CSS animations, started by `__go()`, recorded like any other scene) |
| `render.mjs` | Stitches the clips: `xfade` crossfades (`fade`, `fadeblack`), per-scene speed, fade in/out, BT.709 tagging, writes `presentation.mp4` and prints the timeline |

Resolution: viewport 1280x720 with `deviceScaleFactor` 1.5, captured as 1920x1080 frames (crisp text, and the UI is large enough to read in a video).

What is real and what is staged:
- Real: the whole web app, the NestJS API, PostgreSQL, Socket.IO, Turnstile (Cloudflare test keys), Scryfall search and images, the sign-up and deposit, the bids typed by the bidder, the settlement and the receipt, the HMAC verification and the tampered result.
- Driven by test helpers (the same ones the E2E suite uses): the rival bidder (API), the server clock jump for anti-sniping and for the closing (`/api/test/clock`, `/api/test/run-closer`), and the database edit (`TestDb.changeBidAmount`). Captions say so where it matters ("The test clock jumps to the final minutes for this demo").

## Re-render

The film needs its own stack so it never touches the E2E stack (3201/5201). Prerequisites: Node 22, PostgreSQL on `localhost:5432`, network access (Scryfall API and images, Google Fonts, Cloudflare Turnstile), and an ffmpeg binary (set `FFMPEG`, any build with libx264 and `xfade`, for example the `ffmpeg-static` package).

```bash
export E2E_API_PORT=3221 E2E_WEB_PORT=5221 E2E_DB_NAME=leiloes_e2e_promo
export FFMPEG=/path/to/ffmpeg

# 1. build, create the database, start API and web (manually, so they stay stable while filming)
npm run build:shared && npm run build -w @leiloes/api
DATABASE_URL=postgresql://lucascosta@localhost:5432/leiloes_e2e_promo node e2e/support/prepare-db.cjs
PORT=3221 TEST_MODE=1 TURNSTILE_ENFORCE=1 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA COOKIE_SECURE=0 \
  DATABASE_URL=postgresql://lucascosta@localhost:5432/leiloes_e2e_promo node apps/api/dist/main.js &
cd apps/web && VITE_API_TARGET=http://localhost:3221 VITE_TURNSTILE_SITE_KEY=1x00000000000000000000BB npx vite --port 5221 --strictPort &
#    (if other people edit apps/web while you film, serve a production build instead:
#     vite build --outDir /tmp/promo-web, then `vite preview --outDir /tmp/promo-web --port 5221 --strictPort`)

# 2. record the scenes (about 5 minutes) -> e2e/promo/.work/scenes/*.mp4 (git-ignored)
npm run promo -w @leiloes/e2e

# 3. stitch -> docs/delivery/videos/presentation.mp4 (about 1 minute); PROMO_CRF=22 gives about 30 MB
npm run promo:render -w @leiloes/e2e
```

Stop both servers afterwards. `POST /api/test/reset` (called by the test) wipes and reseeds the promo database, so every take starts from the same demo data. Without the server running, `npx playwright test --project=promo` starts the stack through `playwright.config.ts` (reuses it if it is already up).

Tuning knobs: scene order, transitions and speed factors are in `render.mjs`; captions, holds and typing speed are in `presentation.promo.spec.ts`. Re-render a subset with `PROMO_ONLY=00-intro,01-showcase`.

## Caveats

- Needs internet: Scryfall (images and the live search of scene 04), Google Fonts and Cloudflare. If images fail the cards show the fallback art.
- Scene 04 searches `bayou set:vma` in the real Scryfall API; if the API is down the scene fails (the test waits 25 s for the result).
- Times on screen come from the recording machine (time zone and clock), so the dates in the video differ per take.
- The repository and deploy links in the outro are placeholders; edit `cards/cards.html` once they exist and re-run steps 2 and 3. `PROMO_ONLY` only filters which existing clips are stitched; recording always runs every scene.
- Intermediate files (`e2e/promo/.work/`) are git-ignored; only `presentation.mp4` is delivered.
