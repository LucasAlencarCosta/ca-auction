import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { loginSchema } from '@leiloes/shared';
import { Banner, Button, FormField, Input, type FieldError } from '@/shared/ui';
import { ApiClientError } from '@/shared/lib/api';
import { translateError, type TranslatableError } from '@/shared/i18n';
import { apiFieldErrors, zodFieldErrors, type FieldErrors } from '@/shared/lib/validation';
import { useAuth } from '../api/auth';
import { readSessionHint } from '../api/sessionHint';

export interface SignInFormProps {
  /** Preserved so "Create account" keeps the post-login destination. */
  next?: string;
}

export function SignInForm({ next }: SignInFormProps) {
  const { t } = useTranslation('auth');
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  // kept as an error (not a translated string) so it follows the language when it changes
  const [formError, setFormError] = useState<TranslatableError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const lastUser = readSessionHint();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await signIn(parsed.data);
      // the page redirects as soon as the session exists
    } catch (err) {
      const apiErr = err instanceof ApiClientError ? err : undefined;
      if (apiErr?.code === 'VALIDATION_FAILED') setFieldErrors(apiFieldErrors(apiErr.data));
      setFormError(apiErr ?? { code: 'INTERNAL_ERROR' });
    } finally {
      setSubmitting(false);
    }
  }

  const err = (field: string): FieldError | undefined => fieldErrors[field];

  return (
    <form onSubmit={onSubmit} noValidate data-testid="auth-sign-in-form">
      <div className="label">{t('signIn.label')}</div>
      <h2 className="mt8 mb24">{t('signIn.title')}</h2>
      {lastUser && (
        <p className="muted mb16" data-testid="auth-welcome-back" dangerouslySetInnerHTML={{ __html: t('signIn.welcomeBack', { name: lastUser.displayName }) }} />
      )}
      {formError && (
        <Banner tone="bad" className="mb16" data-testid="auth-error">
          {translateError(t, formError)}
        </Banner>
      )}
      <FormField label={t('fields.email')} error={err('email')}>
        <Input type="email" name="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="auth-email" />
      </FormField>
      <FormField label={t('fields.password')} error={err('password')}>
        <Input
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          data-testid="auth-password"
        />
      </FormField>
      <Button type="submit" size="lg" block loading={submitting} className="mt8" data-testid="auth-submit">
        {t('signIn.submit')}
      </Button>
      <p className="hint mt16" style={{ textAlign: 'center' }}>
        {t('signIn.noAccount')}{' '}
        <Link to={next ? `/sign-up?next=${encodeURIComponent(next)}` : '/sign-up'} data-testid="auth-switch-link">
          <b>{t('signIn.createAccount')}</b>
        </Link>
      </p>
    </form>
  );
}
