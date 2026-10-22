import { useTranslation } from 'react-i18next';
import type { LotRoom } from '@leiloes/shared';
import { Money } from '@/shared/ui';
import './room.css';

export interface PriceBoxProps {
  room: Pick<LotRoom, 'state' | 'outcome' | 'finalCents' | 'currentBidCents' | 'startingBidCents' | 'minNextBidCents' | 'minIncrementCents' | 'bidCount'>;
}

/** Current bid, minimum accepted now, increment and number of bids. After the close it shows the winning amount. */
export function PriceBox({ room }: PriceBoxProps) {
  const { t } = useTranslation('auctions');
  const sold = room.state === 'ENDED' && room.outcome === 'SOLD' && room.finalCents != null;
  const hasBid = room.currentBidCents != null;
  const label = sold ? t('room.price.sold') : hasBid ? t('room.price.current') : t('room.price.starting');
  const big = sold ? room.finalCents! : (room.currentBidCents ?? room.startingBidCents);
  const open = room.state === 'LIVE' || room.state === 'SCHEDULED';
  return (
    <div className="price-box" data-testid="auctions-price-box">
      <div className="label" style={{ letterSpacing: '.2em' }}>
        {label}
      </div>
      <div className="big" data-testid="auctions-price-current">
        <Money cents={big} />
      </div>
      <div className="stats">
        <div>
          <small>{open ? t('room.price.minNow') : t('room.price.starting')}</small>
          <b data-testid="auctions-price-min">
            <Money cents={open ? room.minNextBidCents : room.startingBidCents} />
          </b>
        </div>
        <div>
          <small>{t('room.price.increment')}</small>
          <b data-testid="auctions-price-increment">
            <Money cents={room.minIncrementCents} />
          </b>
        </div>
        <div>
          <small>{t('room.price.bids')}</small>
          <b data-testid="auctions-price-count">{room.bidCount}</b>
        </div>
      </div>
    </div>
  );
}
