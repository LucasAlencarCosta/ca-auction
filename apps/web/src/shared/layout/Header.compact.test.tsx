import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import { Header } from './Header';

/** Pretends the viewport is narrow (<= 860px). */
function stubCompactViewport() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const wallet = { totalCents: 50000, committedCents: 20000, availableCents: 30000 };

describe('Header (compact)', () => {
  it('shows logo, balance, bell and a menu button; the rest lives in the drawer', async () => {
    stubCompactViewport();
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder')) });
    await waitFor(() => expect(screen.getByTestId('layout-balance-value')).toHaveTextContent('R$300.00'));
    expect(screen.getByTestId('layout-menu-toggle')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('layout-notifications')).toBeInTheDocument();
    expect(screen.queryByTestId('language-switcher')).toBeNull();
    expect(screen.queryByTestId('layout-theme-toggle')).toBeNull();
    expect(screen.queryByTestId('layout-nav')).toBeNull();
  });

  it('drawer: navigation by permission, language, theme and sign out; Escape closes and returns focus', async () => {
    stubCompactViewport();
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    const signOut = vi.fn(async () => undefined);
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder'), { signOut }) });
    const toggle = screen.getByTestId('layout-menu-toggle');
    await userEvent.click(toggle);

    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(drawer).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('layout-drawer-close')).toHaveFocus();
    expect(screen.getByTestId('layout-nav-wallet')).toBeInTheDocument();
    expect(screen.getByTestId('layout-nav-my-bids')).toBeInTheDocument();
    expect(screen.queryByTestId('layout-nav-seller')).toBeNull();
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
    expect(screen.getByTestId('layout-theme-toggle')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toggle).toHaveFocus();

    await userEvent.click(toggle);
    await userEvent.click(screen.getByTestId('layout-sign-out'));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('drawer traps Tab inside the dialog', async () => {
    stubCompactViewport();
    renderWithProviders(<Header />, { auth: makeAuth(null) });
    await userEvent.click(screen.getByTestId('layout-menu-toggle'));
    const drawer = screen.getByTestId('layout-drawer');
    for (let i = 0; i < 12; i++) {
      await userEvent.tab();
      expect(drawer.contains(document.activeElement)).toBe(true);
    }
    await userEvent.tab({ shift: true });
    expect(drawer.contains(document.activeElement)).toBe(true);
  });

  it('visitor drawer offers sign in and sign up', async () => {
    stubCompactViewport();
    renderWithProviders(<Header />, { auth: makeAuth(null) });
    await userEvent.click(screen.getByTestId('layout-menu-toggle'));
    expect(screen.getByTestId('layout-sign-in')).toHaveAttribute('href', '/sign-in');
    expect(screen.getByTestId('layout-sign-up')).toHaveAttribute('href', '/sign-up');
  });
});

describe('Header (desktop) balance chip', () => {
  it('reserves its space while the wallet loads (no layout shift) and is hidden from assistive tech', () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder')) });
    expect(screen.getByTestId('layout-balance-pending')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByTestId('layout-balance')).toBeNull();
  });
});
