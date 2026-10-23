# Deploy

One container serves everything: the NestJS API (`/api`), the Socket.IO endpoint (`/socket.io`) and the built web app (static files with an SPA fallback). The only external requirement is a PostgreSQL 16 database. This guide works on any container host (Render, Fly.io, Railway, a VPS with Docker...). Nothing here has been deployed yet: the public URL is a placeholder in the README until someone runs these steps.

## 1. Artifacts

| File | Purpose |
|---|---|
| `Dockerfile` | Multi-stage build: installs the workspaces, builds `packages/shared` (tsup), `apps/api` (tsc) and `apps/web` (tsc + Vite); the runtime stage copies the result, runs `prisma migrate deploy` and starts `node dist/main.js`. |
| `docker-compose.yml` | Local/demo stack: `postgres:16` + the app, health checks, `SEED_ON_BOOT=1` by default. |
| `.env.example` | Every environment variable, documented. |
| `.dockerignore` | Keeps `node_modules`, `dist`, secrets, `docs`, `design` and `e2e` out of the build context. |

How the app finds the web build: `WEB_DIST` (the image sets `/app/apps/web/dist`). When that folder contains `index.html`, `main.ts` serves it and answers every other `GET` that is not `/api/*`, `/assets/*` or `/socket.io/*` with `index.html` (client-side routing). Without the folder (local API-only development) nothing is served.

## 2. Environment variables

**Production guard (`assertSafeConfig()` in `apps/api/src/config.ts`, called first thing by `bootstrap()`).** When `NODE_ENV=production` (the Docker image sets it) the API throws at startup, before opening the port, and lists every problem, if any of these holds: `TEST_MODE=1`; `JWT_SECRET`, `AUDIT_SECRET` or `PSEUDONYM_SECRET` unset, empty or equal to the development default (`dev-*-secret-change-me`); `TURNSTILE_ENFORCE=0`. Outside production nothing is checked, so local development and the test suites keep their defaults. `docker-compose.yml` therefore has no default for the three secrets: `docker compose up` stops with `required variable JWT_SECRET is missing a value` until they are in `.env`. Unit tests: `apps/api/src/__tests__/config.spec.ts`.

| Variable | Required | Where | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | runtime | `postgresql://user:password@host:5432/dbname`. Append `?sslmode=require` when the provider demands TLS. |
| `PORT` | host-defined | runtime | Port the app listens on. The image defaults to 3000; Render/Railway inject their own. |
| `JWT_SECRET` | yes | runtime | Signs the session cookie and the Turnstile read pass. `openssl rand -hex 32`. |
| `AUDIT_SECRET` | yes | runtime | HMAC key of the audit chain. Generate once and **never change or lose it**: with another secret every lot with history reports `TAMPERED`. |
| `PSEUDONYM_SECRET` | yes | runtime | Key of the bidder pseudonyms. Changing it renames every pseudonym. |
| `TURNSTILE_SECRET_KEY` | yes | runtime | Secret of your Cloudflare Turnstile widget (server only). Defaults to the Cloudflare test secret (always validates), which defeats the purpose in production. |
| `VITE_TURNSTILE_SITE_KEY` | yes | **build time** | Site key of the same widget. Vite inlines it into the JavaScript while the image is built; changing it requires a rebuild (see below). |
| `COOKIE_SECURE` | yes (`1`) | runtime | `1` behind HTTPS (marks cookies `Secure`). With `0` on an HTTPS site the cookies still work, with `1` on plain HTTP they are dropped by the browser. |
| `TEST_MODE` | no | runtime | Must be `0` (or unset) in any public deployment: `1` exposes `/api/test/*` (reset, clock). Refused at startup when `NODE_ENV=production`. |
| `SETTLEMENT_TICKER` | no | runtime | Default `1`: lots are opened and closed on time by a job that runs every second and at boot. Keep `1`. |
| `WEB_DIST` | no | runtime | Defaults to the built web app of the image. |
| `SEED_ON_BOOT` | no | runtime | `1` loads the demo scenario when the database has no demo users (see section 6). |

`TURNSTILE_SITE_KEY` in `.env.example` is informational only: the API does not read it.

### The Vite site key is a build-time variable

