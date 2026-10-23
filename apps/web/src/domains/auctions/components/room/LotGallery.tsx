import { useTranslation } from 'react-i18next';
import type { LotRoom } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { Stage } from '@/shared/ui';
import { formatAttributeValue } from './roomFormat';
import './room.css';

export interface LotGalleryProps {
  room: Pick<LotRoom, 'title' | 'imageUrl' | 'attributes' | 'source' | 'sourceUrl'>;
}

/** Item image + attributes (labels translated through `catalog:attributes.<key>`, falling back to the key) + source and credits (BR-EXT). */
export function LotGallery({ room }: LotGalleryProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();
  const sourceName = t(`room.sources.${room.source}`, { defaultValue: room.source.charAt(0).toUpperCase() + room.source.slice(1) });
  return (
    <div className="room-gallery" data-testid="auctions-room-gallery">
      <Stage src={room.imageUrl} alt={room.title} priority data-testid="auctions-room-image" />
      <div className="attrs" data-testid="auctions-room-attributes">
        {room.attributes.map((a) => (
          <div key={a.key} data-testid={`auctions-room-attribute-${a.key}`}>
            <span>{t(`catalog:attributes.${a.key}`, { defaultValue: a.key })}</span>
            <i className="attr-value">{formatAttributeValue(a.key, a.value, locale)}</i>
          </div>
        ))}
        <div data-testid="auctions-room-source">
          <span>{t('room.source')}</span>
          <a className="attr-value" href={room.sourceUrl} target="_blank" rel="noopener noreferrer" data-testid="auctions-room-source-link">
            {sourceName}
          </a>
        </div>
      </div>
      <div className="credit" data-testid="auctions-room-credit">
        {t('room.credit', { source: sourceName })}
      </div>
    </div>
  );
}
