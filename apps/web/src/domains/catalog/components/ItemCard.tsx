import type { CatalogItem } from '@leiloes/shared';
import { useTranslation } from 'react-i18next';
import { Button, Stage } from '@/shared/ui';
import { ItemAttributeList } from './ItemAttributeList';
import { SourceLink } from './SourceLink';

export interface ItemCardProps {
  item: CatalogItem;
  /** Called when the user picks the item; hidden/disabled when the item is already in an active lot (BR-LOT-10). */
  onChoose?: (item: CatalogItem) => void;
  /** Item comes from a previous search / the viewed-items cache (search API down, BR-EXT-03). */
  fromPrevious?: boolean;
  'data-testid'?: string;
}

/** Attributes already visible in the subtitle ("Set · Year"). */
const SUBTITLE_KEYS = ['set', 'releaseDate'];

/** Catalog item card with image (fallback when missing), translated attributes, source link and the choose action. */
export function ItemCard({ item, onChoose, fromPrevious = false, 'data-testid': testId = 'catalog-item-card' }: ItemCardProps) {
  const { t } = useTranslation('catalog');
  const title = item.title.trim() || t('itemCard.untitled');
  const blocked = item.inActiveLot;
  return (
    <article className="lot" style={{ display: 'flex', flexDirection: 'column' }} data-testid={testId} data-source-id={item.sourceId} aria-label={title}>
      <div style={{ position: 'relative' }}>
        {blocked && (
          <span className="badge" data-testid="catalog-item-in-auction">
            {t('itemCard.inAuction')}
          </span>
        )}
        {!blocked && fromPrevious && (
          <span className="badge sand" data-testid="catalog-item-from-previous">
            {t('itemCard.fromPreviousSearch')}
          </span>
        )}
        <Stage src={item.imageUrl} alt={title} style={{ aspectRatio: '1 / 1.1', padding: 18 }} />
      </div>
      <div className="meta" style={{ marginTop: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div className="name" data-testid="catalog-item-title">
            {title}
          </div>
          {item.subtitle && <div className="sub">{item.subtitle}</div>}
        </div>
      </div>
      <div className="mt8" style={{ fontSize: 12 }}>
        <ItemAttributeList attributes={item.attributes} omit={SUBTITLE_KEYS} limit={2} compact />
      </div>
      <div className="mt8">
        <SourceLink item={item} />
      </div>
      {onChoose && (
        <div className="mt8" style={{ marginTop: 'auto', paddingTop: 8 }}>
          <Button
            variant={blocked || fromPrevious ? 'outline' : 'dark'}
            size="sm"
            block
            disabled={blocked}
            aria-disabled={blocked}
            onClick={() => onChoose(item)}
            data-testid="catalog-item-choose"
          >
            {blocked ? t('itemCard.alreadyInAuction') : fromPrevious ? t('itemCard.chooseShort') : t('itemCard.choose')}
          </Button>
        </div>
      )}
    </article>
  );
}
