import { useQuery } from '@tanstack/react-query';
import type { CatalogItem } from '@leiloes/shared';
import { ApiClientError } from '@/shared/lib/api';
import { catalogEndpoints } from './endpoints';

/** Pause after the last keystroke before the search fires (BR-EXT-05). */
export const SEARCH_DEBOUNCE_MS = 400;
/** Items per page returned by the source API (Scryfall); used to derive the page count from `total`. */
export const CATALOG_PAGE_SIZE = 175;

export const CATALOG_SEARCH_KEY = ['catalog', 'search'] as const;

/** Item search (F03). Repeated searches reuse the recent result both here (staleTime) and on the API (BR-EXT-05). */
export function useCatalogSearch(query: string, page: number) {
  const q = query.trim();
  return useQuery({
    queryKey: [...CATALOG_SEARCH_KEY, q.toLowerCase(), page],
    queryFn: ({ signal }) => catalogEndpoints.search(q, page, signal),
    enabled: q.length > 0,
    retry: false, // SEARCH_UNAVAILABLE / SEARCH_RATE_LIMITED are answers, not glitches
    staleTime: 60_000,
  });
}

export type SearchFailure =
  { kind: 'unavailable'; recent: CatalogItem[] } | { kind: 'rateLimited'; retryAfterSec: number } | { kind: 'other'; error: ApiClientError | Error };

/** Classifies a failed search (BR-EXT-03): API down (with already viewed items) vs rate limit vs anything else. */
export function classifySearchFailure(error: unknown): SearchFailure {
  if (error instanceof ApiClientError) {
    if (error.code === 'SEARCH_UNAVAILABLE') {
      const recent = error.data?.recent;
      return { kind: 'unavailable', recent: Array.isArray(recent) ? (recent as CatalogItem[]) : [] };
    }
    if (error.code === 'SEARCH_RATE_LIMITED') {
      const sec = Number(error.data?.retryAfterSec);
      return { kind: 'rateLimited', retryAfterSec: Number.isFinite(sec) && sec > 0 ? Math.ceil(sec) : 5 };
    }
    return { kind: 'other', error };
  }
  return { kind: 'other', error: error instanceof Error ? error : new Error('Unknown error') };
}
