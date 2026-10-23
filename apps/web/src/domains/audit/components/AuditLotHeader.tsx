import { useTranslation } from 'react-i18next';
import type { AuditView } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { formatDateTime } from '@/shared/lib/format';
import { ButtonLink, Chip, KeyValueList, Money, Stage } from '@/shared/ui';
import './audit.css';

export interface AuditLotHeaderProps {
  lot: AuditView['lot'];
}

/** The audited lot: image, title and its conditions (starting bid, increment, original and current end, state), with a link back to the room. */
export function AuditLotHeader({ lot }: AuditLotHeaderProps) {
  const { t } = useTranslation('audit');
  const locale = useLocale();
  const extended = lot.originalEndsAt !== lot.endsAt;
  return (
    <section className="panel audit-lot mt24" aria-label={t('lot.title')} data-testid="audit-lot">
      <Stage src={lot.imageUrl} alt={lot.title} size="sm" data-testid="audit-lot-image" />
      <div className="audit-lot-body">
        <div className="audit-lot-top">
          <div>
            <h2 className="serif audit-lot-title" data-testid="audit-lot-title">
              {lot.title}
            </h2>
            {lot.subtitle && <div className="muted">{lot.subtitle}</div>}
          </div>
          <div className="cluster">
            <Chip tone={lot.state === 'LIVE' ? 'live' : lot.state === 'CANCELLED' ? 'bad' : 'default'} data-testid="audit-lot-state">
              {t(`common:lotState.${lot.state}`)}
            </Chip>
            <ButtonLink to={`/lots/${lot.id}`} variant="outline" size="sm" data-testid="audit-room-link">
              {t('lot.backToRoom')}
            </ButtonLink>
          </div>
        </div>
        <KeyValueList
          className="audit-lot-conditions"
          data-testid="audit-lot-conditions"
          items={[
            { label: t('lot.startingBid'), value: <Money cents={lot.startingBidCents} />, 'data-testid': 'audit-lot-starting-bid' },
            { label: t('lot.increment'), value: <Money cents={lot.minIncrementCents} />, 'data-testid': 'audit-lot-increment' },
            { label: t('lot.originalEnd'), value: formatDateTime(lot.originalEndsAt, locale), 'data-testid': 'audit-lot-original-end' },
            {
              label: t('lot.currentEnd'),
              value: extended ? `${formatDateTime(lot.endsAt, locale)} ${t('lot.extendedNote')}` : formatDateTime(lot.endsAt, locale),
              'data-testid': 'audit-lot-current-end',
            },
          ]}
        />
      </div>
    </section>
  );
}
