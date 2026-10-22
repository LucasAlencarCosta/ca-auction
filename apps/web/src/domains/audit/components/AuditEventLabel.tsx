import { useTranslation } from 'react-i18next';
import type { AuditRow } from '@leiloes/shared';
import { Chip, type ChipTone } from '@/shared/ui';
import { minutesFromMs } from './auditFormat';

const TONE: Record<AuditRow['type'], ChipTone> = { BID: 'default', EXTENSION: 'warn', CANCELLED: 'bad', CLOSED: 'dark' };

export interface AuditEventLabelProps {
  row: Pick<AuditRow, 'type' | 'pseudonym' | 'meta'>;
}

/**
 * What happened in one audit entry, built from its `type` and `meta` (the API only speaks English).
 * A bid shows its bidder pseudonym (BR-PRIV-02); extensions, cancellation and closing (BR-AUD-07) show a chip with
 * the event type and a sentence ("+2 min extension", "Lot closed: sold to Bidder 7F3A").
 */
export function AuditEventLabel({ row }: AuditEventLabelProps) {
  const { t } = useTranslation('audit');
  const bidder = row.pseudonym ? t('auctions:bidderPseudonym', { code: row.pseudonym }) : '';

  if (row.type === 'BID') {
    return (
      <span data-testid="audit-event-label" data-type="BID" data-pseudonym={row.pseudonym ?? undefined}>
        {bidder || t('event.BID.unknown')}
      </span>
    );
  }

  let text: string;
  if (row.type === 'EXTENSION') {
    const minutes = minutesFromMs(row.meta?.addedMs);
    text = minutes === null ? t('event.EXTENSION.generic') : t('event.EXTENSION.added', { minutes });
  } else if (row.type === 'CANCELLED') {
    text = t('event.CANCELLED');
  } else {
    const outcome = row.meta?.outcome;
    if (outcome === 'SOLD') text = bidder ? t('event.CLOSED.sold', { bidder }) : t('event.CLOSED.soldAnonymous');
    else if (outcome === 'UNSOLD') text = t('event.CLOSED.unsold');
    else text = t('event.CLOSED.generic');
  }

  return (
    <span className="audit-event" data-testid="audit-event-label" data-type={row.type}>
      <Chip tone={TONE[row.type]}>{t(`common:auditEventType.${row.type}`)}</Chip> <span>{text}</span>
    </span>
  );
}
