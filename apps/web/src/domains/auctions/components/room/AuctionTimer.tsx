import { useTranslation } from 'react-i18next';
import { RULES, type LotRoom } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { Countdown } from '@/shared/ui';
import { formatDateTimeSeconds, formatTime } from './roomFormat';
import './room.css';

export interface AuctionTimerProps {
  room: Pick<LotRoom, 'state' | 'startsAt' | 'endsAt' | 'extendedMs'>;
  /** Set for a few seconds after the lot was extended: shows the "+2 min" badge (BR-TIME-03). */
  extension?: { addedMs: number } | null;
  /** Called once when the running countdown reaches zero (the page re-reads the lot). */
  onEnd?: () => void;
}

/** Countdown that follows the SERVER clock (BR-TIME-04). Hot under 2 minutes, "+2 min" badge on extension, cap note at 10 min (BR-TIME-02). */
export function AuctionTimer({ room, extension, onEnd }: AuctionTimerProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();
  if (room.state === 'CANCELLED') return null;

  const extendedMinutes = Math.round(room.extendedMs / 60_000);
  const capReached = room.extendedMs >= RULES.MAX_TOTAL_EXTENSION_MS;
  const extras = (
    <>
      {room.extendedMs > 0 && (
        <small data-testid="auctions-room-extended-total">{t('room.timer.extendedTotal', { minutes: extendedMinutes })}</small>
      )}
      {capReached && room.state === 'LIVE' && <small data-testid="auctions-room-cap-note">{t('room.timer.capReached')}</small>}
    </>
  );

  if (room.state === 'ENDED') {
    return (
      <div className="timer" data-testid="auctions-room-timer" data-state="ENDED">
        <div>
          <small>{t('room.timer.endedAt')}</small>
          <span className="digits long">
            {formatDateTimeSeconds(room.endsAt, locale)}
          </span>
        </div>
        <div className="timer-side">{extras}</div>
      </div>
    );
  }

  const scheduled = room.state === 'SCHEDULED';
  return (
    <Countdown
      endsAt={scheduled ? room.startsAt : room.endsAt}
      label={scheduled ? t('room.timer.startsIn') : t('room.timer.endsIn')}
      hotBelowMs={scheduled ? 0 : RULES.EXTENSION_WINDOW_MS}
      onEnd={onEnd}
      data-testid="auctions-room-timer"
      data-state={room.state}
      badge={
        <div className="timer-side">
          {extension && (
            <span className="ext" data-testid="auctions-room-extension-badge" role="status">
              {t('room.timer.extendedBadge', { minutes: Math.max(1, Math.round(extension.addedMs / 60_000)) })}
            </span>
          )}
          <small>
            {scheduled
              ? t('room.timer.opensAt', { time: formatDateTimeSeconds(room.startsAt, locale) })
              : t('room.timer.currentEnd', { time: formatTime(room.endsAt, locale) })}
            <br />
            {t('room.timer.serverClock')}
          </small>
          {extras}
        </div>
      }
    />
  );
}
