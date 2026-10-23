#!/bin/bash
cd "$(dirname "$0")/.."
PORT=3261 TEST_MODE=1 DATABASE_URL=postgresql://lucascosta@localhost:5432/leiloes_e2e_iso TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA TURNSTILE_ENFORCE=1 COOKIE_SECURE=0 nohup node apps/api/dist/main.js > /tmp/iso-api.log 2>&1 &
echo $! > /tmp/iso-api.pid
cd apps/web
VITE_API_TARGET=http://localhost:3261 VITE_TURNSTILE_SITE_KEY=1x00000000000000000000BB nohup npx vite --port 5261 --strictPort > /tmp/iso-web.log 2>&1 &
echo $! > /tmp/iso-web.pid
