// Public surface of the catalog domain. Pages are NOT exported here (lazy-loaded by app/router.tsx).
export { catalogEndpoints, type CatalogSearchResult } from './api/endpoints';
export { useCatalogSearch, classifySearchFailure, CATALOG_PAGE_SIZE, SEARCH_DEBOUNCE_MS, type SearchFailure } from './api/useCatalogSearch';
export { useDebouncedValue } from './api/useDebouncedValue';
export { ItemCard, type ItemCardProps } from './components/ItemCard';
export { ItemSummary, type ItemSummaryProps } from './components/ItemSummary';
export { ItemAttributeList, type ItemAttributeListProps } from './components/ItemAttributeList';
export { ItemSearchPanel, type ItemSearchPanelProps } from './components/ItemSearchPanel';
export { SourceLink } from './components/SourceLink';
