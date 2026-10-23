import path from 'node:path';

/** Single source of truth for the E2E environment (ports, database, Turnstile test keys). */
export const API_PORT = 3291;
export const WEB_PORT = 5291;
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_URL = `http://localhost:${WEB_PORT}`;

export const DB_ADMIN_URL = process.env.E2E_DB_ADMIN_URL ?? 'postgresql://lucascosta@localhost:5432';
export const DB_NAME = 'leiloes_e2e_mine';
export const DATABASE_URL = `${DB_ADMIN_URL}/${DB_NAME}`;

/** Cloudflare test keys (BR-SEC-08, BR-QA-12): the secret always validates, the site key always passes. */
export const TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';
export const TURNSTILE_SITE_KEY = '1x00000000000000000000BB';
/** Dummy token accepted by the Cloudflare test secret above. */
export const TURNSTILE_TEST_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

export const DEFAULT_PASSWORD = 'secure-pass-1';
export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const VIDEOS_RAW_DIR = path.join(REPO_ROOT, 'docs', 'delivery', 'videos', 'raw');
