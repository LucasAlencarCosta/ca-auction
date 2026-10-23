import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RULES, registerSchema } from '@leiloes/shared';
import { Banner, Button, FormField, Input, Skeleton, type FieldError } from '@/shared/ui';
import { ApiClientError } from '@/shared/lib/api';
import { translateError, type TranslatableError } from '@/shared/i18n';
import { apiFieldErrors, zodFieldErrors, type FieldErrors } from '@/shared/lib/validation';
import { useAuth } from '../api/auth';
import { useRoles } from '../api/useRoles';
import { RoleSelector } from './RoleSelector';

export interface SignUpFormProps {
  next?: string;
}

export function SignUpForm({ next }: SignUpFormProps) {
  const { t } = useTranslation('auth');
  const { signUp } = useAuth();
  const roles = useRoles();
  const roleNames = (roles.data ?? []).map((r) => r.name);
  const [role, setRole] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  // kept as an error (not a translated string) so it follows the language when it changes
  const [formError, setFormError] = useState<TranslatableError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // preselect the first role once loaded
  useEffect(() => {
    if (!role && roleNames.length > 0) setRole(roleNames[0]!);
  }, [role, roleNames]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = registerSchema.safeParse({ displayName, email, password, role });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await signUp(parsed.data);
    } catch (err) {
      const apiErr = err instanceof ApiClientError ? err : undefined;
      if (apiErr?.code === 'EMAIL_ALREADY_REGISTERED') setFieldErrors({ email: 'errors.EMAIL_ALREADY_REGISTERED' });
      else if (apiErr?.code === 'VALIDATION_FAILED') setFieldErrors(apiFieldErrors(apiErr.data));
      else setFormError(apiErr ?? { code: 'INTERNAL_ERROR' });
    } finally {
      setSubmitting(false);
    }
  }

  const err = (field: string): FieldError | undefined => fieldErrors[field];

  return (
    <form onSubmit={onSubmit} noValidate data-testid="auth-sign-up-form">
      <div className="label">{t('signUp.label')}</div>
      <h2 className="mt8 mb24">{t('signUp.title')}</h2>
      {formError && (
        <Banner tone="bad" className="mb16" data-testid="auth-error">
          {translateError(t, formError)}
        </Banner>
      )}
      {roles.isPending && <Skeleton height={56} className="mb24" data-testid="auth-role-loading" />}
      {roles.isError && (
        <Banner
          tone="warn"
          className="mb24"
          data-testid="auth-roles-error"
          action={
            <Button size="sm" variant="outline" onClick={() => void roles.refetch()}>
              {t('common:buttons.retry')}
            </Button>
          }
        >
          {t('signUp.rolesError')}
        </Banner>
      )}
      {roleNames.length > 0 && <RoleSelector roles={roleNames} value={role} onChange={setRole} disabled={submitting} />}
      {err('role') && (
        <p className="hint err" role="alert">
          {t(typeof err('role') === 'string' ? (err('role') as string) : 'validation.invalid', { ns: 'common' })}
        </p>
      )}
      <FormField label={t('fields.displayName')} error={err('displayName')}>
        <Input name="displayName" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} data-testid="auth-display-name" />
      </FormField>
      <FormField label={t('fields.email')} error={err('email')}>
        <Input type="email" name="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="auth-email" />
      </FormField>
      <FormField label={t('fields.password')} error={err('password')} hint={t('signUp.passwordHint', { min: RULES.MIN_PASSWORD_LENGTH })}>
        <Input
          type="password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          data-testid="auth-password"
        />
      </FormField>
      <Button type="submit" size="lg" block loading={submitting} disabled={roleNames.length === 0} className="mt8" data-testid="auth-submit">
        {t('signUp.submit')}
      </Button>
      <p className="hint mt16" style={{ textAlign: 'center' }}>
        {t('signUp.haveAccount')}{' '}
        <Link to={next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in'} data-testid="auth-switch-link">
          <b>{t('signUp.signIn')}</b>
        </Link>
      </p>
    </form>
  );
}
