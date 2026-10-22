import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function NewLotPage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-new-lot">
        <h1 className="page-title">{t('newLot.title')}</h1>
      </div>
    </PageShell>
  );
}
