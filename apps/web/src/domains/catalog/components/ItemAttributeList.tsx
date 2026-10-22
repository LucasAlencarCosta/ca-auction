import type { ItemAttribute } from '@leiloes/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/shared/i18n';
import { formatDate } from '@/shared/lib/format';
import { KeyValueList } from '@/shared/ui';

export interface ItemAttributeListProps {
  attributes: ItemAttribute[];
  /** Keys to leave out (e.g. the ones already shown in the subtitle). */
  omit?: string[];
  /** Show at most this many attributes. */
  limit?: number;
  /** Narrow single-column layout for cards (default: the `.kv` grid). */
  compact?: boolean;
  'data-testid'?: string;
}

/** Translated label/value pairs of a catalog item (labels from `catalog:attributes.<key>`). */
export function ItemAttributeList({
  attributes,
  omit = [],
  limit,
  compact = false,
  'data-testid': testId = 'catalog-item-attributes',
}: ItemAttributeListProps) {
  const { t } = useTranslation('catalog');
  const locale = useLocale();
  const shown = attributes.filter((a) => !omit.includes(a.key)).slice(0, limit);
  if (shown.length === 0) return null;
  const valueOf = (a: ItemAttribute): string => {
    if (a.key === 'releaseDate' && !Number.isNaN(Date.parse(a.value))) return formatDate(a.value, locale);
    if (a.key === 'rarity') return t(`rarity.${a.value}`, { defaultValue: a.value });
    return a.value;
  };
  if (compact) {
    return (
      <div className="attrs" style={{ gridTemplateColumns: '1fr', marginTop: 0, fontSize: 12 }} data-testid={testId}>
        {shown.map((a) => (
          <div key={a.key} data-testid={`catalog-item-attribute-${a.key}`}>
            <span>{t(`attributes.${a.key}`, { defaultValue: a.key })}</span>
            <b style={{ textAlign: 'right', marginLeft: 12, fontWeight: 500 }}>{valueOf(a)}</b>
          </div>
        ))}
      </div>
    );
  }
  return (
    <KeyValueList
      data-testid={testId}
      items={shown.map((a) => ({
        label: t(`attributes.${a.key}`, { defaultValue: a.key }),
        value: valueOf(a),
        'data-testid': `catalog-item-attribute-${a.key}`,
      }))}
    />
  );
}
