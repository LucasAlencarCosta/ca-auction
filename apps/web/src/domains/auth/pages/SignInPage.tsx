import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { Spinner } from '@/shared/ui';
import { useAuth } from '../api/auth';
import { safeNext } from '../api/safeNext';
import { AuthLayout } from '../components/AuthLayout';
import { SignInForm } from '../components/SignInForm';

export default function SignInPage() {
  const { t } = useTranslation('auth');
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const next = safeNext(rawNext);

  if (user) return <Navigate to={next} replace />;
  return (
    <PageShell>
      <div data-testid="page-sign-in">
        {loading ? (
          <div className="wrap mt48" style={{ textAlign: 'center' }}>
            <Spinner size="lg" />
          </div>
        ) : (
          <AuthLayout art="ancestral-recall" caption={t('signIn.caption')}>
            <SignInForm next={rawNext ? next : undefined} />
          </AuthLayout>
        )}
      </div>
    </PageShell>
  );
}
