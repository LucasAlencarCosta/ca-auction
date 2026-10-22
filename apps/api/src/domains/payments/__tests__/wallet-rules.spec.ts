import { isNonNegativeViolation, isValidDeposit, missingFor, nextEntryTime, normalizePage, toWallet } from '../domain/wallet';

describe('payments domain: pure wallet rules', () => {
  it('BR-WALLET-01: available = total - committed', () => {
    expect(toWallet({ totalCents: 500, committedCents: 200 })).toEqual({ totalCents: 500, committedCents: 200, availableCents: 300 });
  });

  it('BR-WALLET-05: missingFor is the shortfall, and 0 when the amount fits exactly', () => {
    const w = { totalCents: 500, committedCents: 200 };
    expect(missingFor(w, 301)).toBe(1);
    expect(missingFor(w, 300)).toBe(0);
    expect(missingFor(w, 10)).toBe(0);
  });

  it('BR-WALLET-02: deposit amount must be a positive integer up to the cap', () => {
    expect(isValidDeposit(1, 100)).toBe(true);
    expect(isValidDeposit(100, 100)).toBe(true);
    for (const v of [0, -1, 1.5, 101, NaN, Infinity, '10', null, undefined]) expect(isValidDeposit(v, 100)).toBe(false);
  });

  it('BR-WALLET-07: entry time is strictly increasing even with a frozen clock', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    expect(nextEntryTime(now, null)).toEqual(now);
    expect(nextEntryTime(now, new Date('2025-12-31T00:00:00.000Z'))).toEqual(now);
    expect(nextEntryTime(now, now)).toEqual(new Date('2026-01-01T00:00:00.001Z'));
    expect(nextEntryTime(now, new Date('2026-01-01T00:00:05.000Z'))).toEqual(new Date('2026-01-01T00:00:05.001Z'));
  });

  it('normalizePage falls back to 1 for invalid pages', () => {
    expect(normalizePage(3)).toBe(3);
    for (const v of [0, -2, 1.5, NaN, 'x', undefined]) expect(normalizePage(v)).toBe(1);
  });

  it('detects the wallet_non_negative constraint violation', () => {
    expect(isNonNegativeViolation(new Error('violates check constraint "wallet_non_negative"'))).toBe(true);
    expect(isNonNegativeViolation(new Error('other'))).toBe(false);
  });
});
