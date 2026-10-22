import { useTranslation } from 'react-i18next';
import type { BidRow } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { DataTable, Money, type Column } from '@/shared/ui';
import { AuditLink } from './AuditLink';
import { formatTime } from './roomFormat';
import './room.css';

export interface BidHistoryProps {
  lotId: string;
  history: BidRow[];
  /** Pseudonym of the signed-in user: their own rows read "You" and are highlighted (BR-PRIV-03). */
  viewerPseudonym?: string | null;
}

/** Bid history, newest first. Other bidders are shown only by pseudonym ("Bidder 7F3A", BR-PRIV-02). */
export function BidHistory({ lotId, history, viewerPseudonym }: BidHistoryProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();
  const rows = [...history].sort((a, b) => b.seq - a.seq);
  const isMine = (row: BidRow) => !!viewerPseudonym && row.pseudonym === viewerPseudonym;
  const columns: Column<BidRow>[] = [
    { key: 'seq', header: t('room.history.seq'), render: (r) => `#${r.seq}` },
    {
      key: 'bidder',
      header: t('room.history.bidder'),
      className: 'bidder',
      render: (r) => (isMine(r) ? t('room.history.you') : <span data-pseudonym={r.pseudonym}>{t('bidderPseudonym', { code: r.pseudonym })}</span>),
    },
    { key: 'amount', header: t('room.history.amount'), align: 'right', render: (r) => <b><Money cents={r.amountCents} /></b> },
    { key: 'time', header: t('room.history.time'), align: 'right', className: 'muted', render: (r) => formatTime(r.at, locale) },
  ];
  return (
    <section className="section room-history" style={{ marginTop: 36 }} data-testid="auctions-bid-history-section">
      <div className="section-head">
        <span className="label">{t('room.history.title')}</span>
        <AuditLink lotId={lotId} />
      </div>
      <div className="panel" style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.seq}
          rowClassName={(r) => (isMine(r) ? 'me' : undefined)}
          rowTestId={() => 'auctions-bid-history-row'}
          empty={t('room.history.empty')}
          caption={t('room.history.title')}
          data-testid="auctions-bid-history"
        />
      </div>
    </section>
  );
}
