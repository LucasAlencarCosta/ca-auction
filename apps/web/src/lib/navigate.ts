/**
 * Navegação fora de componentes (ex.: api.ts ao receber TURNSTILE_FALHOU).
 * O App registra o `navigate` do React Router via <NavigatorBridge/>.
 */
type Navigator = (to: string, opts?: { replace?: boolean }) => void;

let navigator: Navigator | null = null;

export function setNavigator(fn: Navigator | null) {
  navigator = fn;
}

export function navigateTo(to: string, opts?: { replace?: boolean }) {
  if (navigator) navigator(to, opts);
  else if (typeof window !== 'undefined') {
    if (opts?.replace) window.location.replace(to);
    else window.location.assign(to);
  }
}

export function currentPath(): string {
  return typeof window === 'undefined' ? '/' : window.location.pathname;
}
