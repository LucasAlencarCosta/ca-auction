# Security: invisible Cloudflare Turnstile

Rules: BR-SEC-01..09, UC27, BR-QA-12. Code: `apps/api/src/domains/security`. Decision record: [ADR-007](adr/ADR-007-turnstile-write-token-read-pass.md).

Goal: every route (pages and operations, public and private) is protected against bots by an **invisible** Turnstile check that is always validated **on the server**. To keep the cost of a Cloudflare round trip off every read, the design has two credentials:

| | **Write token** | **Read pass** |
|---|---|---|
| Used for | `POST`, `PUT`, `PATCH`, `DELETE` | `GET` and the Socket.IO handshake |
| Carried in | header `cf-turnstile-response` | cookie `ts_pass` |
| Lifetime | single use; Cloudflare tokens expire after 5 minutes | 4 minutes (`RULES.TURNSTILE_PASS_TTL_MS`) |
| Verification | Cloudflare `siteverify` on **every** request, never cached | local: HMAC signature + expiry, **no** Cloudflare call |
| Obtained by | the web renders the invisible widget and takes a **new** token per write | `POST /api/turnstile/verify { token }` -> `204` + `Set-Cookie` |
| Renewal | after each use | before it expires (about every 4 minutes) and on `PASS_*` failures |

## 1. Request flow

```mermaid
flowchart TD
  R["Incoming request"] --> X{"Exempt?\nGET /api/health\nPOST /api/turnstile/verify\n/api/test/* when TEST_MODE=1"}
  X -- yes --> NEXT["AuthGuard and controller"]
  X -- no --> W{"Method is POST, PUT, PATCH or DELETE?"}
  W -- yes --> T{"Header cf-turnstile-response present?"}
  T -- no --> F1["403 TURNSTILE_FAILED reason TOKEN_MISSING"]
  T -- yes --> CF["Cloudflare siteverify\n(4 s timeout, form-urlencoded, secret server-side)"]
  CF -- "unreachable, timeout, 5xx, unreadable, internal-error" --> F2["403 reason VERIFICATION_UNAVAILABLE\n(fail closed)"]
  CF -- "success false, timeout-or-duplicate" --> F3["403 reason TOKEN_REUSED"]
  CF -- "success false, other" --> F4["403 reason TOKEN_INVALID"]
  CF -- "success true" --> NEXT
  W -- no --> P{"Cookie ts_pass valid?"}
  P -- missing --> F5["403 reason PASS_MISSING"]
  P -- "malformed or bad signature" --> F6["403 reason PASS_INVALID"]
  P -- expired --> F7["403 reason PASS_EXPIRED"]
  P -- valid --> NEXT
```

The guard (`TurnstileGuard`) is registered as a global `APP_GUARD` by `SecurityModule`, which `app.module.ts` imports **before** `AuthModule`, so Turnstile runs first: an unauthenticated bot never learns whether a route needs a session. The guard ignores non-HTTP contexts; the Socket.IO gateway checks the pass itself. `GET /api/time` is **not** exempt (it needs the read pass like any other read).

## 2. Issuing the read pass

```mermaid
sequenceDiagram
  autonumber
  participant W as Web (invisible widget)
  participant CF as Cloudflare
  participant API as POST /api/turnstile/verify
  participant S as SecurityService

  W->>CF: run invisible challenge (site key)
  CF-->>W: token
  W->>API: { "token": "..." }
  API->>S: assertToken(token, req.ip)
  S->>CF: siteverify(secret, token, remoteip)
  CF-->>S: success true
  S->>S: issuePass: exp = now + 4 min, cookie = exp.HMAC(JWT_SECRET, "turnstile-pass:" + exp)
  API-->>W: 204 + Set-Cookie ts_pass
  Note over W: later GETs and the socket handshake just carry the cookie
```

## 3. Write with a fresh token

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant CF as Cloudflare
  participant G as TurnstileGuard
  participant A as AuthGuard
  participant C as Controller

  W->>CF: new token (widget reset after each use)
  CF-->>W: token
  W->>G: POST /api/lots/:id/bids + header cf-turnstile-response + cookie session
  G->>CF: siteverify (every write)
  CF-->>G: success
  G->>A: continue
  A->>C: permission check passed
  C-->>W: 201
  Note over W: the used token is dead, reset the widget for the next write
```

## 4. Credentials on the wire

| Name | Kind | Value | Attributes |
|---|---|---|---|
| `cf-turnstile-response` | request header on writes (constant `TURNSTILE_HEADER`) | Cloudflare token, at most 2048 characters | none |
| `ts_pass` | cookie (`TURNSTILE_PASS_COOKIE`), set by `POST /turnstile/verify` | `<expiryEpochMs>.<base64url HMAC-SHA256>`; the HMAC key is `JWT_SECRET`, the signed text is `turnstile-pass:<expiryEpochMs>` | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=240`, `Secure` only when `COOKIE_SECURE=1` |
| `session` | cookie (`SESSION_COOKIE`), set by register/login | JWT `{ sub }`, signed with `JWT_SECRET`, 7 days | `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=604800`, `Secure` only when `COOKIE_SECURE=1` |

