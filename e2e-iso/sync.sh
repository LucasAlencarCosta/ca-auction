#!/bin/bash
# Temp isolation harness: copies e2e/ (support + my test dirs) to e2e-iso with other ports/db. DELETE when done.
set -e
cd "$(dirname "$0")/.."
rsync -a --delete e2e/support/ e2e-iso/support/
rsync -a e2e/playwright.config.ts e2e/tsconfig.json e2e-iso/
mkdir -p e2e-iso/tests
for d in wallet settlement audit evaluator; do rsync -a --delete e2e/tests/$d/ e2e-iso/tests/$d/ 2>/dev/null || true; done
sed -i '' -e 's/API_PORT = 3201/API_PORT = 3261/' -e 's/WEB_PORT = 5201/WEB_PORT = 5261/' -e "s/'leiloes_e2e'/'leiloes_e2e_iso'/" e2e-iso/support/env.ts
sed -i '' -e "s/leiloes_e2e'/leiloes_e2e_iso'/g" -e 's/only leiloes_e2e/only leiloes_e2e_iso/' e2e-iso/support/prepare-db.cjs
sed -i '' -e "s/leiloes-e2e-gate/leiloes-e2e-gate-iso/" e2e-iso/support/gate.ts
sed -i '' -e "s#e2e/support/prepare-db.cjs#e2e-iso/support/prepare-db.cjs#" e2e-iso/playwright.config.ts
sed -i '' 's#npm run build:shared \&\& npm run build -w @leiloes/api \&\& ##' e2e-iso/playwright.config.ts
