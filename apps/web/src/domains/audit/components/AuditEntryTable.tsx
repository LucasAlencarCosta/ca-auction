import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AuditRow } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { Chip, DataTable, Money, type Column } from '@/shared/ui';
import { AuditEventLabel } from './AuditEventLabel';
import { formatEntryTime } from './auditFormat';
import './audit.css';

export interface AuditEntryTableProps {
  entries: AuditRow[];
  /** Sequence number where the chain breaks (BR-AUD-05); that row is marked and every row from there on is "not trustworthy". */
  firstBrokenSeq?: number | null;
  /** Rendered inside the table panel, below the rows (e.g. the final result line). */
  footer?: ReactNode;
}

/** The audited history in order: seq, bidder or event, amount, time and a per-row verification chip (BR-AUD-01/05/07). */
export function AuditEntryTable({ entries, firstBrokenSeq = null, footer }: AuditEntryTableProps) {
  const { t } = useTranslation('audit');
  const locale = useLocale();
  // the chain order is the audit order; do not rely on the server sorting
  const rows = [...entries].sort((a, b) => a.seq - b.seq);
  // a row is untrustworthy when the server says so or when it sits at/after the break point
  const trusted = (row: AuditRow) => row.ok && (firstBrokenSeq === null || row.seq < firstBrokenSeq);

  const columns: Column<AuditRow>[] = [
    {
      key: 'seq',
      header: t('table.seq'),
      render: (r) => (
        <>
          <span data-testid="audit-entry-seq">#{r.seq}</span>
          {r.seq === firstBrokenSeq && (
            <span className="audit-break-flag" data-testid="audit-first-broken">
              {t('table.breakPoint')}
            </span>
          )}
        </>
      ),
    },
    { key: 'who', header: t('table.bidderOrEvent'), render: (r) => <AuditEventLabel row={r} /> },
    {
      key: 'amount',
      header: t('table.amount'),
      align: 'right',
      render: (r) => (r.amountCents === null ? <span className="muted" aria-label={t('table.noAmount')}>—</span> : <b><Money cents={r.amountCents} data-testid="audit-entry-amount" /></b>),
    },
    {
      key: 'time',
      header: t('table.time'),
      className: 'muted audit-time',
      render: (r) => <time dateTime={r.at}>{formatEntryTime(r.at, locale)}</time>,
    },
    {
      key: 'verification',
      header: t('table.verification'),
      render: (r) =>
        trusted(r) ? (
          <Chip tone="ok" data-testid="audit-entry-chip" data-verified="true">
            {t('table.verified')}
          </Chip>
        ) : (
          <Chip tone="bad" data-testid="audit-entry-chip" data-verified="false">
            {t('table.untrusted')}
          </Chip>
        ),
    },
  ];

  return (
    <div className="panel" style={{ padding: 0 }}>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.seq}
        rowClassName={(r) => (trusted(r) ? undefined : 'bad')}
        rowTestId={() => 'audit-entry-row'}
        empty={t('table.empty')}
        caption={t('table.caption')}
        data-testid="audit-entry-table"
      />
      {footer}
    </div>
  );
}
