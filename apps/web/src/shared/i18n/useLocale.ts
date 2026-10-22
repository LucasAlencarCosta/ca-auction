import { useTranslation } from 'react-i18next';
import type { Locale } from '@leiloes/shared';
import { toSupportedLocale } from './instance';

/** Active UI locale; re-renders the caller when the language changes. */
export function useLocale(): Locale {
  const { i18n } = useTranslation();
  return toSupportedLocale(i18n.resolvedLanguage || i18n.language);
}
