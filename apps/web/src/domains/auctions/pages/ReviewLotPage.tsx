import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function ReviewLotPage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-review-lot">
        <h1 className="page-title">{t('reviewLot.title')}</h1>
      </div>
    </PageShell>
  );
}
