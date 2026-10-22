import { useTranslation } from 'react-i18next';
import type { LotRoom } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { Banner, ButtonLink } from '@/shared/ui';
import { CopyLinkButton } from './CopyLinkButton';
import { formatDateTimeSeconds } from './roomFormat';
import './room.css';

export interface ResultPanelProps {
  room: LotRoom;
}

/** What happened to a closed or cancelled lot (BR-SETTLE-01/02, US-SET-11). Renders nothing for lots that are still open. */
export function ResultPanel({ room }: ResultPanelProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();

  if (room.state === 'CANCELLED') {
    return (
      <Banner tone="warn" title={t('room.result.cancelledTitle')} data-testid="auctions-room-cancelled">
        {t('room.result.cancelledBody')}
      </Banner>
    );
  }
  if (room.state !== 'ENDED') return null;

  const closedAt = formatDateTimeSeconds(room.endsAt, locale);
  if (room.outcome !== 'SOLD' || room.finalCents == null) {
    return (
      <div className="panel dark result-panel" data-testid="auctions-result-panel" data-outcome="UNSOLD">
        <div className="label" style={{ color: '#c9a24a' }}>{t('room.result.label')}</div>
        <h2 style={{ margin: '8px 0 4px', color: '#f7f4ec' }}>{t('room.result.unsoldTitle')}</h2>
        <p style={{ color: '#d8d0b9' }}>{t('room.result.unsoldBody')}</p>
      </div>
    );
  }

  const won = room.viewer?.status === 'WON';
  const receiptPath = room.receiptCode ? `/receipts/${room.receiptCode}` : null;
  return (
    <div className="panel dark result-panel" data-testid="auctions-result-panel" data-outcome="SOLD" data-won={won}>
      <div className="label" style={{ color: '#c9a24a' }}>{t('room.result.label')}</div>
      {won ? (
        <>
          <h2 style={{ margin: '8px 0 4px', color: '#f7f4ec' }}>{t('room.result.wonTitle')}</h2>
          <p style={{ color: '#d8d0b9' }} data-testid="auctions-result-amount" data-cents={room.finalCents}>
            {t('room.result.wonBody', { amount: room.finalCents, time: closedAt })}
          </p>
          {receiptPath ? (
            <div className="row">
              <ButtonLink to={receiptPath} variant="gold" data-testid="auctions-result-receipt-link">
                {t('room.result.viewReceipt')}
              </ButtonLink>
              <CopyLinkButton path={receiptPath} variant="ghost" size="md" data-testid="auctions-result-copy-link" />
            </div>
          ) : (
            <p className="hint" style={{ color: '#b9b19a' }} data-testid="auctions-result-receipt-pending">
              {t('room.result.receiptPending')}
            </p>
          )}
        </>
      ) : (
        <>
          <h2 style={{ margin: '8px 0 4px', color: '#f7f4ec' }}>
            {t('room.result.soldTitle', { bidder: t('bidderPseudonym', { code: room.winnerPseudonym ?? '' }) })}
          </h2>
          <p style={{ color: '#d8d0b9' }} data-testid="auctions-result-amount" data-cents={room.finalCents}>
            {t('room.result.soldBody', { amount: room.finalCents, time: closedAt })}
            {room.viewer?.status === 'LOST' && <> {t('room.result.lostNote')}</>}
          </p>
        </>
      )}
    </div>
  );
}
