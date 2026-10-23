import { useEffect, useRef } from 'react';
import { matchPath, useLocation, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { markNavigated } from '@/shared/lib/navigationState';
import { hasExplicitTitle, setDocumentMeta } from '@/shared/lib/pageTitle';
import { prefersReducedMotion } from '@/shared/lib/useMediaQuery';

/** Route pattern -> keys in `common:pageTitle.*` / `common:pageDescription.*`. First match wins. Pages may refine it with `<PageShell title=...>`. */
const ROUTE_TITLES: Array<{ path: string; title: string; description?: string }> = [
  { path: '/', title: 'home', description: 'home' },
  { path: '/auctions', title: 'auctions', description: 'auctions' },
  { path: '/lots/:id/audit', title: 'audit' },
  { path: '/lots/:id', title: 'lot' },
  { path: '/receipts/:code', title: 'receipt' },
  { path: '/sign-in', title: 'signIn' },
  { path: '/sign-up', title: 'signUp' },
  { path: '/verification-failed', title: 'verificationFailed' },
  { path: '/wallet', title: 'wallet' },
  { path: '/my-bids', title: 'myBids' },
  { path: '/seller', title: 'sellerPanel' },
  { path: '/seller/items', title: 'sellerItems' },
  { path: '/seller/lots/new', title: 'newLot' },
  { path: '/seller/lots/new/review', title: 'reviewLot' },
];

/** Default `<title>` and meta description for the current route, in the active language (pages may override it). */
export function useRouteTitle(): void {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  useEffect(() => {
    // pages that call usePageTitle (through PageShell) run their effect first and win
    if (hasExplicitTitle()) return;
    const route = ROUTE_TITLES.find((r) => matchPath({ path: r.path, end: true }, pathname));
    setDocumentMeta({
      title: route ? t(`pageTitle.${route.title}`) : undefined,
      siteName: t('app.name'),
      description: route?.description ? t(`pageDescription.${route.description}`) : t('app.tagline'),
    });
  }, [pathname, t, i18n.language]);
}

const SCROLL_KEY = 'scroll-positions';

function readPositions(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/** Waits (a few frames) for lazy content to be tall enough, then scrolls. */
function scrollWhenReady(y: number): void {
  let frames = 0;
  const attempt = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max >= y || frames++ > 40) window.scrollTo({ top: y, behavior: 'auto' });
    else requestAnimationFrame(attempt);
  };
  requestAnimationFrame(attempt);
}

/**
 * Scroll restoration for a SPA with lazy routes: new pages start at the top (or at the #hash target),
 * Back/Forward return to where the user was. Query-string-only changes (filters, pagination) do not scroll.
 */
export function useScrollRestoration(): void {
  const location = useLocation();
  const navigationType = useNavigationType();
  const previousPath = useRef<string | null>(null);
  const initialKey = useRef(location.key);
  const positions = useRef<Record<string, number>>(readPositions());
  const keyRef = useRef(location.key);
  keyRef.current = location.key;

  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        positions.current[keyRef.current] = window.scrollY;
        try {
          sessionStorage.setItem(SCROLL_KEY, JSON.stringify(positions.current));
        } catch {
          /* storage unavailable */
        }
      });
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, []);

  useEffect(() => {
    if (location.key === initialKey.current) {
      // first render (also the StrictMode re-run): the browser restores nothing for us because scrollRestoration is manual
      const saved = navigationType === 'POP' ? positions.current[location.key] : undefined;
      if (saved !== undefined) scrollWhenReady(saved);
      previousPath.current = location.pathname;
      return;
    }
    const samePath = previousPath.current === location.pathname;
    previousPath.current = location.pathname;
    markNavigated();
    if (navigationType === 'POP') {
      const saved = positions.current[location.key];
      if (saved !== undefined) scrollWhenReady(saved);
      return;
    }
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' }));
      return;
    }
    if (!samePath) window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.search, location.hash, location.key, navigationType]);
}

/** Mounted once inside the router: route-level title/meta + scroll restoration. */
export function RouteEffects() {
  useRouteTitle();
  useScrollRestoration();
  return null;
}
