import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from '@leiloes/shared';
import { formatDateTime, formatMoney } from '../lib/format';
import { activeLocale, i18n, isLocale, LOCALE_STORAGE_KEY, toSupportedLocale } from './instance';
import { namespaces, resources } from './resources';

export { i18n, activeLocale, isLocale, toSupportedLocale, LOCALE_STORAGE_KEY } from './instance';
export { errorKey, translateError, type TranslatableError } from './errors';
export { useLocale } from './useLocale';

let initialized = false;

function applyHtmlLang(lng: string | undefined): void {
  if (typeof document !== 'undefined') document.documentElement.lang = toSupportedLocale(lng);
}

/**
 * Initializes i18next once (synchronously: resources are bundled).
 * Detection order: localStorage('locale') -> navigator -> fallback 'en'. The choice is persisted and mirrored on <html lang>.
 * Pass `forceLocale` (tests) to skip detection.
 */
export function initI18n(forceLocale?: Locale): typeof i18n {
  if (initialized) {
    if (forceLocale && activeLocale() !== forceLocale) void i18n.changeLanguage(forceLocale);
    return i18n;
  }
  initialized = true;

  const instance = forceLocale ? i18n : i18n.use(LanguageDetector);
  instance.use(initReactI18next).init({
    resources,
    ns: namespaces,
    defaultNS: 'common',
    fallbackNS: 'common',
    lng: forceLocale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    load: 'currentOnly',
    initAsync: false,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LOCALE_STORAGE_KEY,
      caches: ['localStorage'],
      convertDetectedLanguage: (lng: string) => toSupportedLocale(lng),
    },
  });

  // Built-in formatters usable in locale files: {{value, money}} (BRL cents) and {{value, datetime}} (ISO date).
  i18n.services.formatter?.add('money', (value: unknown, lng?: string) => formatMoney(Number(value), toSupportedLocale(lng)));
  i18n.services.formatter?.add('datetime', (value: unknown, lng?: string) =>
    formatDateTime(value as string, toSupportedLocale(lng)),
  );

  applyHtmlLang(i18n.language);
  i18n.on('languageChanged', (lng) => {
    applyHtmlLang(lng);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, toSupportedLocale(lng));
    } catch {
      /* storage unavailable */
    }
  });
  if (!forceLocale) {
    // persist the detected language right away so it is stable across reloads
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, activeLocale());
    } catch {
      /* ignore */
    }
  }
  return i18n;
}

/** Changes the UI language (persisted to localStorage and mirrored on <html lang> by the listener above). */
export function setLocale(locale: Locale): Promise<unknown> {
  return i18n.changeLanguage(locale);
}
