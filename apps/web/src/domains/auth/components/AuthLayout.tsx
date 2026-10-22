import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface AuthLayoutProps {
  /** Image under /art (served from public/). */
  art: string;
  caption: ReactNode;
  children: ReactNode;
}

/** Split screen of the sign-in / sign-up pages (design: `.auth`). */
export function AuthLayout({ art, caption, children }: AuthLayoutProps) {
  const { t } = useTranslation('auth');
  return (
    <div className="auth">
      <div className="art">
        <img src={`/art/${art}.jpg`} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
        <div className="cap">{caption}</div>
      </div>
      <div className="form">
        {children}
        <p className="hint mt24" style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
          </svg>
          {t('antiBot')}
        </p>
      </div>
    </div>
  );
}
