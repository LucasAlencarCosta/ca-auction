import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RULES } from '@leiloes/shared';
import { PageShell } from '@/shared/layout';
import { ApiClientError } from '@/shared/lib/api';
import { translateError } from '@/shared/i18n';
import { Banner, Button, ButtonLink, Chip, EmptyState, Skeleton } from '@/shared/ui';
import { useAuditView } from '../api/useAuditView';
import { AuditEntryTable } from '../components/AuditEntryTable';
import { AuditExplainer } from '../components/AuditExplainer';
import { AuditLotHeader } from '../components/AuditLotHeader';
import { AuditResult } from '../components/AuditResult';
import { AuditSeal } from '../components/AuditSeal';

/** /lots/:id/audit (F10, UC18): PUBLIC, no login. The seal is recomputed by the server on every load (BR-AUD-01/02). */
export default function AuditPage() {
  const { t } = useTranslation('audit');
  const { id } = useParams<{ id: string }>();
  const query = useAuditView(id);
  const view = query.data;
  const notFound = query.error instanceof ApiClientError && query.error.code === 'LOT_NOT_FOUND';

  return (
    <PageShell>
      <div className="wrap" data-testid="page-audit">
        <div style={{ paddingTop: 36 }}>
          <div className="label">{t('label')}</div>
          <h1 className="mt8" data-testid="audit-heading">
            {view ? t('heading', { title: view.lot.title }) : t('audit.title')}
          </h1>
          <p className="muted">{t('intro')}</p>
        </div>

        {query.isPending ? (
          <div className="mt24" aria-busy="true" aria-label={t('common:a11y.loading')} data-testid="audit-loading">
            <Skeleton height={72} />
            <Skeleton height={140} style={{ marginTop: 16 }} />
            <Skeleton height={240} style={{ marginTop: 16 }} />
          </div>
        ) : notFound ? (
          <div className="mt24">
            <EmptyState
              icon="?"
              title={t('notFound.title')}
              description={t('notFound.text')}
              action={
                <ButtonLink to="/auctions" variant="dark" data-testid="audit-back-to-auctions">
                  {t('common:buttons.backToAuctions')}
                </ButtonLink>
              }
              role="alert"
              data-testid="audit-not-found"
            />
          </div>
        ) : !view ? (
          <Banner
            tone="bad"
            className="mt24"
            data-testid="audit-error"
            action={
              <Button size="sm" variant="outline" onClick={() => void query.refetch()} data-testid="audit-retry">
                {t('common:buttons.retry')}
              </Button>
            }
          >
            {translateError(t, query.error)}
          </Banner>
        ) : (
          <>
            <AuditLotHeader lot={view.lot} />
            <AuditSeal status={view.status} firstBrokenSeq={view.firstBrokenSeq} verifiedAt={view.verifiedAt} entryCount={view.entries.length} />
            {query.isError && (
              <Banner tone="warn" className="mt16" data-testid="audit-refresh-error">
                {t('refreshFailed')}
              </Banner>
            )}
            <div className="audit-layout mt24">
              <div className="audit-main">
                <div className="section-head">
                  <h2 className="label">{t('table.title')}</h2>
                  {view.lot.state === 'LIVE' && (
                    <Chip tone="live" className="audit-live" data-testid="audit-live-note">
                      {t('liveNote', { seconds: RULES.VISITOR_POLL_MS / 1000 })}
                    </Chip>
                  )}
                </div>
                <AuditEntryTable
                  entries={view.entries}
                  firstBrokenSeq={view.status === 'TAMPERED' ? view.firstBrokenSeq : null}
                  footer={<AuditResult lot={view.lot} />}
                />
              </div>
              <AuditExplainer />
            </div>
          </>
        )}
      </div>
    </PageShell>
  );
}
