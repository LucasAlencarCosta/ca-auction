import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Page, WalletEntryView } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { Chip, DataTable, Money, Pagination, type Column } from '@/shared/ui';
import { formatLedgerDate } from './ledgerFormat';
import { ENTRY_TONE, entrySign } from './ledger';
import './wallet.css';

export interface LedgerTableProps {
  /** Current page of entries; undefined while the first page loads. */
  entries?: Page<WalletEntryView>;
  loading?: boolean;
  onPageChange: (page: number) => void;
}

/** Wallet ledger (BR-WALLET-07): date, movement type, description (lot link) and signed amount, newest first, paginated. */
export function LedgerTable({ entries, loading, onPageChange }: LedgerTableProps) {
  const { t } = useTranslation('payments');
  const locale = useLocale();
  // the API already sorts newest first; sorting the page again keeps the order stable if it ever changes
  const rows = [...(entries?.items ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const columns: Column<WalletEntryView>[] = [
    { key: 'date', header: t('ledger.columns.date'), className: 'muted ledger-date', render: (r) => <time dateTime={r.createdAt}>{formatLedgerDate(r.createdAt, locale)}</time> },
    {
      key: 'type',
      header: t('ledger.columns.movement'),
      render: (r) => (
        <Chip tone={ENTRY_TONE[r.type]} data-testid="payments-ledger-type" data-type={r.type}>
          {t(`common:walletEntryType.${r.type}`)}
        </Chip>
      ),
    },
    {
      key: 'description',
      header: t('ledger.columns.description'),
      render: (r) =>
        r.lotId ? (
          <>
            <Link to={`/lots/${r.lotId}`} data-testid="payments-ledger-lot">
              {r.lotTitle ?? t('ledger.lotFallback')}
            </Link>
            {' · '}
            {t(`ledger.detail.${r.type}`)}
          </>
        ) : (
          t(`ledger.detail.${r.type}`)
        ),
    },
    {
      key: 'amount',
      header: t('ledger.columns.amount'),
      align: 'right',
      render: (r) => {
        const sign = entrySign(r.type);
        const cents = Math.abs(r.amountCents);
        return (
          <span className={sign > 0 ? 'pos' : sign < 0 ? 'neg' : undefined} data-testid="payments-ledger-amount" data-sign={sign} data-cents={cents}>
            {sign > 0 ? '+ ' : sign < 0 ? '− ' : ''}
            <Money cents={cents} />
          </span>
        );
      },
    },
  ];

  return (
    <div className="ledger" data-testid="payments-ledger-section">
      <div className="panel" style={{ padding: 0 }}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          rowTestId={() => 'payments-ledger-row'}
          loading={loading}
          empty={
            <span data-testid="payments-ledger-empty-text">
              <b>{t('ledger.emptyTitle')}</b> {t('ledger.emptyText')}
            </span>
          }
          caption={t('ledger.title')}
          data-testid="payments-ledger"
        />
      </div>
      {entries && (
        <Pagination page={entries.page} total={entries.total} pageSize={entries.pageSize} onChange={onPageChange} data-testid="payments-ledger-pagination" />
      )}
      <p className="hint mt16">{t('common:formats.timeZoneNote')}</p>
    </div>
  );
}
