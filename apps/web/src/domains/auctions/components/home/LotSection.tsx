import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { LotSummary } from '@leiloes/shared';
import { EmptyState } from '@/shared/ui';
import { LotGrid, LotGridSkeleton } from '../LotCard';
import type { LotArea } from '../../api/endpoints';

export interface LotSectionProps {
  area: LotArea;
  /** Section heading (already translated). */
  title: string;
  lots: LotSummary[] | undefined;
  /** Total lots in the area (for the "see all" link). */
  total?: number;
  loading?: boolean;
  emptyTitle: ReactNode;
  emptyText: ReactNode;
  limit?: number;
  onCountdownEnd?: () => void;
}

/** One home section (Live / Scheduled / Recently ended): heading, "see all", grid, skeleton or empty state. */
export function LotSection({ area, title, lots, total, loading, emptyTitle, emptyText, limit = 4, onCountdownEnd }: LotSectionProps) {
  const { t } = useTranslation();
  const id = `home-section-${area}`;
  const visible = (lots ?? []).slice(0, limit);
  return (
    <section className="section" aria-labelledby={id} data-testid={`auctions-home-section-${area}`}>
      <div className="section-head">
        <h2 className="label home-section-title" id={id}>
          {title}
        </h2>
        {(total ?? visible.length) > 0 && (
          <Link to={`/auctions?area=${area}`} className="home-see-all" data-testid={`auctions-home-see-all-${area}`}>
            {t('buttons.seeAll')}
            {total !== undefined ? ` (${total})` : ''}
          </Link>
        )}
      </div>
      {loading && !lots ? (
        <LotGridSkeleton count={limit} data-testid={`auctions-home-skeleton-${area}`} />
      ) : visible.length > 0 ? (
        <LotGrid lots={visible} onCountdownEnd={onCountdownEnd} aria-label={title} data-testid={`auctions-home-grid-${area}`} />
      ) : (
        <EmptyState title={emptyTitle} description={emptyText} data-testid={`auctions-home-empty-${area}`} />
      )}
    </section>
  );
}
