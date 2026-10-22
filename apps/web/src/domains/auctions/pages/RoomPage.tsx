import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';

export default function RoomPage() {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid="page-room">
        <h1 className="page-title">{t('room.title')}</h1>
      </div>
    </PageShell>
  );
}
