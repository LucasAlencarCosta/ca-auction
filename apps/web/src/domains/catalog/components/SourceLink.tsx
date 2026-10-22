import type { CatalogItem } from '@leiloes/shared';
import { useTranslation } from 'react-i18next';

/** Credit + link to the item at its source (BR-EXT-06). */
export function SourceLink({ item }: { item: Pick<CatalogItem, 'source' | 'sourceUrl'> }) {
  const { t } = useTranslation('catalog');
  const source = t(`sources.${item.source}`, { defaultValue: item.source });
  return (
    <a
      href={item.sourceUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="hint"
      style={{ textDecoration: 'underline' }}
      data-testid="catalog-item-source-link"
    >
      {t('itemCard.viewAtSource', { source })}
    </a>
  );
}
