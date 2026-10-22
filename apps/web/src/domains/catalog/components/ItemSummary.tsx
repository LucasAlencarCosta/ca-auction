import type { CatalogItem } from '@leiloes/shared';
import { useTranslation } from 'react-i18next';
import { Stage } from '@/shared/ui';
import { ItemAttributeList } from './ItemAttributeList';
import { SourceLink } from './SourceLink';

export interface ItemSummaryProps {
  item: CatalogItem;
  /** Shows the notice that the item data is copied into the lot (BR-LOT-01). */
  showCopyNotice?: boolean;
  'data-testid'?: string;
}

/** Large item summary (image on the stage, title, subtitle, attributes, source credit) used while creating a lot. */
export function ItemSummary({ item, showCopyNotice = true, 'data-testid': testId = 'catalog-item-summary' }: ItemSummaryProps) {
  const { t } = useTranslation('catalog');
  const title = item.title.trim() || t('itemCard.untitled');
  const source = t(`sources.${item.source}`, { defaultValue: item.source });
  return (
    <div data-testid={testId}>
      <Stage src={item.imageUrl} alt={title} style={{ height: 340 }} />
      <h3 className="mt16" data-testid="catalog-item-title">
        {title}
      </h3>
      {item.subtitle && (
        <div className="muted" style={{ fontSize: 12 }}>
          {item.subtitle}
        </div>
      )}
      <div className="mt8" style={{ fontSize: 12 }}>
        <ItemAttributeList attributes={item.attributes} />
      </div>
      <div className="credit">
        <SourceLink item={item} />
      </div>
      {showCopyNotice && (
        <div className="credit" data-testid="catalog-item-copy-notice">
          {t('itemSummary.copyNotice', { source })}
        </div>
      )}
    </div>
  );
}
