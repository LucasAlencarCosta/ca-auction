import { useTranslation } from 'react-i18next';
import type { AuditView } from '@leiloes/shared';

export interface AuditResultProps {
  lot: AuditView['lot'];
}

/** One-line final result of the lot (sold, no winner, cancelled) or where it stands while it is still running. */
export function AuditResult({ lot }: AuditResultProps) {
  const { t } = useTranslation('audit');
  const bidder = lot.winnerPseudonym ? t('auctions:bidderPseudonym', { code: lot.winnerPseudonym }) : '';
  let text: string;
  if (lot.state === 'CANCELLED') text = t('result.cancelled');
  else if (lot.state === 'SCHEDULED') text = t('result.scheduled');
  else if (lot.state === 'LIVE') text = lot.currentBidCents === null ? t('result.liveNoBids') : t('result.live', { amount: lot.currentBidCents });
  else if (lot.outcome === 'SOLD' && lot.finalCents !== null) text = bidder ? t('result.sold', { amount: lot.finalCents, bidder }) : t('result.soldAnonymous', { amount: lot.finalCents });
  else if (lot.outcome === 'UNSOLD') text = t('result.unsold');
  else text = t('result.ended');
  return (
    <p className="audit-result muted" data-testid="audit-result" data-state={lot.state} data-outcome={lot.outcome ?? undefined}>
      {text}
    </p>
  );
}
