// Drops and recreates the E2E database and applies the migrations. Run BEFORE the API boots
// (the API webServer command calls it). Refuses to touch any database other than leiloes_e2e_lots.
const { Client } = require('pg');
const { execSync } = require('node:child_process');
const path = require('node:path');

async function main() {
  const url = new URL(process.env.DATABASE_URL || 'postgresql://lucascosta@localhost:5432/leiloes_e2e_lots');
  const name = url.pathname.slice(1);
  if (name !== 'leiloes_e2e_lots') throw new Error(`prepare-db: refusing to drop database "${name}" (only leiloes_e2e_lots)`);
  const admin = new URL(url.toString());
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${name}`);
  await client.end();
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    cwd: path.resolve(__dirname, '..', '..', 'apps', 'api'),
    env: { ...process.env, DATABASE_URL: url.toString() },
  });
  console.log(`[e2e] database ${name} ready`);
}
main().catch((e) => { console.error(e); process.exit(1); });
