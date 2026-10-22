import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { i18n, initI18n } from '@/shared/i18n';

// Tests run in English by default; individual tests switch language through setLocale/i18n.changeLanguage.
initI18n('en');

afterEach(async () => {
  cleanup(); // unmount first so the language reset below does not re-render mounted components outside act()
  await i18n.changeLanguage('en');
  localStorage.clear();
  document.documentElement.dataset.theme = 'light';
});
