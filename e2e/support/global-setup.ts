import { API_URL } from './env';
import { resetGate } from './gate';

/**
 * Runs after the web servers are up (the API command already recreated the database and applied migrations):
 * wipes and reseeds through /api/test/reset, so every run starts from a known state, and clears the lock state.
 */
export default async function globalSetup() {
  resetGate();
  const res = await fetch(`${API_URL}/api/test/reset`, { method: 'POST' });
  if (res.status !== 204) throw new Error(`POST /api/test/reset -> ${res.status} (is the API running with TEST_MODE=1?)`);
  await fetch(`${API_URL}/api/test/clock`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reset: true }) });
}
