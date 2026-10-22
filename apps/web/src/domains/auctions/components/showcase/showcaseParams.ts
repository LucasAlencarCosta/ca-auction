import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { LotArea, ShowcaseQuery } from '../../api/endpoints';

export const AREAS: LotArea[] = ['live', 'scheduled', 'ended'];
export const ENDS_WITHIN_OPTIONS = [15, 60, 360, 1440] as const;

export interface ShowcaseFilters {
  q: string;
  minCents: number | null;
  maxCents: number | null;
  endsWithinMin: number | null;
}

export interface ShowcaseParams extends ShowcaseFilters {
  area: LotArea;
  page: number;
}

const positiveInt = (raw: string | null): number | null => {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** Reads the showcase state from the URL query (?area=&page=&q=&minCents=&maxCents=&endsWithinMin=); invalid values fall back to defaults. */
export function parseShowcaseParams(sp: URLSearchParams): ShowcaseParams {
  const area = sp.get('area');
  return {
    area: AREAS.includes(area as LotArea) ? (area as LotArea) : 'live',
    page: positiveInt(sp.get('page')) ?? 1,
    q: (sp.get('q') ?? '').slice(0, 100),
    minCents: positiveInt(sp.get('minCents')),
    maxCents: positiveInt(sp.get('maxCents')),
    endsWithinMin: positiveInt(sp.get('endsWithinMin')),
  };
}

/** Writes the state back to a query string, omitting defaults/empty values so shared URLs stay short. */
export function serializeShowcaseParams(p: ShowcaseParams): URLSearchParams {
  const sp = new URLSearchParams();
  sp.set('area', p.area);
  if (p.page > 1) sp.set('page', String(p.page));
  if (p.q.trim()) sp.set('q', p.q.trim());
  if (p.minCents) sp.set('minCents', String(p.minCents));
  if (p.maxCents) sp.set('maxCents', String(p.maxCents));
  if (p.endsWithinMin && p.area === 'live') sp.set('endsWithinMin', String(p.endsWithinMin));
  return sp;
}

export function toShowcaseQuery(p: ShowcaseParams): ShowcaseQuery {
  return {
    area: p.area,
    page: p.page,
    q: p.q.trim() || undefined,
    minCents: p.minCents ?? undefined,
    maxCents: p.maxCents ?? undefined,
    endsWithinMin: p.area === 'live' ? (p.endsWithinMin ?? undefined) : undefined,
  };
}

export const hasActiveFilters = (p: ShowcaseFilters) => !!p.q.trim() || p.minCents !== null || p.maxCents !== null || p.endsWithinMin !== null;

/**
 * Showcase state in the URL (shareable). `update` merges a patch; any change other than `page` goes back to page 1.
 * Tab/page changes push history entries, filter edits replace the current one.
 */
export function useShowcaseParams() {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => parseShowcaseParams(sp), [sp]);
  const update = useCallback(
    (patch: Partial<ShowcaseParams>, options: { replace?: boolean } = {}) => {
      const current = parseShowcaseParams(sp);
      const next = { ...current, ...patch, page: patch.page ?? 1 };
      setSp(serializeShowcaseParams(next), { replace: options.replace ?? false });
    },
    [sp, setSp],
  );
  return { params, update };
}
