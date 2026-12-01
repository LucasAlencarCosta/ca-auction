import { pseudonymFor } from '../shared/pseudonym';

/** BR-PRIV-02: a 4-character code, stable within a lot, different across lots, never exposing personal data. */
describe('pseudonymFor', () => {
  const original = process.env.PSEUDONYM_SECRET;
  afterEach(() => {
    if (original === undefined) delete process.env.PSEUDONYM_SECRET;
    else process.env.PSEUDONYM_SECRET = original;
  });

  it('is a 4-character uppercase hex code', () => {
    expect(pseudonymFor('lot-1', 'user-1')).toMatch(/^[0-9A-F]{4}$/);
  });

  it('is stable for the same lot and user', () => {
    expect(pseudonymFor('lot-1', 'user-1')).toBe(pseudonymFor('lot-1', 'user-1'));
  });

  it('differs across lots for the same user, so bidders cannot be correlated between lots', () => {
    const codes = new Set(Array.from({ length: 20 }, (_, i) => pseudonymFor(`lot-${i}`, 'user-1')));
    expect(codes.size).toBeGreaterThan(1);
  });

  it('differs between users in the same lot', () => {
    const codes = new Set(Array.from({ length: 20 }, (_, i) => pseudonymFor('lot-1', `user-${i}`)));
    expect(codes.size).toBeGreaterThan(1);
  });

  it('depends on the secret (changing it renames every pseudonym)', () => {
    const pairs = Array.from({ length: 10 }, (_, i) => [`lot-${i}`, `user-${i}`] as const);
    const before = pairs.map(([lot, user]) => pseudonymFor(lot, user));
    process.env.PSEUDONYM_SECRET = 'another-secret-for-this-test';
    const after = pairs.map(([lot, user]) => pseudonymFor(lot, user));
    expect(after).not.toEqual(before);
  });
});
