import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function AuditPage() {
  const { t } = useTranslation('audit');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-audit">
        <h1 className="page-title">{t('audit.title')}</h1>
      </div>
    </PageShell>
  );
}
