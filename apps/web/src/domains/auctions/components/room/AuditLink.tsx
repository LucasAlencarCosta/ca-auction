import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/** Link to the public audit view of the lot (F10). */
export function AuditLink({ lotId }: { lotId: string }) {
  const { t } = useTranslation('auctions');
  return (
    <Link to={`/lots/${lotId}/audit`} className="hint" data-testid="auctions-audit-link">
      {t('room.auditLink')} ›
    </Link>
  );
}
