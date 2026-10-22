// Recreates leiloes_template (the template database used by tests) and applies the migrations.
const { execSync } = require('child_process');
const base = process.env.TEST_DB_ADMIN_URL || 'postgresql://lucascosta@localhost:5432';
const run = (c, env = {}) => execSync(c, { stdio: 'inherit', env: { ...process.env, ...env }, cwd: __dirname + '/../apps/api' });
run(`psql "${base}/postgres" -c 'DROP DATABASE IF EXISTS leiloes_template WITH (FORCE)'`);
run(`psql "${base}/postgres" -c 'CREATE DATABASE leiloes_template'`);
run('npx prisma migrate deploy', { DATABASE_URL: `${base}/leiloes_template` });
