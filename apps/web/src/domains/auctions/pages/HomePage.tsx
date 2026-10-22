import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function HomePage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-home">
        <h1 className="page-title">{t('home.title')}</h1>
      </div>
    </PageShell>
  );
}
