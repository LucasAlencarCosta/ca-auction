/** Fresh idempotency key for one deposit attempt (BR-WALLET-02, US-WAL-09): 8-80 characters, unique per submission. */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `dep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