The pass is verified with `timingSafeEqual`; expiry is compared against `ClockService.now()` (so tests can expire it by advancing the clock). The secret key (`TURNSTILE_SECRET_KEY`) never leaves the server; the web only knows the site key.

## 5. Failure reasons

Every refusal is `403 TURNSTILE_FAILED` with the **same generic message** (BR-SEC-09) and a machine-readable `data.reason` the web uses to decide between "try again" and "refresh the pass":

```json
{ "code": "TURNSTILE_FAILED", "message": "We could not confirm you are human. Try again.", "data": { "reason": "TOKEN_REUSED" } }
```

| `data.reason` | Raised by | Meaning | Client action |
|---|---|---|---|
| `TOKEN_MISSING` | write without the header (or an empty one) | no token | get a new token, resend |
| `TOKEN_INVALID` | Cloudflare `success: false` (any code except the duplicate one), or a token longer than 2048 characters | token rejected | new token, resend |
| `TOKEN_REUSED` | Cloudflare error `timeout-or-duplicate` | token already used or expired (Cloudflare uses one code for both) | new token, resend |
| `PASS_MISSING` | read without `ts_pass` | never verified | call `POST /turnstile/verify`, retry |
| `PASS_INVALID` | read with a malformed or forged pass; also every socket handshake failure of the pass check | bad signature or format | same |
| `PASS_EXPIRED` | read after the pass TTL | expired | same (renewing restores access) |
| `VERIFICATION_UNAVAILABLE` | Cloudflare unreachable, timeout (4 s), HTTP non-2xx, unreadable body, or error code `internal-error` | Cloudflare is down: **fail closed** (BR-SEC-07) | show the notice, retry later |

`POST /api/turnstile/verify` additionally returns `400 VALIDATION_FAILED` if the body has no `token` (no Cloudflare call is made).

## 6. Fail-closed behavior

- A write needs a successful `siteverify` **now**. If Cloudflare cannot give a trustworthy answer, the write is refused with `VERIFICATION_UNAVAILABLE`; the system never "fails open".
- A new read pass cannot be issued while Cloudflare is down, so after the current passes expire all reads are refused too.
- Success is **never cached** (tokens are single use, BR-SEC-04). Failures are not cached either.
- Reads that already hold a valid, unexpired pass keep working while Cloudflare is down, because reads never call Cloudflare (test: "Cloudflare being down does not affect holders of a valid pass"). This is a deliberate trade-off to protect read availability, bounded by the 4-minute TTL, and it is a **partial deviation from the literal text of BR-SEC-07** ("all routes are refused").
- Note that `/api/health` is always open so load balancers can probe the process.

## 7. Cloudflare test keys (development, CI, E2E)

Use Cloudflare's published dummy keys (BR-SEC-08, BR-QA-12). No account is needed.

| Purpose | Key | Result |
|---|---|---|
| Site key, invisible, always passes | `1x00000000000000000000BB` | widget yields the dummy token `XXXX.DUMMY.TOKEN.XXXX` |
| Site key, invisible, always blocks | `2x00000000000000000000BB` | challenge fails, no token |
| Secret, validates | `1x0000000000000000000000000000000AA` | `success: true` |
| Secret, rejects | `2x0000000000000000000000000000000AA` | `success: false` |
| Secret, "already spent" | `3x0000000000000000000000000000000AA` | `success: false`, `timeout-or-duplicate` |

Because the always-passing secret accepts any non-empty token **without enforcing single use**, the rejected and duplicate paths are covered in two ways: Jest replaces `fetch` with a simulated Cloudflare that implements single-use tokens and every failure mode (`security/__tests__/turnstile.spec.ts`), and for a real stack start the API with `TURNSTILE_SECRET_KEY=2x...` or `3x...` and the web with the matching site key.

## 8. Environment variables

| Variable | Where | Default | Notes |
|---|---|---|---|
| `TURNSTILE_SECRET_KEY` | API | `1x0000000000000000000000000000000AA` | Production: real secret from the Cloudflare dashboard. Never sent to the web. |
| `TURNSTILE_ENFORCE` | API | `1` | `0` turns the guard off. **Unit tests of other domains only** (`apps/api/test/env.ts` sets `0` by default; Turnstile and realtime-handshake specs turn it back on). Never in production. |
| `TEST_MODE` | API | off | When `1`, `/api/test/*` are reachable and exempt from Turnstile. Never in production. |
| `COOKIE_SECURE` | API | off | `1` in HTTPS deployments (adds `Secure` to `session` and `ts_pass`). |
| `JWT_SECRET` | API | dev value | Also signs the read pass; rotating it invalidates sessions and passes. |
| `VITE_TURNSTILE_SITE_KEY` | web build/dev | n/a | Site key. The E2E config passes it to Vite (`1x00000000000000000000BB`). `apps/api/.env.example` documents it as `TURNSTILE_SITE_KEY`; the web reads the `VITE_` form. |

### Local development

