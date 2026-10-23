import { describe, expect, it } from 'vitest';
import { RULES } from '@leiloes/shared';
import { makeItem } from '@/domains/catalog/testItems';
import { DAY, HOUR, localInputs, makeConditions } from './lotCreateTestKit';
import { parseLocalDateTime } from './lotCreateTime';
import { mapServerFieldErrors, toCreateLotInput, validateConditions, validateLot } from './lotCreateValidation';

const now = Date.now();

describe('validateConditions (BR-LOT-02/03)', () => {
  it('accepts valid conditions', () => {
    expect(validateConditions(makeConditions(), now)).toEqual({});
  });

  it('BR-LOT-03: starting bid and increment must be greater than zero', () => {
    expect(validateConditions(makeConditions({ startingBidCents: 0, minIncrementCents: 0 }), now)).toMatchObject({
      startingBidCents: 'validation.positive',
      minIncrementCents: 'validation.positive',
    });
  });

  it('BR-LOT-02: empty amounts are reported per field', () => {
    const errors = validateConditions(makeConditions({ startingBidCents: null, minIncrementCents: null }), now);
    expect(Object.keys(errors).sort()).toEqual(['minIncrementCents', 'startingBidCents']);
  });

  it('BR-LOT-03: the end must be after the start', () => {
    const t = localInputs(DAY);
    expect(validateConditions(makeConditions({ endDate: t.date, endTime: t.time }), now).endsAt).toBe('auctions:newLot.errors.endBeforeStart');
  });

  it('BR-LOT-03: minimum duration of 5 minutes', () => {
    const start = parseLocalDateTime(makeConditions().startDate, makeConditions().startTime)!;
    const end = new Date(start + RULES.MIN_LOT_DURATION_MS - 60_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const c = makeConditions({
      endDate: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
      endTime: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
    });
    expect(validateConditions(c, now).endsAt).toEqual({ key: 'auctions:newLot.errors.durationTooShort', values: { minutes: 5 } });
  });

  it('BR-LOT-03: a scheduled start cannot be in the past, but "now" always can start', () => {
    const past = localInputs(-2 * HOUR);
    expect(validateConditions(makeConditions({ startDate: past.date, startTime: past.time }), now).startsAt).toBe('auctions:newLot.errors.startInPast');
    const end = localInputs(HOUR);
    expect(validateConditions(makeConditions({ startMode: 'NOW', endDate: end.date, endTime: end.time }), now)).toEqual({});
  });

  it('BR-LOT-03: with "start now" the minimum duration counts from now', () => {
    const end = localInputs(2 * 60_000);
    const errors = validateConditions(makeConditions({ startMode: 'NOW', endDate: end.date, endTime: end.time }), now);
    expect(errors.endsAt).toMatchObject({ key: 'auctions:newLot.errors.durationTooShort' });
  });

  it('requires a start when scheduling and an end always', () => {
    const errors = validateConditions(makeConditions({ startDate: '', endTime: '' }), now);
    expect(errors.startsAt).toBe('auctions:newLot.errors.startRequired');
    expect(errors.endsAt).toBe('auctions:newLot.errors.endRequired');
  });

  it('rejects impossible calendar dates', () => {
    expect(validateConditions(makeConditions({ endDate: '2026-02-31' }), now).endsAt).toBe('auctions:newLot.errors.endRequired');
  });
});

describe('toCreateLotInput / validateLot', () => {
  const item = makeItem();

  it('"start now" sends no startsAt (the API opens the lot immediately)', () => {
    const end = localInputs(HOUR);
    const input = toCreateLotInput(item, makeConditions({ startMode: 'NOW', endDate: end.date, endTime: end.time, description: '  nice  ' }));
    expect(input).toMatchObject({ source: 'scryfall', sourceItemId: item.sourceId, startMode: 'NOW', description: 'nice' });
    expect(input).not.toHaveProperty('startsAt');
  });

  it('a scheduled lot sends UTC ISO dates', () => {
    const input = toCreateLotInput(item, makeConditions())!;
    expect(input.startMode).toBe('SCHEDULED');
    expect(input.startsAt).toMatch(/Z$/);
    expect(new Date(input.endsAt).getTime() - new Date(input.startsAt!).getTime()).toBe(HOUR);
  });

  it('validateLot passes through the shared zod schema once the rules hold', () => {
    expect(validateLot(item, makeConditions(), now)).toEqual({});
    expect(validateLot(item, makeConditions({ description: 'x'.repeat(1001) }), now).description).toMatchObject({ key: 'validation.tooLong' });
  });
});

describe('mapServerFieldErrors (VALIDATION_FAILED data.fields)', () => {
  it('maps fields to form errors using the client rule that explains them', () => {
    const past = localInputs(-HOUR);
    const c = makeConditions({ startDate: past.date, startTime: past.time });
    const errors = mapServerFieldErrors({ fields: [{ field: 'startsAt', message: 'The start cannot be in the past.' }] }, c, now);
    expect(errors).toEqual({ startsAt: 'auctions:newLot.errors.startInPast' });
  });

  it('falls back to a generic per-field message when the client sees no problem', () => {
    const errors = mapServerFieldErrors(
      {
        fields: [
          { field: 'endsAt', message: 'x' },
          { field: 'startingBidCents', message: 'x' },
        ],
      },
      makeConditions(),
      now,
    );
    expect(errors).toEqual({ endsAt: 'auctions:newLot.errors.endRejected', startingBidCents: 'validation.positive' });
  });

  it('ignores a body without fields', () => {
    expect(mapServerFieldErrors(undefined, makeConditions(), now)).toEqual({});
  });
});
