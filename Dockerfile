# syntax=docker/dockerfile:1
# One image, one process: the NestJS API also serves the built web app (static files + SPA fallback) and the Socket.IO endpoint.
# Build:  docker build -t casa-aurea-leiloes --build-arg VITE_TURNSTILE_SITE_KEY=<your site key> .
# Run:    docker run -p 3000:3000 --env-file .env casa-aurea-leiloes   (needs DATABASE_URL pointing to a PostgreSQL 16)

ARG NODE_VERSION=22

# ---------------------------------------------------------------- build stage: shared contract + API + web
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
# openssl: needed by Prisma's query engine.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Dependencies first (cached while only the sources change). e2e/package.json must exist so the lockfile matches the workspaces,
# but Playwright and the other e2e dependencies are not installed.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY e2e/package.json e2e/
RUN npm ci --workspace=@leiloes/shared --workspace=@leiloes/api --workspace=@leiloes/web

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps

# The Cloudflare Turnstile SITE key is public and is baked into the web bundle at build time (Vite reads it while building).
# Changing it requires rebuilding the image. The SECRET key is a runtime variable of the container, never a build argument.
ARG VITE_TURNSTILE_SITE_KEY=1x00000000000000000000BB
ENV VITE_TURNSTILE_SITE_KEY=${VITE_TURNSTILE_SITE_KEY}

# Prisma client, then shared (tsup) -> api (tsc) -> web (tsc + vite build).
RUN npx prisma generate --schema apps/api/prisma/schema.prisma && npm run build

# ---------------------------------------------------------------- runtime stage
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST=/app/apps/web/dist

# node_modules is copied whole (not pruned): the Prisma CLI (a devDependency) is needed at start to run `prisma migrate deploy`,
# and the generated Prisma client lives inside it. Workspace symlinks (@leiloes/*) resolve because the folders below keep their paths.
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/apps/api ./apps/api
COPY --from=build /app/apps/web/dist ./apps/web/dist

USER node
WORKDIR /app/apps/api
EXPOSE 3000

# GET /api/health is public (no Turnstile) and answers {"ok":true}.
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Apply pending migrations (idempotent), then start. SEED_ON_BOOT=1 loads the demo scenario when the database is empty.
CMD ["sh", "-c", "npx --no-install prisma migrate deploy && exec node dist/main.js"]
