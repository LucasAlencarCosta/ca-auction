import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banner, Spinner } from '@/shared/ui';
import { useAuth } from '../api/auth';

export interface RequirePermissionProps {
  /** Permission key from PERMISSIONS in @leiloes/shared. */
  permission: string;
  children: ReactNode;
  /** Rendered instead of the default FORBIDDEN banner (the router passes a full page with the app chrome). */
  forbidden?: ReactNode;
}

/**
 * Route guard (BR-USER-03, BR-RBAC-06). Visitors go to /sign-in?next=<current path>;
 * signed-in users without the permission see the FORBIDDEN message instead of the page.
 */
export function RequirePermission({ permission, children, forbidden }: RequirePermissionProps) {
  const { user, loading, can } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="wrap mt48" style={{ textAlign: 'center' }} data-testid="auth-guard-loading">
        <Spinner size="lg" />
      </div>
    );
  }
  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  if (!can(permission)) {
    return (
      <>
        {forbidden ?? (
          <div className="wrap mt24" data-testid="auth-forbidden">
            <Banner tone="bad" title={t('common:errors.FORBIDDEN')} />
          </div>
        )}
      </>
    );
  }
  return <>{children}</>;
}
