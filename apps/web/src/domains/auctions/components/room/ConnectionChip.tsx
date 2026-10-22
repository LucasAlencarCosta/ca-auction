import { useTranslation } from 'react-i18next';
import { RULES } from '@leiloes/shared';
import { cx } from '@/shared/lib/cx';
import type { RoomConnection } from '../../api/roomState';
import './room.css';

/** Connection status of the room: real time (socket), connecting, reconnecting, or the visitors' "periodic updates" label (BR-PERF-03). */
export function ConnectionChip({ connection }: { connection: RoomConnection }) {
  const { t } = useTranslation('auctions');
  const title = connection === 'polling' ? t('room.connection.pollingHint', { seconds: RULES.VISITOR_POLL_MS / 1000 }) : undefined;
  return (
    <span
      className={cx('conn', connection === 'polling' && 'off', connection === 'reconnecting' && 'off', connection === 'connecting' && 'connecting')}
      title={title}
      role="status"
      data-testid="auctions-connection"
      data-state={connection}
    >
      {t(`room.connection.${connection}`)}
    </span>
  );
}
