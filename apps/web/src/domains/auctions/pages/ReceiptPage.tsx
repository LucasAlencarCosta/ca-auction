import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function ReceiptPage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-receipt">
        <h1 className="page-title">{t('receipt.title')}</h1>
      </div>
    </PageShell>
  );
}
