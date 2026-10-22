import { API, type CatalogItem } from '@leiloes/shared';
import { http } from '@/shared/lib/api';

export interface CatalogSearchResult {
  items: CatalogItem[];
  page: number;
  total: number;
  fromCache: boolean;
}

export const catalogEndpoints = {
  search: (q: string, page = 1, signal?: AbortSignal) => http.get<CatalogSearchResult>(API.catalogSearch, { query: { q, page }, signal }),
  recent: () => http.get<{ items: CatalogItem[] }>(API.catalogRecent),
  item: (source: string, id: string) => http.get<CatalogItem>(API.catalogItem(source, id)),
};
