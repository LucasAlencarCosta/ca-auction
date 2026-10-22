import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RULES, type ShowcasePage } from '@leiloes/shared';
import { auctionsEndpoints, type ShowcaseQuery } from './endpoints';

/** Drops empty values so equal queries share one cache entry (and one URL). */
export function normalizeShowcaseQuery(query: ShowcaseQuery): ShowcaseQuery {
  const out: ShowcaseQuery = {};
  if (query.area) out.area = query.area;
  if (query.page && query.page > 1) out.page = query.page;
  if (query.q?.trim()) out.q = query.q.trim();
  if (query.minCents) out.minCents = query.minCents;
  if (query.maxCents) out.maxCents = query.maxCents;
  if (query.endsWithinMin) out.endsWithinMin = query.endsWithinMin;
  return out;
}

export const showcaseKey = (query: ShowcaseQuery) => ['auctions', 'showcase', normalizeShowcaseQuery(query)] as const;

/**
 * Showcase page (GET /lots?area=...). BR-PERF-04: refetched every RULES.SHOWCASE_POLL_MS for everyone, so cards
 * update and move between areas without a reload. While paging/filtering inside the same area the previous page
 * stays on screen until the next one arrives.
 */
export function useShowcase(query: ShowcaseQuery, options: { pollMs?: number | false } = {}) {
  const normalized = normalizeShowcaseQuery(query);
  return useQuery<ShowcasePage>({
    queryKey: showcaseKey(normalized),
    queryFn: () => auctionsEndpoints.showcase(normalized),
    refetchInterval: options.pollMs ?? RULES.SHOWCASE_POLL_MS,
    placeholderData: (previous, previousQuery) =>
      (previousQuery?.queryKey[2] as ShowcaseQuery | undefined)?.area === normalized.area ? keepPreviousData(previous) : undefined,
  });
}