Vite replaces `import.meta.env.VITE_TURNSTILE_SITE_KEY` with the literal value during `vite build`. In the Docker build it is the build argument `VITE_TURNSTILE_SITE_KEY` (default: Cloudflare's always-passing test key). Consequences:

- Setting it only as a runtime variable of the container has **no effect**; the host must pass it as a build argument.
- Changing the key (or the domain/widget) means rebuilding the image and redeploying.
- The key is public by design (it is visible in the browser). The secret key never goes into a build argument.

Hosts differ in how they pass build arguments:

- Docker / Compose: `docker build --build-arg VITE_TURNSTILE_SITE_KEY=0x4AAAA... .` or in `docker-compose.yml` (`build.args`, read from `.env`).
- Render (Docker runtime): environment variables of the service are available to the Docker build as build arguments for each `ARG` declared in the Dockerfile; add `VITE_TURNSTILE_SITE_KEY` as an environment variable.
- Fly.io: `[build.args] VITE_TURNSTILE_SITE_KEY = "0x4AAAA..."` in `fly.toml` (it is not a secret) or `fly deploy --build-arg VITE_TURNSTILE_SITE_KEY=...`.
- Railway: variables are passed to the Dockerfile build for each declared `ARG`.

If a host cannot pass build arguments, edit the default of the `ARG` line in the `Dockerfile` (the key is public).

## 3. Cloudflare Turnstile (invisible widget)

Every route is protected by Turnstile (BR-SEC-01), so the site does not work without a valid widget. Free account is enough.

1. Cloudflare dashboard -> **Turnstile** -> **Add widget** (or **Add site**).
2. **Widget name**: `Casa Aurea Leiloes` (anything).
3. **Hostname management** -> **Add hostnames**: the exact domain of the deployment, without scheme (for example `casa-aurea.onrender.com` or `leiloes.example.com`). Add `localhost` too if you want to test the real keys locally.
4. **Widget mode**: choose **Invisible** (no checkbox and no challenge shown; BR-SEC-02).
5. **Pre-clearance**: leave it off.
6. Create. Copy the **Site Key** into `VITE_TURNSTILE_SITE_KEY` (build time) and the **Secret Key** into `TURNSTILE_SECRET_KEY` (runtime, host secret store).
7. After changing the hostname list or the keys: rebuild (site key) and restart (secret key).

For development and automated tests use Cloudflare's published test keys. Site keys: `1x00000000000000000000BB` always passes (invisible), `2x00000000000000000000BB` always fails. Secret keys: `1x0000000000000000000000000000000AA` always validates, `2x0000000000000000000000000000000AA` always rejects, `3x0000000000000000000000000000000AA` answers "token already used".

## 4. Step by step (generic container host)

1. **Database**: create a PostgreSQL 16 instance (managed add-on of the host, Neon, Supabase, RDS...). Create a database (for example `leiloes`) and note the connection string. The user needs to create tables (migrations run at start).
2. **Secrets**: generate three random values.
   ```bash
   openssl rand -hex 32   # JWT_SECRET
   openssl rand -hex 32   # AUDIT_SECRET  (store it in a password manager: it is permanent)
   openssl rand -hex 32   # PSEUDONYM_SECRET
   ```
3. **Turnstile**: create the widget (section 3) and keep both keys.
4. **Create the service** from the repository, runtime **Docker** (Dockerfile at the repository root, build context = repository root).
5. **Set variables**: all rows marked "yes" in section 2, `COOKIE_SECURE=1`, `TEST_MODE=0`, and for the first demo `SEED_ON_BOOT=1`. Pass `VITE_TURNSTILE_SITE_KEY` as a build argument.
6. **Health check**: HTTP `GET /api/health` -> `200 {"ok":true}`. It is public and skips Turnstile. Initial delay of 30-40 s covers the migrations.
7. **Port**: the app listens on `$PORT`. If the host does not inject it, set `PORT` to the port the host expects (the image exposes 3000).
8. **Deploy**, wait until the health check is green and open the public URL.
9. **Smoke test**: the showcase loads with lots, sign in as `bidder1@demo.test` / `Demo@12345`, place a bid, open the audit page of the lot. Check the browser network tab: no `403 TURNSTILE_FAILED`. If everything fails with `TURNSTILE_FAILED`, the hostname is missing from the widget or the site/secret keys do not belong to the same widget.
10. **WebSockets**: Socket.IO uses WebSocket with HTTP long-polling as fallback; Render, Fly and Railway support both. Behind your own reverse proxy, forward the `Upgrade` and `Connection` headers for `/socket.io/`.
11. **One instance**: run a single replica. The settlement job and the Turnstile/catalog caches live in the process; several replicas would not break the data (the database serializes bids with row locks and the settlement is idempotent) but live events only reach clients connected to the same instance.

### Render quick path

New -> **PostgreSQL** (copy the *Internal Database URL*) -> New -> **Web Service** -> repository -> Language **Docker** -> instance type with 512 MB or more -> Environment: the variables above (`DATABASE_URL` = internal URL) -> Advanced -> **Health Check Path** `/api/health`. Pushes to the branch redeploy automatically.

### Fly.io quick path

```bash
fly launch --no-deploy --dockerfile Dockerfile      # answer: no database now; edit fly.toml internal_port = 3000 and add [http_service.checks] path /api/health
fly postgres create                                 # or use an external PostgreSQL and set DATABASE_URL
fly secrets set JWT_SECRET=... AUDIT_SECRET=... PSEUDONYM_SECRET=... TURNSTILE_SECRET_KEY=... DATABASE_URL=...
fly deploy --build-arg VITE_TURNSTILE_SITE_KEY=... 
```
Set `COOKIE_SECURE=1`, `SEED_ON_BOOT=1` and `PORT=3000` under `[env]` in `fly.toml`.

### Docker Compose on a VPS

```bash
cp .env.example .env          # REPLACE the three secrets (openssl rand -hex 32; the dev defaults are refused), set COOKIE_SECURE=1, VITE_TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY
docker compose up -d --build
```
Put a TLS-terminating reverse proxy (Caddy, Nginx, Traefik) in front of port 3000 (`APP_PORT`).

## 5. Migrations

The container runs `prisma migrate deploy` before every start. It applies only migrations that are not recorded yet and is safe to repeat. Migrations are forward-only: schema changes ship as new migration folders (`npx prisma migrate dev --create-only --name x`), never by editing an existing one.

## 6. Seeding the demo data

- **First boot**: `SEED_ON_BOOT=1` runs the scenario once the app is up, only if the demo auctioneer does not exist. If seeding fails the app keeps running and logs the error.
- **Manually** (shell of the running container or a one-off job): `cd /app/apps/api && node dist/seed/run.js`. From a checkout: `npm run db:seed -w @leiloes/api`. The output lists the demo users, the receipt code and the lot ids; a second run writes nothing.
- **The seed is signed with `AUDIT_SECRET`**: seeded lots are INTACT only while the app uses the same secret.
- **Times are relative to the moment of seeding**: the lot "ending in ~3 h" is a normal lot and closes by itself, the one "ending in ~20 min" closes soon after. Re-seed right before an evaluation (below).

Start over (destroys all data):

```sql
TRUNCATE "User", "Role", "Permission", "RolePermission", wallets, wallet_entries, catalog_item_cache, lots, bids, audit_entries, receipts RESTART IDENTITY CASCADE;
```
then restart the service with `SEED_ON_BOOT=1` (roles and permissions are recreated at boot, then the scenario). Do not enable `TEST_MODE` just to get `POST /api/test/reset`.

## 7. Operations

- **Logs**: stdout (Nest logger). Closing errors are logged as `Failed to close lot ...` and retried every second.
- **Backups**: `pg_dump "$DATABASE_URL" > backup.sql` before each deploy that includes a migration. Keep `AUDIT_SECRET` with the backup: a restored database is only verifiable with the original secret.
- **Time**: the server clock is the system clock (`ClockService` without test mode). Make sure the host's NTP is healthy; countdowns in the browser follow the server clock offset.

## 8. Rollback

1. Redeploy the previous image/commit with your host (Render: **Rollback** on the deploy list; Fly: `fly releases` then `fly deploy --image <previous image>`; Railway: redeploy a previous deployment).
2. Migrations are not reverted automatically. A release that added a migration should be backward compatible (add columns/tables, do not drop or rename in the same release), so the previous code keeps working on the newer schema. If a migration must be undone, restore the `pg_dump` taken before that deploy (data written since then is lost) and redeploy the previous version.
3. Never rotate `AUDIT_SECRET` as part of a rollback.
4. Verify: `GET /api/health`, the showcase, and the audit page of the sold demo lot (`INTACT`).
