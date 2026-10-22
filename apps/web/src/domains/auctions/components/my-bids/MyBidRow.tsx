import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MyBidItem } from '@leiloes/shared';
import { formatDateTime } from '@/shared/lib/format';
import { ButtonLink, Countdown, Money, Stage } from '@/shared/ui';
import { CopyLinkButton } from '../room/CopyLinkButton';
import { MyBidStatusChip } from './MyBidStatusChip';
import './myBids.css';

export interface MyBidRowProps {
  item: MyBidItem;
  tab: 'participating' | 'history';
}

/** One lot the user bid on: thumbnail, status + rank, amounts, countdown while live, and the actions that fit the status. */
export function MyBidRow({ item, tab }: MyBidRowProps) {
  const { t } = useTranslation('auctions');
  const roomPath = `/lots/${item.id}`;
  const receiptPath = item.receiptCode ? `/receipts/${item.receiptCode}` : null;
  const live = item.state === 'LIVE';
  const finalCents = item.finalCents ?? item.currentBidCents ?? 0;

  const detail = (() => {
    switch (item.viewerStatus) {
      case 'WON':
        return (
          <>
            {t('myBids.row.soldFor')} <b><Money cents={finalCents} /></b> · {formatDateTime(item.endsAt)}
          </>
        );
      case 'LOST':
        return (
          <>
            {t('myBids.row.finalAmount')} <b><Money cents={finalCents} /></b> · {t('myBids.row.yourHighest')} <Money cents={item.myHighestCents} />
          </>
        );
      case 'OUTBID':
        return (
          <>
            {t('myBids.row.yourHighest')} <b><Money cents={item.myHighestCents} /></b> · {t('myBids.row.currentBid')}{' '}
            <b><Money cents={item.currentBidCents ?? item.myHighestCents} /></b>
            {live && <EndsIn endsAt={item.endsAt} />}
          </>
        );
      default:
        return (
          <>
            {t('myBids.row.currentBid')} <b><Money cents={item.currentBidCents ?? item.myHighestCents} /></b>
            {live && <EndsIn endsAt={item.endsAt} />}
          </>
        );
    }
  })();

  return (
    <div className="panel row my-bid" data-testid="auctions-my-bid-row" data-lot-id={item.id} data-status={item.viewerStatus}>
      <Stage src={item.imageUrl} alt={item.title} size="sm" />
      <div className="grow info">
        <div className="row title-row">
          <Link to={roomPath} data-testid="auctions-my-bid-title">
            {item.title}
          </Link>
          <MyBidStatusChip status={item.viewerStatus} rank={item.rank} />
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          {item.subtitle}
        </div>
        <div className="detail" data-testid="auctions-my-bid-detail">
          {detail}
        </div>
      </div>
      <div className="row actions">
        {tab === 'participating' ? (
          <ButtonLink to={roomPath} size="sm" variant={item.viewerStatus === 'OUTBID' ? 'outline' : 'dark'} data-testid="auctions-my-bid-room-link">
            {item.viewerStatus === 'OUTBID' ? t('myBids.actions.bidAgain') : t('myBids.actions.goToRoom')}
          </ButtonLink>
        ) : (
          <>
            {item.viewerStatus === 'WON' && receiptPath && (
              <>
                <ButtonLink to={receiptPath} size="sm" variant="dark" data-testid="auctions-my-bid-receipt">
                  {t('myBids.actions.viewReceipt')}
                </ButtonLink>
                <CopyLinkButton path={receiptPath} data-testid="auctions-my-bid-copy-link" />
              </>
            )}
            {item.viewerStatus === 'LOST' && (
              <ButtonLink to={`${roomPath}/audit`} size="sm" variant="outline" data-testid="auctions-my-bid-audit-link">
                {t('myBids.actions.viewAudit')}
              </ButtonLink>
            )}
            <ButtonLink to={roomPath} size="sm" variant="outline" data-testid="auctions-my-bid-room-link">
              {t('myBids.actions.goToRoom')}
            </ButtonLink>
          </>
        )}
      </div>
    </div>
  );
}

function EndsIn({ endsAt }: { endsAt: string }) {
  const { t } = useTranslation('auctions');
  return (
    <>
      {' '}
      · {t('myBids.row.endsIn')} <b><Countdown variant="inline" endsAt={endsAt} data-testid="auctions-my-bid-countdown" /></b>
    </>
  );
}
