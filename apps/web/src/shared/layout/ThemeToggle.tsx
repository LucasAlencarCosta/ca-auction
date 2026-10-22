import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { applyTheme, getTheme, type Theme } from '../lib/theme';

export function ThemeToggle() {
  const { t } = useTranslation();
  const [theme, setTheme] = useState<Theme>(getTheme);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  };
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={t('theme.toggle')} aria-pressed={theme === 'dark'} title={t('theme.toggle')} data-testid="layout-theme-toggle">
      <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
    </button>
  );
}
