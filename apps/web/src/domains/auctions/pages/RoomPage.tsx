import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { useWallet } from '@/domains/payments';
import { translateError } from '@/shared/i18n';
import { ApiClientError } from '@/shared/lib/api';
import { PageShell } from '@/shared/layout';
import { Banner, Button, ButtonLink, Chip, EmptyState, type ChipTone } from '@/shared/ui';
import { useExtensionNotice } from '../api/roomExtension';
import { useLiveRoom } from '../api/roomQueries';
import { parseRestoredAmount } from '../api/roomState';
import {
  AuctionTimer,
  BidForm,
  BidHistory,
  ConnectionChip,
  LotGallery,
  PriceBox,
  ResultPanel,
  RoomSkeleton,
  ViewerStatusBanner,
  type ViewerMode,
} from '../components/room';
import '../components/room/room.css';

const STATE_TONE: Record<string, ChipTone> = { LIVE: 'live', SCHEDULED: 'default', ENDED: 'default', CANCELLED: 'bad' };

/** /lots/:id - the live room: realtime for signed-in users, periodic updates for visitors (BR-PERF-03). Thin: logic lives in api/ and components/room. */
export default function RoomPage() {
  const { t } = useTranslation('auctions');
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const { user, loading: authLoading, can } = useAuth();
  const wallet = useWallet();
  const { query, room, connection } = useLiveRoom(id);
  const extension = useExtensionNotice(room);
  const restoredAmount = parseRestoredAmount(params.get('amount'));

  const body = (() => {
    if (authLoading || (query.isPending && !room)) return <RoomSkeleton />;
    if (!room) {
      const notFound = query.error instanceof ApiClientError && query.error.code === 'LOT_NOT_FOUND';
      return (
        <EmptyState
          className="mt32"
          title={notFound ? t('room.notFound.title') : t('room.error.title')}
          description={notFound ? translateError(t, { code: 'LOT_NOT_FOUND' }) : translateError(t, query.error instanceof ApiClientError ? query.error : { code: 'INTERNAL_ERROR' })}
          action={
            notFound ? (
              <ButtonLink to="/auctions" variant="dark" data-testid="auctions-room-back">
                {t('common:buttons.backToAuctions')}
              </ButtonLink>
            ) : (
              <Button variant="dark" onClick={() => void query.refetch()} loading={query.isFetching} data-testid="auctions-room-retry">
                {t('common:buttons.retry')}
              </Button>
            )
          }
          data-testid={notFound ? 'auctions-room-not-found' : 'auctions-room-error'}
        />
      );
    }

    const mode: ViewerMode = !user ? 'visitor' : can(PERMISSIONS.BID_PLACE) ? 'bidder' : 'auctioneer';
    const open = room.state === 'LIVE' || room.state === 'SCHEDULED';
    return (
      <>
        <div className="crumbs">
          <Link to="/auctions">{t('common:nav.auctions')}</Link> &nbsp;/&nbsp; {t(`common:lotState.${room.state}`)} &nbsp;/&nbsp; {room.title}
        </div>
        {query.isError && (
          <Banner tone="warn" className="mb16" data-testid="auctions-room-stale">
            {t('room.stale')}
          </Banner>
        )}
        <div className="room">
          <LotGallery room={room} />
          <div className="room-info">
            <div className="room-intro">
              <div className="row between room-head">
                <Chip tone={STATE_TONE[room.state]} data-testid="auctions-room-state" data-state={room.state}>
                  {room.state === 'LIVE' && <span aria-hidden="true">●</span>}
                  {t(`common:lotState.${room.state}`)}
                </Chip>
                {open && <ConnectionChip connection={connection} />}
              </div>
              <h1 className="mt8" data-testid="auctions-room-title">
                {room.title}
              </h1>
              <div className="muted room-seller" data-testid="auctions-room-subtitle">
                {[room.subtitle, t('room.seller', { name: room.sellerName })].filter(Boolean).join(' · ')}
              </div>
              {room.description && <p className="mt8" data-testid="auctions-room-description">{room.description}</p>}
            </div>
            <div className="mt16">
              <PriceBox room={room} />
            </div>
            {room.state !== 'CANCELLED' && (
              <div className="mt16">
                <AuctionTimer room={room} extension={extension} onEnd={() => void query.refetch()} />
              </div>
            )}
            {open && (
              <div className="mt16">
                {connection === 'reconnecting' && mode !== 'visitor' ? (
                  <Banner tone="warn" title={t('room.reconnecting.title')} data-testid="auctions-reconnecting-banner">
                    {t('room.reconnecting.body')}
                  </Banner>
                ) : (
                  <ViewerStatusBanner
                    mode={mode}
                    viewer={room.viewer}
                    currentBidCents={room.currentBidCents}
                    finalCents={room.finalCents}
                    availableCents={wallet.data?.availableCents}
                  />
                )}
              </div>
            )}
            <div className="mt24 room-slot">
              {open ? <BidForm key={room.id} room={room} connection={connection} initialAmountCents={restoredAmount} /> : <ResultPanel room={room} />}
            </div>
          </div>
        </div>
        <BidHistory lotId={room.id} history={room.history} viewerPseudonym={room.viewer?.pseudonym} />
      </>
    );
  })();

  return (
    <PageShell>
      <div className="wrap" data-testid="page-room">
        {body}
      </div>
    </PageShell>
  );
}
