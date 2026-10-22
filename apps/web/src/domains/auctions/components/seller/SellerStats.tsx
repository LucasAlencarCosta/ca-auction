import { useTranslation } from 'react-i18next';
import type { SellerPanel } from '@leiloes/shared';
import { Money, Skeleton, StatCard } from '@/shared/ui';

export interface SellerStatsProps {
  panel?: Pick<SellerPanel, 'totalReceivedCents' | 'counts'>;
}

/** Total received + live / scheduled / ended counts (BR-SETTLE-07, BR-WALLET-08). */
export function SellerStats({ panel }: SellerStatsProps) {
  const { t } = useTranslation('auctions');
  const value = (node: React.ReactNode) => (panel ? node : <Skeleton height={32} width={80} />);
  return (
    <div className="cards3 mt24" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }} data-testid="auctions-seller-stats">
      <StatCard
        tone="dark"
        label={t('seller.stats.received')}
        value={value(panel && <Money cents={panel.totalReceivedCents} />)}
        data-testid="auctions-seller-stat-received"
      />
      <StatCard label={t('seller.stats.live')} value={value(panel?.counts.live)} data-testid="auctions-seller-stat-live" />
      <StatCard label={t('seller.stats.scheduled')} value={value(panel?.counts.scheduled)} data-testid="auctions-seller-stat-scheduled" />
      <StatCard label={t('seller.stats.ended')} value={value(panel?.counts.ended)} data-testid="auctions-seller-stat-ended" />
    </div>
  );
}
