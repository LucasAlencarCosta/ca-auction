import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function SellerPanelPage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-seller-panel">
        <h1 className="page-title">{t('sellerPanel.title')}</h1>
      </div>
    </PageShell>
  );
}
