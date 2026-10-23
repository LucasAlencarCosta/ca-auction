import { describe, expect, it } from 'vitest';
import { RULES, computeExtension, lotState, minAcceptableBid } from '../src/rules';

const T0 = Date.parse('2030-01-01T12:00:00.000Z');
const MIN = 60_000;
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();

describe('lotState (BR-LOT-05, BR-BID-01)', () => {
  const lot = { startsAt: iso(0), endsAt: iso(60 * MIN) };

  it('is SCHEDULED before the start, LIVE from the start (inclusive) and ENDED at the end (exclusive)', () => {
    expect(lotState(lot, T0 - 1)).toBe('SCHEDULED');
    expect(lotState(lot, T0)).toBe('LIVE');
    expect(lotState(lot, T0 + 60 * MIN - 1)).toBe('LIVE');
    expect(lotState(lot, T0 + 60 * MIN)).toBe('ENDED');
  });

  it('accepts Date, ISO string and epoch milliseconds', () => {
    expect(lotState({ startsAt: new Date(T0), endsAt: new Date(T0 + MIN) }, new Date(T0 + 10))).toBe('LIVE');
    expect(lotState({ startsAt: T0, endsAt: T0 + MIN }, iso(10))).toBe('LIVE');
  });

  it('cancelled wins over every time-based state (BR-LOT-06)', () => {
    expect(lotState({ ...lot, cancelledAt: iso(1) }, T0 + MIN)).toBe('CANCELLED');
    expect(lotState({ ...lot, cancelledAt: iso(1) }, T0 - MIN)).toBe('CANCELLED');
  });

  it('a closed lot is ENDED even before its scheduled end', () => {
    expect(lotState({ ...lot, closedAt: iso(5 * MIN) }, T0 + 6 * MIN)).toBe('ENDED');
  });
});

describe('minAcceptableBid (BR-BID-02, BR-BID-03)', () => {
  it('is the starting bid when there are no bids', () => {
    expect(minAcceptableBid({ currentBidCents: null, startingBidCents: 10_000, minIncrementCents: 500 })).toBe(10_000);
  });
  it('is the current bid plus the minimum increment afterwards', () => {
    expect(minAcceptableBid({ currentBidCents: 12_000, startingBidCents: 10_000, minIncrementCents: 500 })).toBe(12_500);
  });
  it('treats a current bid of zero cents as an existing bid', () => {
    expect(minAcceptableBid({ currentBidCents: 0, startingBidCents: 100, minIncrementCents: 10 })).toBe(10);
  });
});

describe('computeExtension (BR-TIME-01, BR-TIME-02)', () => {
  const end = T0 + 60 * MIN;

  it('does not extend when more than 2 minutes remain', () => {
    expect(computeExtension(end, end - 2 * MIN - 1, 0)).toEqual({ endsAt: new Date(end), extendedMs: 0, addedMs: 0 });
  });

  it('extends by 2 minutes from the CURRENT end when 2 minutes or less remain (window inclusive)', () => {
    const r = computeExtension(end, end - 2 * MIN, 0);
    expect(r.addedMs).toBe(2 * MIN);
    expect(r.endsAt.getTime()).toBe(end + 2 * MIN);
    expect(r.extendedMs).toBe(2 * MIN);
  });

  it('accumulates extensions up to the 10 minute cap and then stops moving the end', () => {
    let endsAt = new Date(end);
    let extendedMs = 0;
    const added: number[] = [];
    for (let i = 0; i < 7; i++) {
      const r = computeExtension(endsAt, endsAt.getTime() - MIN, extendedMs);
      added.push(r.addedMs / MIN);
      endsAt = r.endsAt;
      extendedMs = r.extendedMs;
    }
    expect(added).toEqual([2, 2, 2, 2, 2, 0, 0]); // 5 extensions of 2 min = 10 min (RULES.MAX_TOTAL_EXTENSION_MS)
    expect(extendedMs).toBe(RULES.MAX_TOTAL_EXTENSION_MS);
    expect(endsAt.getTime()).toBe(end + 10 * MIN);
  });

  it('clips the last step so the accumulated extension never exceeds the cap', () => {
    const r = computeExtension(end, end - MIN, 9 * MIN);
    expect(r.addedMs).toBe(MIN);
    expect(r.extendedMs).toBe(10 * MIN);
    expect(r.endsAt.getTime()).toBe(end + MIN);
  });

  it('does not extend once the cap is reached, even inside the window', () => {
    const r = computeExtension(end, end - 1, 10 * MIN);
    expect(r).toEqual({ endsAt: new Date(end), extendedMs: 10 * MIN, addedMs: 0 });
  });
});
