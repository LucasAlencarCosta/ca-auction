import { describe, expect, it } from 'vitest';
import { parseShowcaseParams, serializeShowcaseParams, toShowcaseQuery } from './showcaseParams';

describe('showcase URL state', () => {
  it('round-trips and omits defaults', () => {
    const p = parseShowcaseParams(new URLSearchParams('area=live&page=3&q=lotus&minCents=100&endsWithinMin=60'));
    expect(p).toMatchObject({ area: 'live', page: 3, q: 'lotus', minCents: 100, maxCents: null, endsWithinMin: 60 });
    expect(serializeShowcaseParams(p).toString()).toBe('area=live&page=3&q=lotus&minCents=100&endsWithinMin=60');
    expect(serializeShowcaseParams({ ...p, page: 1, q: ' ', minCents: null, endsWithinMin: null }).toString()).toBe('area=live');
  });

  it('endsWithinMin only applies to the live area', () => {
    const p = parseShowcaseParams(new URLSearchParams('area=ended&endsWithinMin=60'));
    expect(toShowcaseQuery(p).endsWithinMin).toBeUndefined();
    expect(serializeShowcaseParams(p).has('endsWithinMin')).toBe(false);
  });
});
