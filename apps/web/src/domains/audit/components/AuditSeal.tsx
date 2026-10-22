import { useTranslation } from 'react-i18next';
import type { AuditStatus } from '@leiloes/shared';
import { useLocale } from '@/shared/i18n';
import { StatusSeal } from '@/shared/ui';
import { formatVerifiedAt } from './auditFormat';

export interface AuditSealProps {
  status: AuditStatus;
  /** Sequence number from which the history stops being trustworthy (BR-AUD-05); only for TAMPERED. */
  firstBrokenSeq: number | null;
  /** ISO time of the verification the server just ran (BR-AUD-02). */
  verifiedAt: string;
  entryCount: number;
}

/** Verdict seal of the public audit: Intact / Tampered, what it means and when it was checked (BR-AUD-02/05). */
export function AuditSeal({ status, firstBrokenSeq, verifiedAt, entryCount }: AuditSealProps) {
  const { t } = useTranslation('audit');
  const locale = useLocale();
  const intact = status === 'INTACT';
  const description = intact
    ? t('seal.intact.text', { entries: entryCount })
    : firstBrokenSeq !== null
      ? t('seal.tampered.text', { seq: firstBrokenSeq })
      : t('seal.tampered.textUnknown');
  return (
    <StatusSeal
      tone={intact ? 'ok' : 'bad'}
      title={t(`seal.${intact ? 'intact' : 'tampered'}.title`)}
      description={
        <>
          <span data-testid="audit-seal-text">{description}</span>
          <div className="hint mt8">
            <time dateTime={verifiedAt} data-testid="audit-verified-at">
              {t('seal.verifiedAt', { at: formatVerifiedAt(verifiedAt, locale) })}
            </time>
          </div>
        </>
      }
      className="mt24"
      data-status={status}
      data-first-broken-seq={firstBrokenSeq ?? undefined}
      data-testid="audit-seal"
    />
  );
}
