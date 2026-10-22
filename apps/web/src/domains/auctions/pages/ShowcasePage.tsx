import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { RULES } from '@leiloes/shared';
import { PageShell } from '@/shared/layout';
import { translateError, type TranslatableError } from '@/shared/i18n';
import { Banner, Button, EmptyState, Pagination, Tabs } from '@/shared/ui';
import { useShowcase } from '../api/showcase';
import { LotGrid, LotGridSkeleton } from '../components/LotCard';
import { AREAS, FilterBar, hasActiveFilters, toShowcaseQuery, useShowcaseParams } from '../components/showcase';

/** Showcase (F05, UC10): Live / Scheduled / Ended tabs with counts, optional O1 filters, pagination; all state lives in the URL. */
export default function ShowcasePage() {
  const { t } = useTranslation('auctions');
  const { params, update } = useShowcaseParams();
  const query = useShowcase(toShowcaseQuery(params));
  const { data, refetch } = query;
  const refetchNow = useCallback(() => void refetch(), [refetch]);

  const pageSize = data?.pageSize ?? RULES.PAGE_SIZE;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;
  // lots may disappear from the area while the user is paging (polling): go back to the last existing page
  useEffect(() => {
    if (data && params.page > pageCount) update({ page: pageCount }, { replace: true });
  }, [data, params.page, pageCount, update]);

  const filtered = hasActiveFilters(params);
  const items = data?.items ?? [];
  const counts = data?.counts;

  return (
    <PageShell>
      <div className="wrap" data-testid="page-showcase">
        <div className="showcase-head">
          <div className="label">{t('showcase.label')}</div>
          <h1 className="mt8">{t('showcase.heading')}</h1>
        </div>

        <Tabs
          className="showcase-tabs"
          aria-label={t('showcase.tabsLabel')}
          value={params.area}
          onChange={(area) => update({ area })}
          items={AREAS.map((area) => ({
            id: area,
            label: t(`showcase.tabs.${area}`),
            count: counts?.[area],
            'data-testid': `auctions-showcase-tab-${area}`,
          }))}
          data-testid="auctions-showcase-tabs"
        />

        <FilterBar
          values={params}
          showEndsWithin={params.area === 'live'}
          onChange={(patch) => update(patch, { replace: true })}
          onClear={() => update({ q: '', minCents: null, maxCents: null, endsWithinMin: null }, { replace: true })}
        />

        {query.error && (
          <Banner
            tone="bad"
            className="showcase-error"
            data-testid="auctions-showcase-error"
            action={
              <Button size="sm" variant="outline" onClick={refetchNow} data-testid="auctions-showcase-retry">
                {t('showcase.retry')}
              </Button>
            }
          >
            {translateError(t, query.error as TranslatableError)}
          </Banner>
        )}

        <div className="showcase-meta">
          <span className="hint" data-testid="auctions-showcase-order">
            {t(`showcase.order.${params.area}`)}
          </span>
          {data && (
            <span className="hint" data-testid="auctions-showcase-total" data-total={data.total}>
              {t('showcase.total', { total: data.total })}
            </span>
          )}
        </div>

        <div className="showcase-grid" aria-busy={query.isFetching && query.isPlaceholderData} role="region" aria-label={t(`showcase.tabs.${params.area}`)} data-testid="auctions-showcase-results">
          {query.isPending ? (
            <LotGridSkeleton count={8} />
          ) : items.length > 0 ? (
            <LotGrid lots={items} onCountdownEnd={refetchNow} aria-label={t(`showcase.tabs.${params.area}`)} />
          ) : query.error ? null : filtered ? (
            <EmptyState
              title={t('showcase.empty.filteredTitle')}
              description={t('showcase.empty.filteredText')}
              data-testid="auctions-showcase-empty"
              action={
                <Button variant="outline" size="sm" onClick={() => update({ q: '', minCents: null, maxCents: null, endsWithinMin: null }, { replace: true })}>
                  {t('showcase.filters.clear')}
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={t(`showcase.empty.${params.area}Title`)}
              description={t(`showcase.empty.${params.area}Text`)}
              data-testid="auctions-showcase-empty"
            />
          )}
        </div>

        {data && <Pagination page={params.page} total={data.total} pageSize={pageSize} onChange={(page) => update({ page })} data-testid="auctions-showcase-pagination" />}
      </div>
    </PageShell>
  );
}
