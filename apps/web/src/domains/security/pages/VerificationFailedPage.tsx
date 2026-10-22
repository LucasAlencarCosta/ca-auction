import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { Banner, Button, ButtonLink } from '@/shared/ui';
import { retryVerification } from '../api/verificationFailure';

/** Shown when Turnstile fails (BR-SEC-06): simple message, nothing was sent, and a retry. */
export default function VerificationFailedPage() {
  const { t } = useTranslation('security');
  const navigate = useNavigate();
  const [retrying, setRetrying] = useState(false);
  const [stillFailing, setStillFailing] = useState(false);

  async function retry() {
    setRetrying(true);
    setStillFailing(false);
    try {
      await retryVerification();
      navigate('/', { replace: true });
    } catch {
      setStillFailing(true);
    } finally {
      setRetrying(false);
    }
  }

  return (
    <PageShell>
      <div className="wrap-narrow" data-testid="page-verification-failed">
        <div className="panel verification-fail" style={{ marginTop: 72, padding: 48 }}>
          <div
            aria-hidden="true"
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: 'var(--amber-bg)',
              color: 'var(--amber)',
              display: 'grid',
              placeItems: 'center',
              margin: '0 auto 16px',
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
            </svg>
          </div>
          <h2>{t('failed.title')}</h2>
          <p className="muted mt8">{t('failed.text')}</p>
          {stillFailing && (
            <Banner tone="bad" className="mt16" data-testid="security-still-failing">
              {t('common:errors.TURNSTILE_FAILED')}
            </Banner>
          )}
          <div className="row mt24" style={{ justifyContent: 'center' }}>
            <Button onClick={() => void retry()} loading={retrying} data-testid="security-retry">
              {t('common:buttons.retry')}
            </Button>
            <ButtonLink to="/auctions" variant="outline" data-testid="security-back">
              {t('failed.back')}
            </ButtonLink>
          </div>
          <p className="hint mt24" data-testid="security-reason-code">
            {t('failed.reasonCode', { code: 'TURNSTILE_FAILED' })}
          </p>
        </div>
      </div>
    </PageShell>
  );
}
