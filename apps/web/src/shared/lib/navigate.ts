/**
 * Navigation outside React components (e.g. the API client redirecting on TURNSTILE_FAILED).
 * `app/App.tsx` registers React Router's `navigate` through <NavigatorBridge />.
 */
type Navigator = (to: string, opts?: { replace?: boolean }) => void;

let navigator: Navigator | null = null;

export function setNavigator(fn: Navigator | null): void {
  navigator = fn;
}

export function navigateTo(to: string, opts?: { replace?: boolean }): void {
  if (navigator) navigator(to, opts);
  else if (typeof window !== 'undefined') {
    if (opts?.replace) window.location.replace(to);
    else window.location.assign(to);
  }
}

export function currentPath(): string {
  return typeof window === 'undefined' ? '/' : window.location.pathname;
}
