import { useTranslation } from 'react-i18next';
import type { LotSummary } from '@leiloes/shared';
import { Skeleton } from '@/shared/ui';
import { cx } from '@/shared/lib/cx';
import { LotCard } from './LotCard';

export interface LotGridProps {
  lots: LotSummary[];
  onCountdownEnd?: () => void;
  className?: string;
  /** Accessible name of the list (already translated). */
  'aria-label'?: string;
  'data-testid'?: string;
}

/** Responsive grid of LotCards (4 columns on desktop, 2 on mobile). */
export function LotGrid({ lots, onCountdownEnd, className, 'aria-label': ariaLabel, 'data-testid': testId = 'auctions-lot-grid' }: LotGridProps) {
  return (
    <ul className={cx('grid-4', 'lot-grid', className)} aria-label={ariaLabel} data-testid={testId}>
      {lots.map((lot) => (
        <li key={lot.id}>
          <LotCard lot={lot} onCountdownEnd={onCountdownEnd} />
        </li>
      ))}
    </ul>
  );
}

/** Loading placeholder with the same footprint as a LotGrid. */
export function LotGridSkeleton({ count = 4, 'data-testid': testId = 'auctions-lot-grid-skeleton' }: { count?: number; 'data-testid'?: string }) {
  const { t } = useTranslation();
  return (
    <div className="grid-4 lot-grid" role="status" aria-busy="true" aria-label={t('a11y.loading')} data-testid={testId}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <Skeleton className="lot-skeleton-thumb" height="auto" />
          <Skeleton height={14} width="70%" style={{ marginTop: 12 }} />
          <Skeleton height={11} width="45%" style={{ marginTop: 8 }} />
          <Skeleton height={16} width="55%" style={{ marginTop: 12 }} />
        </div>
      ))}
    </div>
  );
}
