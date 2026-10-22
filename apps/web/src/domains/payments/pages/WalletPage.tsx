import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function WalletPage() {
  const { t } = useTranslation('payments');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-wallet">
        <h1 className="page-title">{t('wallet.title')}</h1>
      </div>
    </PageShell>
  );
}
