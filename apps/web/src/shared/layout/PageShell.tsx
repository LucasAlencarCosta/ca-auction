import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Footer } from './Footer';
import { Header } from './Header';

/** Standard page chrome: Header + <main> + Footer. Every page renders inside it. */
export function PageShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <>
      <a className="skip-link" href="#main">
        {t('a11y.skipToContent')}
      </a>
      <Header />
      <main id="main" className="page-main" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </>
  );
}
