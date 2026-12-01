import { afterEach, describe, expect, it, vi } from 'vitest';
import { newIdempotencyKey } from './idempotency';

describe('newIdempotencyKey', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses crypto.randomUUID when available', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '123e4567-e89b-12d3-a456-426614174000' });
    expect(newIdempotencyKey('bid')).toBe('123e4567-e89b-12d3-a456-426614174000');
  });

  it('falls back to a prefixed key within the 8-80 character contract', () => {
    vi.stubGlobal('crypto', undefined);
    const key = newIdempotencyKey('dep');
    expect(key).toMatch(/^dep-[a-z0-9]+-[a-z0-9]+$/);
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(key.length).toBeLessThanOrEqual(80);
  });

  it('produces a different fallback key on every call', () => {
    vi.stubGlobal('crypto', undefined);
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });
});
