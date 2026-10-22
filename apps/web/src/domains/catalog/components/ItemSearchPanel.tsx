import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { CatalogItem } from '@leiloes/shared';
import { translateError } from '@/shared/i18n';
import { Banner, Button, EmptyState, Input, Pagination, Skeleton } from '@/shared/ui';
import { CATALOG_PAGE_SIZE, SEARCH_DEBOUNCE_MS, classifySearchFailure, useCatalogSearch } from '../api/useCatalogSearch';
import { useDebouncedValue } from '../api/useDebouncedValue';
import { ItemCard } from './ItemCard';

export interface ItemSearchPanelProps {
  onChoose: (item: CatalogItem) => void;
  /** Debounce override (tests). */
  debounceMs?: number;
}

const gridStyle = { marginTop: 16 } as const;

function ResultsGrid({ items, onChoose, fromPrevious }: { items: CatalogItem[]; onChoose: (i: CatalogItem) => void; fromPrevious?: boolean }) {
  return (
    <div className="grid-4" style={gridStyle} data-testid="catalog-results">
      {items.map((item) => (
        <ItemCard key={`${item.source}:${item.sourceId}`} item={item} onChoose={onChoose} fromPrevious={fromPrevious} />
      ))}
    </div>
  );
}

/** "Try again in N s": the retry button unlocks when the API-provided wait is over (SEARCH_RATE_LIMITED). */
function useRetryCountdown(retryAfterSec: number | null, resetKey: number): number {
  const [left, setLeft] = useState(retryAfterSec ?? 0);
  useEffect(() => {
    setLeft(retryAfterSec ?? 0);
    if (!retryAfterSec) return;
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [retryAfterSec, resetKey]);
  return left;
}

/** Item search with debounce, pagination and every state of the design (loading, empty, API down + recent, rate limited). */
export function ItemSearchPanel({ onChoose, debounceMs = SEARCH_DEBOUNCE_MS }: ItemSearchPanelProps) {
  const { t } = useTranslation('catalog');
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState<string | null>(null); // set by the Search button: skips the debounce
  const debounced = useDebouncedValue(text, debounceMs);
  const query = submitted !== null && submitted === text ? submitted : debounced;
  const [page, setPage] = useState(1);
  const search = useCatalogSearch(query, page);

  useEffect(() => setPage(1), [query]);

  const failure = search.isError ? classifySearchFailure(search.error) : null;
  const retryLeft = useRetryCountdown(failure?.kind === 'rateLimited' ? failure.retryAfterSec : null, search.errorUpdatedAt);
  const typing = text.trim() !== '' && text.trim() !== query.trim();
  const pageCount = Math.max(1, Math.ceil((search.data?.total ?? 0) / CATALOG_PAGE_SIZE));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(text);
  }

  return (
    <div data-testid="catalog-search">
      <form className="row mt24" onSubmit={onSubmit} role="search" data-testid="catalog-search-form">
        <div className="grow">
          <Input
            type="search"
            name="q"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.label')}
            autoComplete="off"
            autoFocus
            style={{ width: '100%' }}
            data-testid="catalog-search-input"
          />
        </div>
        <Button type="submit" data-testid="catalog-search-submit">
          {t('search.submit')}
        </Button>
      </form>

      {query.trim() === '' && !typing && (
        <div className="mt24">
          <EmptyState title={t('search.idleTitle')} description={t('search.idleHint')} data-testid="catalog-search-idle" />
        </div>
      )}

      {(typing || search.isFetching) && !failure && (
        <div className="grid-4" style={gridStyle} aria-busy="true" aria-label={t('search.loading')} data-testid="catalog-search-loading">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i}>
              <Skeleton height={230} />
              <Skeleton height={14} width="70%" style={{ marginTop: 12 }} />
              <Skeleton height={12} width="50%" style={{ marginTop: 8 }} />
            </div>
          ))}
        </div>
      )}

      {failure?.kind === 'unavailable' && !typing && (
        <>
          <Banner
            tone="warn"
            className="mt16"
            title={t('search.unavailableTitle')}
            action={
              <Button variant="outline" size="sm" loading={search.isFetching} onClick={() => void search.refetch()} data-testid="catalog-search-retry">
                {t('search.retry')}
              </Button>
            }
            data-testid="catalog-search-unavailable"
          >
            {t('search.unavailableText')}
          </Banner>
          <div className="section" style={{ marginTop: 28 }}>
            <span className="label">{t('search.recentTitle')}</span>
          </div>
          {failure.recent.length > 0 ? (
            <div data-testid="catalog-search-recent">
              <ResultsGrid items={failure.recent} onChoose={onChoose} fromPrevious />
            </div>
          ) : (
            <p className="muted mt16" data-testid="catalog-search-recent-empty">
              {t('search.recentEmpty')}
            </p>
          )}
        </>
      )}

      {failure?.kind === 'rateLimited' && !typing && (
        <Banner
          tone="warn"
          className="mt16"
          action={
            <Button
              variant="outline"
              size="sm"
              disabled={retryLeft > 0}
              loading={search.isFetching}
              onClick={() => void search.refetch()}
              data-testid="catalog-search-retry"
            >
              {retryLeft > 0 ? t('search.retryIn', { seconds: retryLeft }) : t('search.retry')}
            </Button>
          }
          data-testid="catalog-search-rate-limited"
        >
          {translateError(t, { code: 'SEARCH_RATE_LIMITED', data: { retryAfterSec: failure.retryAfterSec } })}
        </Banner>
      )}

      {failure?.kind === 'other' && !typing && (
        <Banner
          tone="bad"
          className="mt16"
          action={
            <Button variant="outline" size="sm" loading={search.isFetching} onClick={() => void search.refetch()} data-testid="catalog-search-retry">
              {t('search.retry')}
            </Button>
          }
          data-testid="catalog-search-error"
        >
          {translateError(t, failure.error as { code?: string })}
        </Banner>
      )}

      {!failure && !typing && !search.isFetching && search.data && (
        <>
          {search.data.items.length === 0 ? (
            <div className="mt24">
              <EmptyState title={t('search.emptyTitle', { query })} description={t('search.emptyHint')} data-testid="catalog-search-empty" />
            </div>
          ) : (
            <>
              <div className="row between mt24">
                <span className="hint" data-testid="catalog-results-summary">
                  {t('search.summary', { total: search.data.total, source: t('sources.scryfall') })}
                </span>
              </div>
              <ResultsGrid items={search.data.items} onChoose={onChoose} />
              <Pagination page={page} pageCount={pageCount} onChange={setPage} data-testid="catalog-pagination" />
            </>
          )}
        </>
      )}
    </div>
  );
}
