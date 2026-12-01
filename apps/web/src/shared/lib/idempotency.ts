/**
 * Fresh idempotency key for one submission attempt (BR-BID-09, BR-WALLET-02): 8-80 characters, unique per call.
 * `prefix` only labels the fallback used when `crypto.randomUUID` is unavailable (e.g. `dep`, `bid`).
 */
export function newIdempotencyKey(prefix = 'key'): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
