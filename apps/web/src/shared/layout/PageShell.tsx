import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { hasNavigated } from '../lib/navigationState';
import { usePageTitle } from '../lib/pageTitle';
import { Footer } from './Footer';
import { Header } from './Header';

export interface PageShellProps {
  children: ReactNode;
  /** Already-translated page title; becomes `<title>` ("Title · Site"). Omit to keep the route default (see app/RouteEffects). */
  title?: string;
  /** Already-translated meta description. */
  description?: string;
}

/** Standard page chrome: skip link + Header + <main> + Footer. Every page renders inside it. */
export function PageShell({ children, title, description }: PageShellProps) {
  const { t } = useTranslation();
  const main = useRef<HTMLElement>(null);
  usePageTitle(title, description);

  // After an in-app navigation, start reading at the new content (a focused <main> also announces the new page to screen readers).
  useEffect(() => {
    if (!hasNavigated()) return;
    const active = document.activeElement;
    const nothingFocused = !active || active === document.body || !document.body.contains(active);
    if (nothingFocused) main.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        {t('a11y.skipToContent')}
      </a>
      <Header />
      <main id="main" ref={main} className="page-main" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </>
  );
}
