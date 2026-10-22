# ADR-007: Turnstile with a write token and a read pass

- Status: Accepted
- Date: 2026-10-22

## Context

Every route, public or private, must be protected by an invisible Cloudflare Turnstile verification validated on the server (BR-SEC-01..03). A Turnstile token is single use and valid for 5 minutes (BR-SEC-04). Pages poll frequently (every 5-10 s) and open sockets; requiring a fresh token and a Cloudflare round trip for each read would make the app slow, expensive and fragile, and tokens cannot be reused. When Cloudflare is down the system must fail closed (BR-SEC-07). Dev and E2E must work with Cloudflare's test keys (BR-SEC-08, BR-QA-12).

## Decision

Two credentials, enforced by one global guard registered **before** authentication:

- **Writes** (`POST/PUT/PATCH/DELETE`): a **fresh token** in the header `cf-turnstile-response`, verified at Cloudflare's `siteverify` on **every** request. Success is never cached.
- **Reads** (`GET`) and the **Socket.IO handshake**: a **read pass**, cookie `ts_pass` = `expiryMs.HMAC-SHA256(JWT_SECRET, "turnstile-pass:" + expiryMs)`, httpOnly, `SameSite=Lax`, 4-minute TTL, issued by `POST /api/turnstile/verify` after a successful token check. Verified locally (signature and expiry), no Cloudflare call.
- Exemptions: `GET /api/health`, `POST /api/turnstile/verify`, and `/api/test/*` only when `TEST_MODE=1`.
- Failures are `403 TURNSTILE_FAILED` with the same generic message and a machine `data.reason`.
- If Cloudflare cannot answer (network, timeout 4 s, 5xx, unreadable body, `internal-error`), verification fails closed with `VERIFICATION_UNAVAILABLE`.

## Consequences

Positive:

- Writes (the sensitive operations) get strict per-action bot checks; reads and sockets stay fast and cheap.
- Stateless: the pass is a signed cookie, so it works across instances sharing the secret, with no session store.
- The guard runs before auth, so bots learn nothing about which routes need a session; it doubles as CSRF defense (custom header with a fresh token).
- Testable end to end with Cloudflare's dummy keys and a simulated Cloudflare in Jest.

Negative:

- The pass is a bearer cookie not bound to IP/user agent/account; it caps challenge-solving cost rather than preventing abuse by an already-verified client for up to 4 minutes.
- Reads with a still-valid pass continue to work while Cloudflare is down (a deliberate partial deviation from the literal "all routes refused" of BR-SEC-07, bounded by the TTL).
- Every write adds a Cloudflare round trip (outside any database transaction).
- The pass shares `JWT_SECRET`, so rotating it invalidates both sessions and passes.
- `TURNSTILE_ENFORCE=0` and `TEST_MODE=1` weaken protection by design for tests; nothing prevents setting them in production except discipline.

## Alternatives considered

- **Token on every request (reads included):** strict, but tokens are single use, so polling would need a new challenge per poll. Rejected.
- **Server-side session flag after one verification (no expiry per read):** weaker, and the requirement asks for periodic renewal.
- **Verify once per session and trust forever:** no protection against a bot reusing a human's session.
- **Rate limiting or a WAF only:** does not satisfy BR-SEC-01..03.
- **Pass stored server-side (Redis/DB):** allows revocation and binding but adds state that the signed cookie avoids.
