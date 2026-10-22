import { afterEach, describe, expect, it } from 'vitest';
import { i18n, LOCALE_STORAGE_KEY, setLocale, toSupportedLocale, translateError } from '.';

describe('i18n runtime', () => {
  afterEach(async () => {
    await setLocale('en');
  });

  it('maps browser tags to supported locales with an English fallback', () => {
    expect(toSupportedLocale('pt')).toBe('pt-BR');
    expect(toSupportedLocale('pt-PT')).toBe('pt-BR');
    expect(toSupportedLocale('en-US')).toBe('en');
    expect(toSupportedLocale('de')).toBe('en');
    expect(toSupportedLocale(undefined)).toBe('en');
  });

  it('persists the choice and mirrors it on <html lang>', async () => {
    await setLocale('pt-BR');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('pt-BR');
    expect(document.documentElement.lang).toBe('pt-BR');
    await setLocale('en');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('translates error codes with money interpolation in both languages', async () => {
    const error = { code: 'BID_BELOW_MINIMUM', data: { minNextBidCents: 11000 } };
    expect(translateError(i18n.t, error)).toBe('Your bid is below the minimum. The next bid must be at least R$110.00.');
    await setLocale('pt-BR');
    expect(translateError(i18n.t, error)).toContain('R$ 110,00');
  });

  it('falls back to INTERNAL_ERROR for unknown codes', () => {
    expect(translateError(i18n.t, { code: 'SOMETHING_NEW' })).toBe(i18n.t('common:errors.INTERNAL_ERROR'));
  });

  it('resolves domain namespaces', () => {
    expect(i18n.t('auth:signIn.title')).toBe('Access your account');
    expect(i18n.t('payments:wallet.title')).toBe('Wallet');
  });
});
