import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function ItemSearchPage() {
  const { t } = useTranslation('catalog');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-item-search">
        <h1 className="page-title">{t('itemSearch.title')}</h1>
      </div>
    </PageShell>
  );
}
