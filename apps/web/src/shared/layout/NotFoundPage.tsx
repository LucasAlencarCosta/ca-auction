import { useTranslation } from 'react-i18next';
import { ButtonLink, EmptyState } from '../ui';
import { PageShell } from './PageShell';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <PageShell title={t('notFound.title')}>
      <div className="wrap mt48" data-testid="page-not-found">
        <EmptyState
          title={t('notFound.title')}
          description={t('notFound.text')}
          icon={t('notFound.code')}
          action={
            <ButtonLink to="/" data-testid="not-found-home">
              {t('buttons.backToHome')}
            </ButtonLink>
          }
        />
      </div>
    </PageShell>
  );
}
