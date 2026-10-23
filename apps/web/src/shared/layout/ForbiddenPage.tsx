import { useTranslation } from 'react-i18next';
import { Banner, ButtonLink } from '../ui';
import { PageShell } from './PageShell';

/** Full page shown by the router when a signed-in user lacks the permission of a route. */
export function ForbiddenPage() {
  const { t } = useTranslation();
  return (
    <PageShell title={t('errors.FORBIDDEN')}>
      <div className="wrap mt48" data-testid="page-forbidden">
        <Banner
          tone="bad"
          title={t('errors.FORBIDDEN')}
          action={
            <ButtonLink to="/" size="sm" variant="outline">
              {t('buttons.backToHome')}
            </ButtonLink>
          }
        />
      </div>
    </PageShell>
  );
}
