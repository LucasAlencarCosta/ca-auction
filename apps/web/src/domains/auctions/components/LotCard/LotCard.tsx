import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { LotSummary } from '@leiloes/shared';
import { ButtonLink, Countdown, Money, Stage } from '@/shared/ui';
import { cx } from '@/shared/lib/cx';
import { PseudonymLabel } from './PseudonymLabel';
import './lotCard.css';

export type LotCardVariant = 'live' | 'scheduled' | 'ended';

/** Card variant that matches a lot state (cancelled lots are shown like ended ones). */
export function variantFor(state: LotSummary['state']): LotCardVariant {
  if (state === 'LIVE') return 'live';
  if (state === 'SCHEDULED') return 'scheduled';
  return 'ended';
}

export interface LotCardProps {
  lot: LotSummary;
  /** Defaults to the variant implied by `lot.state`. */
  variant?: LotCardVariant;
  /** Called once when the live countdown reaches zero (callers usually refetch the showcase). */
  onCountdownEnd?: () => void;
  className?: string;
  'data-testid'?: string;
}

const ClockIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

/**
 * Showcase card (BR-LOT-05): live = countdown + current bid, scheduled = start time + starting bid,
 * ended = result (sold to a pseudonym, or no bids). The image falls back when the source URL fails (BR-EXT-04).
 */
export function LotCard({ lot, variant, onCountdownEnd, className, 'data-testid': testId = 'auctions-lot-card' }: LotCardProps) {
  const { t } = useTranslation('auctions');
  const { t: tc } = useTranslation();
  const kind = variant ?? variantFor(lot.state);
  const href = `/lots/${lot.id}`;
  const hasBids = lot.currentBidCents !== null && lot.bidCount > 0;
  const shownBid = lot.currentBidCents ?? lot.startingBidCents;

  return (
    <article className={cx('lot', className)} data-testid={testId} data-lot-id={lot.id} data-state={lot.state} data-variant={kind}>
      <div className="thumb">
        {kind === 'live' && (
          <span className="badge" data-testid={`${testId}-badge`}>
            <ClockIcon />
            <span className="sr-only">{t('lotCard.timeLeft')}: </span>
            <Countdown variant="inline" endsAt={lot.endsAt} onEnd={onCountdownEnd} data-testid={`${testId}-countdown`} />
          </span>
        )}
        {kind === 'scheduled' && (
          <span className="badge dark" data-testid={`${testId}-badge`}>
            <time dateTime={lot.startsAt} data-testid={`${testId}-starts-at`}>
              {t('lotCard.opens', { startsAt: lot.startsAt })}
            </time>
          </span>
        )}
        {kind === 'ended' && (
          <span className="badge sand" data-testid={`${testId}-badge`}>
            {tc(`lotState.${lot.state === 'CANCELLED' ? 'CANCELLED' : 'ENDED'}`)}
          </span>
        )}
        <Link to={href} className="thumb-link" tabIndex={-1} aria-hidden="true">
          <Stage src={lot.imageUrl} alt={lot.title} size="sm" data-testid={`${testId}-image`} />
        </Link>
      </div>

      <div className="meta" style={{ marginTop: 12 }}>
        <div>
          <Link to={href} className="name" data-testid={`${testId}-link`}>
            <span data-testid={`${testId}-title`}>{lot.title}</span>
          </Link>
          <div className="sub" data-testid={`${testId}-subtitle`}>
            {lot.subtitle}
          </div>
        </div>
      </div>

      {kind !== 'ended' && (
        <div className="meta">
          <div>
            <div className="sub">
              {hasBids ? t('lotCard.currentBid') : t('lotCard.startingBid')}
              {kind === 'live' && (
                <>
                  {' · '}
                  <span data-testid={`${testId}-bid-count`} data-count={lot.bidCount}>
                    {lot.bidCount > 0 ? t('lotCard.bidCount', { bids: lot.bidCount }) : t('lotCard.noBids')}
                  </span>
                </>
              )}
            </div>
            <div className="price">
              <Money cents={shownBid} data-testid={`${testId}-bid`} />
            </div>
          </div>
          {kind === 'live' ? (
            <ButtonLink to={href} size="sm" variant="dark" data-testid={`${testId}-action`}>
              {t('lotCard.placeBid')}
            </ButtonLink>
          ) : (
            <ButtonLink to={href} size="sm" variant="outline" data-testid={`${testId}-action`}>
              {t('lotCard.viewLot')}
            </ButtonLink>
          )}
        </div>
      )}

      {kind === 'ended' && (
        <div className="meta">
          <div className="result" data-testid={`${testId}-result`} data-outcome={lot.outcome ?? 'NONE'}>
            {lot.outcome === 'SOLD' && lot.winnerPseudonym ? (
              <>
                {t('lotCard.soldTo')} <b><PseudonymLabel code={lot.winnerPseudonym} /></b>
                <br />
                <Money cents={lot.finalCents ?? shownBid} data-testid={`${testId}-bid`} />
              </>
            ) : lot.state === 'CANCELLED' ? (
              <b>{tc('lotState.CANCELLED')}</b>
            ) : (
              <>
                <b>{t('lotCard.noBidsShort')}</b> · {t('lotCard.noWinner')}
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
