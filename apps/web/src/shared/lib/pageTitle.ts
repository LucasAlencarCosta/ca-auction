import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Number of mounted `usePageTitle` calls. The route-level default title (app/RouteEffects) yields while a page sets its own. */
let explicitTitles = 0;
export const hasExplicitTitle = (): boolean => explicitTitles > 0;

function setMeta(name: string, content: string | undefined): void {
  if (typeof document === 'undefined' || content === undefined) return;
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = name;
    document.head.appendChild(tag);
  }
  tag.content = content;
}

/** Writes `<title>` ("Page · Site") and the meta description. Both already translated. */
export function setDocumentMeta(opts: { title?: string; siteName: string; description?: string }): void {
  if (typeof document === 'undefined') return;
  document.title = opts.title ? `${opts.title} · ${opts.siteName}` : opts.siteName;
  setMeta('description', opts.description);
}

/**
 * Sets the page title and description for the current page and keeps them in sync with the active language.
 * Pass already-translated strings: `usePageTitle(t('home.title'), t('home.metaDescription'))`.
 * Used by PageShell (`<PageShell title=... description=...>`); pages that do not pass one get the route default.
 */
export function usePageTitle(title?: string, description?: string): void {
  const { t } = useTranslation();
  const siteName = t('app.name');
  const fallbackDescription = t('app.tagline');
  useEffect(() => {
    if (!title) return;
    explicitTitles++;
    setDocumentMeta({ title, siteName, description: description ?? fallbackDescription });
    return () => {
      explicitTitles--;
    };
  }, [title, description, siteName, fallbackDescription]);
}
