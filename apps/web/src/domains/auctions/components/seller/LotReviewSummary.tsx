import { RULES, type CatalogItem } from '@leiloes/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/shared/i18n';
import { formatDateTime } from '@/shared/lib/format';
import { KeyValueList, Money, Stage } from '@/shared/ui';
import { formatLotDuration, localTimeZone, resolveEndMs, resolveStartMs, type LotConditions } from '../../api/lotCreateTime';

export interface LotReviewSummaryProps {
  item: CatalogItem;
  conditions: LotConditions;
  /** Server-clock "now" in ms (base for immediate lots). */
  nowMs: number;
}

/** Read-only summary shown before publishing; times carry an explicit time zone (BR-LOT-04). */
export function LotReviewSummary({ item, conditions, nowMs }: LotReviewSummaryProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();
  const startMs = resolveStartMs(conditions, nowMs);
  const endMs = resolveEndMs(conditions);
  const zone = localTimeZone();
  const withZone = (ms: number) => `${formatDateTime(ms, locale)} (${zone})`;
  const title = item.title.trim() || item.sourceId;

  return (
    <div className="panel" data-testid="auctions-review-summary">
      <div className="row" style={{ gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <Stage src={item.imageUrl} alt={title} style={{ width: 130, height: 170, padding: 10, flex: 'none' }} />
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <KeyValueList
            items={[
              { label: t('newLot.review.item'), value: <b>{[title, item.subtitle].filter(Boolean).join(' · ')}</b>, 'data-testid': 'auctions-review-item' },
              {
                label: t('newLot.fields.startingBid'),
                value: conditions.startingBidCents != null && <Money cents={conditions.startingBidCents} />,
                'data-testid': 'auctions-review-starting-bid',
              },
              {
                label: t('newLot.fields.minIncrement'),
                value: conditions.minIncrementCents != null && <Money cents={conditions.minIncrementCents} />,
                'data-testid': 'auctions-review-min-increment',
              },
              {
                label: t('newLot.review.opensAt'),
                value: conditions.startMode === 'NOW' ? <b>{t('newLot.review.opensRightAway')}</b> : startMs != null && <b>{withZone(startMs)}</b>,
                'data-testid': 'auctions-review-starts-at',
              },
              { label: t('newLot.review.endsAt'), value: endMs != null && <b>{withZone(endMs)}</b>, 'data-testid': 'auctions-review-ends-at' },
              {
                label: t('newLot.review.duration'),
                value:
                  startMs != null && endMs != null
                    ? t('newLot.review.durationValue', { duration: formatLotDuration(t, endMs - startMs), minutes: RULES.EXTENSION_WINDOW_MS / 60_000 })
                    : null,
                'data-testid': 'auctions-review-duration',
              },
              ...(conditions.description.trim()
                ? [{ label: t('newLot.review.description'), value: conditions.description.trim(), 'data-testid': 'auctions-review-description' }]
                : []),
            ]}
          />
        </div>
      </div>
    </div>
  );
}
