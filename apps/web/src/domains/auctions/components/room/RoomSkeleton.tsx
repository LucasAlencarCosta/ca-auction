import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/shared/ui';
import './room.css';

/** Loading placeholder with the room's layout. */
export function RoomSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="room mt24" role="status" aria-busy="true" aria-label={t('a11y.loading')} data-testid="auctions-room-skeleton">
      <Skeleton height={420} />
      <div className="room-skeleton">
        <Skeleton height={20} width={120} />
        <Skeleton height={40} width="70%" />
        <Skeleton height={130} />
        <Skeleton height={80} />
        <Skeleton height={56} />
      </div>
    </div>
  );
}
