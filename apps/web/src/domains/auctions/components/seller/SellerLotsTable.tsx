import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { LotState, SellerLotRow } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { formatDateTime } from '@/shared/lib/format';
import { Button, Chip, DataTable, Money, Stage, buttonClass, type ChipTone, type Column } from '@/shared/ui';

const STATE_TONE: Record<LotState, ChipTone> = { LIVE: 'live', SCHEDULED: 'dark', ENDED: 'default', CANCELLED: 'bad' };

export interface SellerLotsTableProps {
  rows: SellerLotRow[];
  loading?: boolean;
  empty?: React.ReactNode;
  onCancel: (lot: SellerLotRow) => void;
}

/** Compact "dd/mm hh:mm" style moment in the active language (full date + time zone in the tooltip). */
function useMoment() {
  const locale = useLocale();
  return (iso: string) => ({
    short: new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)),
    full: formatDateTime(iso, locale),
  });
}

function LotResult({ lot }: { lot: SellerLotRow }) {
  const { t } = useTranslation('auctions');
  const moment = useMoment();
  if (lot.state === 'ENDED' && lot.outcome === 'SOLD' && lot.finalCents != null) {
    return (
      <span data-testid="auctions-seller-result">
        <Chip tone="ok">{t('common:lotOutcome.SOLD')}</Chip> {t('seller.result.soldFor')}{' '}
        <b>
          <Money cents={lot.finalCents} />
        </b>
      </span>
    );
  }
  if (lot.state === 'ENDED') {
    return (
      <span data-testid="auctions-seller-result">
        <Chip>{t('common:lotOutcome.UNSOLD')}</Chip>
      </span>
    );
  }
  if (lot.state === 'SCHEDULED') {
    const m = moment(lot.startsAt);
    return (
      <span title={m.full} style={{ whiteSpace: 'nowrap' }} data-testid="auctions-seller-result">
        {t('seller.result.opensAt', { when: m.short })}
      </span>
    );
  }
  return (
    <span className="muted" data-testid="auctions-seller-result">
      —
    </span>
  );
}

const reasonId = (lot: SellerLotRow) => `seller-cancel-reason-${lot.id}`;
const isCancellable = (lot: SellerLotRow) => lot.state === 'LIVE' || lot.state === 'SCHEDULED';

/** The auctioneer's lots: thumbnail, state, current bid, bids, end, result and actions (audit / cancel). */
export function SellerLotsTable({ rows, loading, empty, onCancel }: SellerLotsTableProps) {
  const { t } = useTranslation('auctions');
  const moment = useMoment();
  const columns: Column<SellerLotRow>[] = [
    {
      key: 'lot',
      header: t('seller.columns.lot'),
      render: (lot) => (
        <div className="row">
          <Stage src={lot.imageUrl} alt={lot.title} size="sm" style={{ width: 44, height: 52, padding: 4, flex: 'none', fontSize: 0 }} />
          <div style={{ minWidth: 0 }}>
            <Link to={`/lots/${lot.id}`} data-testid="auctions-seller-lot-link">
              <b>{lot.title}</b>
            </Link>
            <div className="muted" style={{ fontSize: 12 }}>
              {lot.subtitle}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'state',
      header: t('seller.columns.state'),
      render: (lot) => (
        <Chip tone={STATE_TONE[lot.state]} data-testid="auctions-seller-state">
          {t(`common:lotState.${lot.state}`)}
        </Chip>
      ),
    },
    {
      key: 'current',
      header: t('seller.columns.currentBid'),
      render: (lot) =>
        lot.currentBidCents != null ? (
          <b>
            <Money cents={lot.currentBidCents} />
          </b>
        ) : lot.state === 'CANCELLED' || (lot.state === 'ENDED' && lot.bidCount === 0) ? (
          '—'
        ) : (
          <>
            <Money cents={lot.startingBidCents} /> <span className="muted">{t('seller.startingSuffix')}</span>
          </>
        ),
    },
    { key: 'bids', header: t('seller.columns.bids'), render: (lot) => <span data-testid="auctions-seller-bid-count">{lot.bidCount}</span> },
    {
      key: 'end',
      header: t('seller.columns.end'),
      render: (lot) => {
        const m = moment(lot.endsAt);
        return (
          <span className="muted" style={{ whiteSpace: 'nowrap' }} title={m.full}>
            {m.short}
          </span>
        );
      },
    },
    { key: 'result', header: t('seller.columns.result'), render: (lot) => <LotResult lot={lot} /> },
    {
      key: 'actions',
      header: <span className="sr-only">{t('seller.columns.actions')}</span>,
      className: 'right',
      render: (lot) => (
        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <div className="cluster" style={{ justifyContent: 'flex-end' }}>
            <Link to={`/lots/${lot.id}/audit`} className={buttonClass({ variant: 'outline', size: 'sm' })} data-testid="auctions-seller-audit">
              {t('seller.audit')}
            </Link>
            {isCancellable(lot) && (
              // BR-LOT-08 / UC23: disabled with the reason visible when the lot cannot be cancelled
              <Button
                variant={lot.canCancel ? 'danger' : 'outline'}
                size="sm"
                disabled={!lot.canCancel}
                aria-describedby={lot.canCancel ? undefined : reasonId(lot)}
                onClick={() => onCancel(lot)}
                data-testid="auctions-seller-cancel"
              >
                {t('seller.cancel')}
              </Button>
            )}
          </div>
          {isCancellable(lot) && !lot.canCancel && (
            <div id={reasonId(lot)} className="hint" style={{ fontSize: 11, marginTop: 4 }} data-testid="auctions-seller-cancel-reason">
              {lot.bidCount > 0 ? t('seller.cancelDisabledBids') : t('seller.cancelDisabledOther')}
            </div>
          )}
        </div>
      ),
    },
  ];
  return (
    <div className="panel" style={{ padding: 0 }}>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(lot) => lot.id}
        loading={loading}
        empty={empty}
        rowTestId={() => 'auctions-seller-row'}
        caption={t('seller.tableCaption')}
        data-testid="auctions-seller-table"
      />
    </div>
  );
}
