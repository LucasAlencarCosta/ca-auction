import { screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAuth, renderWithProviders } from '@/test/utils';
import { i18n, LOCALE_STORAGE_KEY, setLocale } from '@/shared/i18n';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import { Header } from './Header';
import { LanguageSwitcher } from './LanguageSwitcher';

afterEach(async () => {
  await setLocale('en');
});

describe('LanguageSwitcher', () => {
  it('lists both languages with the active one pressed', () => {
    renderWithProviders(<LanguageSwitcher />);
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
    expect(screen.getByTestId('language-switcher-en')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('language-switcher-pt-BR')).toHaveAttribute('aria-pressed', 'false');
  });

  it('switches the whole UI, persists the choice and updates <html lang>', async () => {
    renderWithProviders(<Header />, { auth: makeAuth(null) });
    expect(screen.getByTestId('layout-sign-in')).toHaveTextContent('Sign in');
    fireEvent.click(screen.getByTestId('language-switcher-pt-BR'));
    await vi.waitFor(() => expect(screen.getByTestId('layout-sign-in')).toHaveTextContent('Entrar'));
    expect(screen.getByTestId('layout-nav-auctions')).toHaveTextContent('Leilões');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('pt-BR');
    expect(document.documentElement.lang).toBe('pt-BR');
    expect(i18n.language).toBe('pt-BR');
    expect(screen.getByTestId('language-switcher-pt-BR')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('language-switcher-en'));
    await vi.waitFor(() => expect(screen.getByTestId('layout-sign-in')).toHaveTextContent('Sign in'));
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
  });
});
