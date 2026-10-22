import { useTranslation } from 'react-i18next';
import type { ViewerStatus } from '@leiloes/shared';
import { Chip, type ChipTone } from '@/shared/ui';

const TONE: Record<ViewerStatus, ChipTone> = { NONE: 'default', LEADING: 'ok', OUTBID: 'warn', WON: 'dark', LOST: 'bad' };

export interface MyBidStatusChipProps {
  status: ViewerStatus;
  rank: number | null;
}

/** LEADING / OUTBID / WON / LOST with the rank when the lot is still running (BR-BID-11). */
export function MyBidStatusChip({ status, rank }: MyBidStatusChipProps) {
  const { t } = useTranslation('auctions');
  const label = t(`myBids.status.${status}`);
  const withRank = rank && (status === 'LEADING' || status === 'OUTBID');
  return (
    <Chip tone={TONE[status]} data-testid="auctions-my-bid-status" data-status={status} data-rank={rank ?? undefined}>
      {withRank ? t('myBids.statusWithRank', { status: label, rank }) : label}
    </Chip>
  );
}
