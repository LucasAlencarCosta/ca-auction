import i18next from 'i18next';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from '@leiloes/shared';

/** The single i18next instance of the app (initialized by `initI18n`). */
export const i18n = i18next.createInstance();

export const LOCALE_STORAGE_KEY = 'locale';

export const isLocale = (value: unknown): value is Locale => SUPPORTED_LOCALES.includes(value as Locale);

/** Maps any browser/BCP-47 language tag to a supported locale ("pt", "pt-PT" -> "pt-BR"; "en-US" -> "en"). */
export function toSupportedLocale(tag: string | undefined | null): Locale {
  const lower = (tag ?? '').toLowerCase();
  if (lower.startsWith('pt')) return 'pt-BR';
  if (lower.startsWith('en')) return 'en';
  return DEFAULT_LOCALE;
}

/** Active UI language as a supported locale (safe to call before init). */
export function activeLocale(): Locale {
  return toSupportedLocale(i18n.resolvedLanguage || i18n.language);
}
