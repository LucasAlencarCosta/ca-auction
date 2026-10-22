import { useTranslation } from 'react-i18next';
import type { LotRoom, ViewerStatus } from '@leiloes/shared';
import { Banner, type BannerTone } from '@/shared/ui';

/** Who is looking at the room: a visitor, a bidder (has `bid.place`) or an auctioneer. */
export type ViewerMode = 'visitor' | 'bidder' | 'auctioneer';

export interface ViewerStatusBannerProps {
  mode: ViewerMode;
  viewer: LotRoom['viewer'];
  currentBidCents: number | null;
  finalCents: number | null;
  /** Available wallet balance (bidders only). */
  availableCents?: number;
}

const TONE: Record<ViewerStatus, BannerTone> = { NONE: 'info', LEADING: 'ok', OUTBID: 'warn', WON: 'ok', LOST: 'info' };

/** The banner under the timer: NONE / LEADING / OUTBID / WON / LOST with the viewer's rank (BR-BID-11, BR-WALLET-03/04). */
export function ViewerStatusBanner({ mode, viewer, currentBidCents, finalCents, availableCents }: ViewerStatusBannerProps) {
  const { t } = useTranslation('auctions');

  if (mode === 'visitor' || mode === 'auctioneer') {
    const key = mode === 'visitor' ? 'visitor' : 'auctioneer';
    return (
      <Banner tone="info" title={t(`room.status.${key}.title`)} data-testid="auctions-viewer-status" data-status={mode.toUpperCase()}>
        {t(`room.status.${key}.body`)}
      </Banner>
    );
  }

  const status: ViewerStatus = viewer?.status ?? 'NONE';
  const rank = viewer?.rank ?? null;
  const title =
    status === 'LEADING' || status === 'OUTBID'
      ? `${t(`common:viewerStatus.${status}`)}${rank ? ` · ${t('room.status.place', { rank })}` : ''}`
      : t(`common:viewerStatus.${status}`);
  const values = {
    mine: viewer?.myHighestCents ?? 0,
    current: currentBidCents ?? 0,
    final: finalCents ?? currentBidCents ?? 0,
    available: availableCents ?? 0,
  };
  const body =
    status === 'NONE' && availableCents === undefined ? t('room.status.NONE.bodyNoBalance') : t(`room.status.${status}.body`, values);
  return (
    <Banner tone={TONE[status]} title={title} data-testid="auctions-viewer-status" data-status={status} data-rank={rank ?? undefined}>
      {body}
    </Banner>
  );
}
