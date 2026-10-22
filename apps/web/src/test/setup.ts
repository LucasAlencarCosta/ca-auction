import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { initI18n } from '@/shared/i18n';

// Tests run in English by default; individual tests switch language through i18n.changeLanguage.
initI18n('en');

afterEach(() => {
  cleanup();
});
