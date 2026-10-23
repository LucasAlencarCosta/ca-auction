import { useTranslation } from 'react-i18next';
import type { LotSummary } from '@leiloes/shared';
import { ButtonLink, Countdown, Money, Skeleton, Stage } from '@/shared/ui';

/** The live lot with the nearest end (US-LOT-17). Input order does not matter. */
export function pickFeaturedLot(lots: LotSummary[] | undefined): LotSummary | null {
  const live = (lots ?? []).filter((lot) => lot.state === 'LIVE');
  if (live.length === 0) return null;
  return live.reduce((best, lot) => (Date.parse(lot.endsAt) < Date.parse(best.endsAt) ? lot : best));
}

export interface FeaturedLotProps {
  lot: LotSummary;
  onCountdownEnd?: () => void;
}

/** Home hero: image, title, current bid, time left and the two calls to action (both lead to the room). */
export function FeaturedLot({ lot, onCountdownEnd }: FeaturedLotProps) {
  const { t } = useTranslation('auctions');
  const href = `/lots/${lot.id}`;
  const hasBids = lot.currentBidCents !== null && lot.bidCount > 0;
  return (
    <section className="hero" aria-labelledby="home-featured-title" data-testid="auctions-home-hero" data-lot-id={lot.id}>
      <Stage src={lot.imageUrl} alt={lot.title} priority data-testid="auctions-home-hero-image" />
      <div>
        <div className="label">{t('home.featuredLabel')}</div>
        <h1 className="mt8" id="home-featured-title" data-testid="auctions-home-hero-title">
          {lot.title}
          <br />
          <span className="hero-subtitle">{lot.subtitle}</span>
        </h1>
        <p className="mt16">{hasBids ? t('home.heroText', { bids: lot.bidCount }) : t('home.heroTextNoBids')}</p>
        <div className="bid-line">
          <div>
            <small>{hasBids ? t('home.currentBid') : t('home.startingBid')}</small>
            <b>
              <Money cents={lot.currentBidCents ?? lot.startingBidCents} data-testid="auctions-home-hero-bid" />
            </b>
          </div>
          <div>
            <small>{t('home.endsIn')}</small>
            <b>
              <Countdown variant="inline" endsAt={lot.endsAt} onEnd={onCountdownEnd} data-testid="auctions-home-hero-countdown" />
            </b>
          </div>
        </div>
        <div className="row hero-actions">
          <ButtonLink to={href} size="lg" variant="dark" data-testid="auctions-home-hero-bid-action">
            {t('home.placeBid')}
          </ButtonLink>
          <ButtonLink to={href} size="lg" variant="outline" data-testid="auctions-home-hero-details">
            {t('home.viewDetails')}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

/** Hero shown when no lot is live (and while nothing is known yet). */
export function WelcomeHero() {
  const { t } = useTranslation('auctions');
  return (
    <section className="hero hero-welcome" aria-labelledby="home-welcome-title" data-testid="auctions-home-welcome">
      <div>
        <div className="label">{t('home.welcomeLabel')}</div>
        <h1 className="mt8" id="home-welcome-title">
          {t('home.welcomeTitle')}
        </h1>
        <p className="mt16">{t('home.welcomeText')}</p>
        <div className="row hero-actions">
          <ButtonLink to="/auctions" size="lg" variant="dark" data-testid="auctions-home-browse">
            {t('home.browse')}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

export function FeaturedLotSkeleton() {
  const { t } = useTranslation();
  return (
    <section className="hero" aria-busy="true" aria-label={t('a11y.loading')} data-testid="auctions-home-hero-skeleton">
      <Skeleton height={380} />
      <div>
        <Skeleton width={120} height={12} />
        <Skeleton width="80%" height={40} style={{ marginTop: 16 }} />
        <Skeleton width="60%" height={14} style={{ marginTop: 16 }} />
        <Skeleton width="50%" height={36} style={{ marginTop: 24 }} />
        <Skeleton width={220} height={48} style={{ marginTop: 24 }} />
      </div>
    </section>
  );
}