```bash
# apps/api/.env (copy from .env.example): test keys already present
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
TURNSTILE_ENFORCE=1      # keep it on to see the real behavior
npm run dev:api          # :3001
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000BB npm run dev:web   # :5173
```

Manual check with curl (the dummy token only works with the always-pass secret):

```bash
# 1) a read without a pass is refused
curl -i http://localhost:3001/api/time
# 2) get a pass (-c saves the cookie jar)
curl -i -c jar.txt -H 'content-type: application/json' -d '{"token":"XXXX.DUMMY.TOKEN.XXXX"}' http://localhost:3001/api/turnstile/verify
# 3) the read works with the jar
curl -i -b jar.txt http://localhost:3001/api/time
# 4) a write needs the header (and a pass is NOT enough)
curl -i -b jar.txt -X POST -H 'content-type: application/json' -d '{"email":"a@b.co","password":"x"}' http://localhost:3001/api/auth/login
curl -i -b jar.txt -X POST -H 'cf-turnstile-response: XXXX.DUMMY.TOKEN.XXXX' -H 'content-type: application/json' -d '{"email":"a@b.co","password":"x"}' http://localhost:3001/api/auth/login
```

### E2E

`e2e/playwright.config.ts` starts the API with `TEST_MODE=1`, `TURNSTILE_ENFORCE=1`, `TURNSTILE_SECRET_KEY=1x...AA`, `COOKIE_SECURE=0` against `leiloes_e2e`, and Vite with `VITE_TURNSTILE_SITE_KEY=1x...BB`. Turnstile is therefore **really enforced** in E2E, with Cloudflare's test infrastructure. The test `ApiClient` (`e2e/support/api.ts`) sends the dummy token on every write and obtains/renews the read pass through `POST /turnstile/verify` on demand (it retries once after a `TURNSTILE_FAILED` on a read). `/api/test/*` calls from the fixtures need no token.

## 9. Threat notes and limits

| Topic | Notes |
|---|---|
| **CSRF** | Sessions use `SameSite=Lax` cookies and the API enables no CORS. State-changing requests also need the custom header `cf-turnstile-response` carrying a fresh token, which a cross-site form cannot produce. |
| **Pass is a bearer cookie** | It is not bound to IP, user agent or account: whoever holds the cookie can read for up to 4 minutes. It limits challenge-solving cost, not abuse by an already-verified client. Mitigations if needed: bind to a hash of IP/UA, shorten the TTL. |
| **Writes are expensive for bots** | A fresh token per write forces one challenge solve per write; tokens are verified before authentication, so unauthenticated write floods are bounded by Cloudflare's checks, not by the app. |
| **Per-write latency** | Every write adds a Cloudflare round trip (timeout 4 s) before the bid transaction starts; the call is outside the database transaction and does not hold locks. |
| **Fail-open switches** | `TURNSTILE_ENFORCE=0` and `TEST_MODE=1` weaken protection by design (testing). There is no automatic guard against setting them in production; keep them out of production environment definitions. |
| **Client IP** | The API forwards `req.ip` as `remoteip`. Behind a reverse proxy configure Express `trust proxy`, otherwise Cloudflare sees the proxy address (not set in `main.ts` today). |
| **Message hygiene** | The human message is generic; `data.reason` is a short machine reason. It tells a client what to refresh, not why Cloudflare rejected a token. |
| **Secret reuse** | The pass HMAC uses `JWT_SECRET` with a distinct text prefix (`turnstile-pass:`) so a pass can never be a valid session JWT and vice versa. A dedicated secret would allow independent rotation. |
| **Static web shell** | In the single-container deployment (`serveWebApp` in `main.ts`) the built HTML/JS/CSS are served by Express middleware **before** Nest's global guards, so the page shell itself is not behind Turnstile; every `/api` route and the socket are. BR-SEC-01 says "pages and operations"; in practice the shell contains no data and the app shows its failure screen when the API refuses, so protection of data and actions is complete, but a literal reading of "pages" is not met by the static files. |
| **Socket after expiry** | Open sockets are not re-checked after the handshake (see [realtime.md](realtime.md)); a stolen pass cannot open new sockets after 4 minutes. |

## 10. Tests

`security/__tests__/turnstile.spec.ts` (29 tests, simulated Cloudflare): verify endpoint (cookie attributes, `Secure`, server-side siteverify with a timeout, rejection, reuse, no caching, missing token), reads (no pass, reuse of the pass without Cloudflare calls, expiry and renewal, tampered pass, pass does not authorize writes, Cloudflare down does not affect valid passes), writes (header missing, valid, invalid, reused, per-request verification, PUT/PATCH/DELETE, fail closed, empty/oversized header), exemptions (health, method-specific, `/api/test/*` only in TEST_MODE, WebSocket ignored, `TURNSTILE_ENFORCE=0`), guard order (Turnstile before Auth) and the handshake helpers. Realtime handshake behavior is in `realtime/__tests__/realtime.spec.ts`. The web-side behavior (widget invisible, renewal, failure screen) is covered by E2E UC27 once the web app lands.
