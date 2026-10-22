import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function ShowcasePage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-showcase">
        <h1 className="page-title">{t('showcase.title')}</h1>
      </div>
    </PageShell>
  );
}
