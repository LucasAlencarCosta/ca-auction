import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ApiClientError } from '@/shared/lib/api';
import { PageShell } from '@/shared/layout';
import { translateError, type TranslatableError } from '@/shared/i18n';
import { Banner, Button, ButtonLink, EmptyState, Skeleton, useToast } from '@/shared/ui';
import { useReceipt } from '../api/receipt';
import { ReceiptCard } from '../components/receipt';

/** Public receipt page (/receipts/:code, F09, UC17): no login needed. */
export default function ReceiptPage() {
  const { t } = useTranslation('auctions');
  const { code } = useParams<{ code: string }>();
  const toast = useToast();
  const query = useReceipt(code);

  async function copyLink() {
    // the canonical public link, independent of query strings or hashes in the address bar
    const url = `${window.location.origin}/receipts/${encodeURIComponent(code ?? '')}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('receipt.linkCopied'));
    } catch {
      toast.error(t('receipt.copyFailed'));
    }
  }

  const notFound = query.error instanceof ApiClientError && query.error.code === 'RECEIPT_NOT_FOUND';

  return (
    <PageShell>
      <div className="wrap" data-testid="page-receipt">
        {query.isPending ? (
          <div className="receipt-state" aria-busy="true" data-testid="auctions-receipt-skeleton">
            <Skeleton height={80} />
            <Skeleton height={280} style={{ marginTop: 16 }} />
          </div>
        ) : notFound ? (
          <div className="receipt-state">
            <EmptyState
              icon="?"
              title={t('receipt.notFoundTitle')}
              description={t('receipt.notFoundText')}
              action={
                <ButtonLink to="/auctions" variant="dark" data-testid="auctions-receipt-back">
                  {t('receipt.backToAuctions')}
                </ButtonLink>
              }
              role="alert"
              data-testid="auctions-receipt-not-found"
            />
          </div>
        ) : query.error ? (
          <div className="receipt-state">
            <Banner
              tone="bad"
              data-testid="auctions-receipt-error"
              action={
                <Button size="sm" variant="outline" onClick={() => void query.refetch()} data-testid="auctions-receipt-retry">
                  {t('receipt.retry')}
                </Button>
              }
            >
              {translateError(t, query.error as TranslatableError)}
            </Banner>
          </div>
        ) : (
          query.data && <ReceiptCard receipt={query.data} onCopyLink={() => void copyLink()} />
        )}
      </div>
    </PageShell>
  );
}
