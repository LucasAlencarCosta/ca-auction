import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { Spinner } from '@/shared/ui';
import { useAuth } from '../api/auth';
import { safeNext } from '../api/safeNext';
import { AuthLayout } from '../components/AuthLayout';
import { SignUpForm } from '../components/SignUpForm';

export default function SignUpPage() {
  const { t } = useTranslation('auth');
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const next = safeNext(rawNext);

  if (user) return <Navigate to={next} replace />;
  return (
    <PageShell>
      <div data-testid="page-sign-up">
        {loading ? (
          <div className="wrap mt48" style={{ textAlign: 'center' }}>
            <Spinner size="lg" />
          </div>
        ) : (
          <AuthLayout art="time-walk" caption={t('signUp.caption')}>
            <SignUpForm next={rawNext ? next : undefined} />
          </AuthLayout>
        )}
      </div>
    </PageShell>
  );
}
