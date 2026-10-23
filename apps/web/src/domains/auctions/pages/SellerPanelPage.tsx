import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SellerLotRow } from '@leiloes/shared';
import { RULES } from '@leiloes/shared';
import { PageShell } from '@/shared/layout';
import { translateError } from '@/shared/i18n';
import { Banner, Button, ButtonLink, EmptyState, Pagination, Tabs, useToast } from '@/shared/ui';
import { SELLER_TABS, useCancelLot, useSellerPanel, type SellerTab } from '../api/sellerPanel';
import { CancelLotDialog } from '../components/seller/CancelLotDialog';
import { SellerLotsTable } from '../components/seller/SellerLotsTable';
import { SellerStats } from '../components/seller/SellerStats';

/** The auctioneer's panel (/seller): totals, own lots by state, results and cancel (F04, UC08, UC09, UC23). */
export default function SellerPanelPage() {
  const { t } = useTranslation('auctions');
  const toast = useToast();
  const [tab, setTab] = useState<SellerTab>('all');
  const [page, setPage] = useState(1);
  const panel = useSellerPanel(tab, page);
  const cancel = useCancelLot();
  const [target, setTarget] = useState<SellerLotRow | null>(null);
  const [cancelError, setCancelError] = useState<{ title: string; error: { code?: string; data?: Record<string, unknown> } } | null>(null);

  const data = panel.data;
  const counts = data?.counts;
  const total = counts ? counts.live + counts.scheduled + counts.ended + counts.cancelled : undefined;
  const isFirstLot = data !== undefined && total === 0;
  const pageCount = data ? Math.max(1, Math.ceil(data.lots.total / (data.lots.pageSize || RULES.PAGE_SIZE))) : 1;

  const countOf = (id: SellerTab): number | undefined => (id === 'all' ? total : counts?.[id]);

  function confirmCancel() {
    if (!target) return;
    const lot = target;
    cancel.mutate(lot.id, {
      onSuccess: () => {
        setCancelError(null);
        setTarget(null);
        toast.success(t('seller.cancelled', { title: lot.title }));
      },
      onError: (err) => {
        // e.g. LOT_CANCEL_HAS_BIDS when a bid beat the cancellation (BR-LOT-11); the panel is refreshed by the mutation
        setTarget(null);
        setCancelError({ title: lot.title, error: err as { code?: string; data?: Record<string, unknown> } });
      },
    });
  }

  return (
    <PageShell>
      <div className="wrap" data-testid="page-seller-panel">
        <div className="row between" style={{ paddingTop: 36, flexWrap: 'wrap' }}>
          <div>
            <div className="label">{t('sellerPanel.title')}</div>
            <h1 className="mt8">{t('seller.title')}</h1>
          </div>
          <ButtonLink to="/seller/items" size="lg" data-testid="auctions-seller-new-lot">
            {t('seller.newLot')}
          </ButtonLink>
        </div>

        {panel.isError && !data && (
          <Banner
            tone="bad"
            className="mt24"
            action={
              <Button variant="outline" size="sm" onClick={() => void panel.refetch()} data-testid="auctions-seller-retry">
                {t('common:buttons.retry')}
              </Button>
            }
            data-testid="auctions-seller-error"
          >
            {translateError(t, panel.error as { code?: string })}
          </Banner>
        )}

        {cancelError && (
          <Banner
            tone="bad"
            className="mt24"
            title={t('seller.cancelFailed', { title: cancelError.title })}
            action={
              <Button variant="outline" size="sm" onClick={() => setCancelError(null)} data-testid="auctions-seller-cancel-error-dismiss">
                {t('common:buttons.close')}
              </Button>
            }
            data-testid="auctions-seller-cancel-error"
          >
            {translateError(t, cancelError.error)}
          </Banner>
        )}

        <SellerStats panel={data} />

        {isFirstLot ? (
          <div className="mt24">
            <EmptyState
              title={t('seller.empty.title')}
              description={t('seller.empty.text')}
              action={
                <ButtonLink to="/seller/items" data-testid="auctions-seller-empty-create">
                  {t('seller.empty.action')}
                </ButtonLink>
              }
              data-testid="auctions-seller-empty"
            />
          </div>
        ) : (
          <>
            <div className="mt24" style={{ overflowX: 'auto', whiteSpace: 'nowrap' }}>
              <Tabs
                aria-label={t('seller.tabsLabel')}
                value={tab}
                onChange={(next) => {
                  setTab(next);
                  setPage(1);
                }}
                items={SELLER_TABS.map((id) => ({
                  id,
                  label: t(`seller.tabs.${id}`),
                  count: countOf(id),
                  'data-testid': `auctions-seller-tab-${id}`,
                }))}
                data-testid="auctions-seller-tabs"
              />
            </div>
            <div className="mt16">
              <SellerLotsTable rows={data?.lots.items ?? []} loading={panel.isLoading} empty={t('seller.emptyTab')} onCancel={setTarget} />
            </div>
            <Pagination page={page} pageCount={pageCount} onChange={setPage} data-testid="auctions-seller-pagination" />
          </>
        )}
      </div>
      <CancelLotDialog lot={target} loading={cancel.isPending} onConfirm={confirmCancel} onClose={() => setTarget(null)} />
    </PageShell>
  );
}
