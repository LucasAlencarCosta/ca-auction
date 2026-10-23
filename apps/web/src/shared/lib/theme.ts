import { useCallback, useSyncExternalStore } from 'react';

/**
 * Optional dark mode (BR O5, UC25). `data-theme` on <html> drives the CSS tokens.
 * Resolution order: the manual choice in localStorage('theme') -> the OS preference (prefers-color-scheme) -> light.
 * `index.html` runs the same resolution inline before first paint, so there is no flash.
 */
export type Theme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';

/** The manual choice, or null while the user follows the system. */
export function getStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function getSystemTheme(): Theme {
  try {
    return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** The theme that should be shown now. */
export function getTheme(): Theme {
  return getStoredTheme() ?? getSystemTheme();
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

function paint(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}

/** Applies a theme to the document. `persist: false` is used for the system-driven value (it must keep following the OS). */
export function applyTheme(theme: Theme, { persist = true }: { persist?: boolean } = {}): void {
  paint(theme);
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* storage unavailable */
    }
  }
  notify();
}

/** Forgets the manual choice and follows the OS preference again. */
export function clearStoredTheme(): void {
  try {
    localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
  paint(getSystemTheme());
  notify();
}

let watching = false;

/** Subscribes (once) to OS preference changes and to other tabs changing the choice. Safe to call repeatedly. */
function watchExternalChanges(): void {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  const media = window.matchMedia?.(DARK_QUERY);
  media?.addEventListener?.('change', () => {
    if (getStoredTheme() === null) applyTheme(getSystemTheme(), { persist: false });
  });
  window.addEventListener('storage', (event) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      paint(getTheme());
      notify();
    }
  });
}

/** Call once at startup (main.tsx). Re-applies the resolved theme (the inline script in index.html already did) and starts following the OS. */
export function initTheme(): void {
  paint(getTheme());
  watchExternalChanges();
}

function subscribe(listener: () => void): () => void {
  watchExternalChanges();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export interface UseTheme {
  theme: Theme;
  /** True while the user has not made a manual choice (the OS preference is in charge). */
  followsSystem: boolean;
  setTheme: (theme: Theme) => void;
  toggle: () => void;
  useSystem: () => void;
}

/** Reactive theme state backed by the document + localStorage. */
export function useTheme(): UseTheme {
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'light' as Theme);
  const stored = useSyncExternalStore(subscribe, getStoredTheme, () => null);
  const setTheme = useCallback((next: Theme) => applyTheme(next), []);
  const toggle = useCallback(() => applyTheme(getTheme() === 'dark' ? 'light' : 'dark'), []);
  return { theme, followsSystem: stored === null, setTheme, toggle, useSystem: clearStoredTheme };
}
