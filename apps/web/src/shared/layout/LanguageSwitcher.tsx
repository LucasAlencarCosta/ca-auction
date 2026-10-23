import { useTranslation } from 'react-i18next';
import { SUPPORTED_LOCALES } from '@leiloes/shared';
import { setLocale } from '../i18n';
import { useLocale } from '../i18n/useLocale';

/** `en | pt-BR` toggle. The choice is persisted to localStorage('locale') and mirrored on <html lang>. */
export function LanguageSwitcher() {
  const { t } = useTranslation();
  const current = useLocale();
  return (
    <div className="lang-switch" role="group" aria-label={t('a11y.languageSwitcher')} data-testid="language-switcher">
      {SUPPORTED_LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          aria-pressed={locale === current}
          aria-label={t(`languages.${locale}`)}
          title={t(`languages.${locale}`)}
          lang={locale}
          onClick={() => void setLocale(locale)}
          data-testid={`language-switcher-${locale}`}
        >
          <span aria-hidden="true">{t(`languages.short.${locale}`)}</span>
        </button>
      ))}
    </div>
  );
}
