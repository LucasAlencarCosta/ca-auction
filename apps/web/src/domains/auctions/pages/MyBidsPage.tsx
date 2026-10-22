import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function MyBidsPage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-my-bids">
        <h1 className="page-title">{t('myBids.title')}</h1>
      </div>
    </PageShell>
  );
}
