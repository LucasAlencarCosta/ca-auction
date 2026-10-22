/** Optional dark mode (BR O5): `data-theme` on <html>, persisted to localStorage('theme'). */
export type Theme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'theme';

export function getTheme(): Theme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* storage unavailable */
  }
}

export function initTheme(): void {
  document.documentElement.dataset.theme = getTheme();
}
