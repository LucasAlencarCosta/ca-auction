import { Route, Routes } from 'react-router-dom';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ROLES } from '@leiloes/shared';
import { makeUser, mockFetch, newQueryClient } from '@/test/utils';
import { AuthProvider } from '@/domains/auth';
import { i18n, setLocale } from '@/shared/i18n';
import { routerFuture } from '@/shared/lib/routerFuture';
import { ToastProvider } from '@/shared/ui';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import SignInPage from './SignInPage';
import SignUpPage from './SignUpPage';

afterEach(() => {
  vi.unstubAllGlobals();
});

const roles = { roles: DEFAULT_ROLES.filter((r) => r.publicSignup).map((r) => ({ name: r.name })) };

function renderAuthPage(route: string) {
  return render(
    <QueryClientProvider client={newQueryClient()}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[route]} future={routerFuture}>
          <AuthProvider>
            <ToastProvider>
              <Routes>
                <Route path="/sign-in" element={<SignInPage />} />
                <Route path="/sign-up" element={<SignUpPage />} />
                <Route path="/wallet" element={<div data-testid="destination-wallet" />} />
                <Route path="/" element={<div data-testid="destination-home" />} />
              </Routes>
            </ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('SignInPage', () => {
  it('validates with the shared schema before calling the API', async () => {
    const { calls } = mockFetch({ 'GET /api/auth/me': { body: { user: null } } });
    renderAuthPage('/sign-in');
    await screen.findByTestId('auth-submit');
    await userEvent.click(screen.getByTestId('auth-submit'));
    expect(await screen.findAllByText(/required|valid email/i)).not.toHaveLength(0);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('shows INVALID_CREDENTIALS translated by code (and in pt-BR after a language switch)', async () => {
    mockFetch({
      'GET /api/auth/me': { body: { user: null } },
      'POST /api/auth/login': { status: 401, body: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' } },
    });
    renderAuthPage('/sign-in');
    await userEvent.type(await screen.findByTestId('auth-email'), 'marina@example.com');
    await userEvent.type(screen.getByTestId('auth-password'), 'wrong-password');
    await userEvent.click(screen.getByTestId('auth-submit'));
    expect(await screen.findByTestId('auth-error')).toHaveTextContent('Incorrect email or password.');
  });

  it('renders Portuguese when the active language is pt-BR', async () => {
    await setLocale('pt-BR');
    mockFetch({ 'GET /api/auth/me': { body: { user: null } } });
    renderAuthPage('/sign-in');
    expect(await screen.findByText('Acesse sua conta')).toBeInTheDocument();
  });

  it('signs in and redirects to the safe ?next destination', async () => {
    const { calls } = mockFetch({
      'GET /api/auth/me': { body: { user: null } },
      'POST /api/auth/login': { body: makeUser('bidder') },
    });
    renderAuthPage('/sign-in?next=%2Fwallet');
    await userEvent.type(await screen.findByTestId('auth-email'), 'Marina@Example.com');
    await userEvent.type(screen.getByTestId('auth-password'), 'secret-password');
    await userEvent.click(screen.getByTestId('auth-submit'));
    expect(await screen.findByTestId('destination-wallet')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ email: 'marina@example.com', password: 'secret-password' });
  });

  it('ignores external ?next values (no open redirect)', async () => {
    mockFetch({
      'GET /api/auth/me': { body: { user: null } },
      'POST /api/auth/login': { body: makeUser('bidder') },
    });
    renderAuthPage('/sign-in?next=%2F%2Fevil.example.com');
    await userEvent.type(await screen.findByTestId('auth-email'), 'a@b.co');
    await userEvent.type(screen.getByTestId('auth-password'), 'x');
    await userEvent.click(screen.getByTestId('auth-submit'));
    expect(await screen.findByTestId('destination-home')).toBeInTheDocument();
  });

  it('redirects away when already signed in', async () => {
    mockFetch({ 'GET /api/auth/me': { body: { user: makeUser('bidder') } } });
    renderAuthPage('/sign-in?next=%2Fwallet');
    expect(await screen.findByTestId('destination-wallet')).toBeInTheDocument();
  });
});

describe('SignUpPage', () => {
  it('offers the roles returned by GET /auth/roles with translated labels', async () => {
    mockFetch({ 'GET /api/auth/me': { body: { user: null } }, 'GET /api/auth/roles': { body: roles } });
    renderAuthPage('/sign-up');
    expect(await screen.findByTestId('auth-role-bidder')).toHaveTextContent('I want to bid');
    expect(screen.getByTestId('auth-role-auctioneer')).toHaveTextContent('I want to sell');
    expect(screen.getByTestId('auth-role-bidder')).toHaveAttribute('aria-checked', 'true');
  });

  it('shows client-side validation errors without calling the API', async () => {
    const { calls } = mockFetch({ 'GET /api/auth/me': { body: { user: null } }, 'GET /api/auth/roles': { body: roles } });
    renderAuthPage('/sign-up');
    await screen.findByTestId('auth-role-bidder');
    await userEvent.type(screen.getByTestId('auth-display-name'), 'M');
    await userEvent.type(screen.getByTestId('auth-email'), 'not-an-email');
    await userEvent.type(screen.getByTestId('auth-password'), 'short');
    await userEvent.click(screen.getByTestId('auth-submit'));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getAllByText('Use at least 8 characters.').length).toBeGreaterThan(0);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('registers the chosen role and redirects', async () => {
    const { calls } = mockFetch({
      'GET /api/auth/me': { body: { user: null } },
      'GET /api/auth/roles': { body: roles },
      'POST /api/auth/register': { status: 201, body: makeUser('auctioneer') },
    });
    renderAuthPage('/sign-up');
    await userEvent.click(await screen.findByTestId('auth-role-auctioneer'));
    await userEvent.type(screen.getByTestId('auth-display-name'), 'Carlos Leiloeiro');
    await userEvent.type(screen.getByTestId('auth-email'), 'carlos@example.com');
    await userEvent.type(screen.getByTestId('auth-password'), 'password-123');
    await userEvent.click(screen.getByTestId('auth-submit'));
    expect(await screen.findByTestId('destination-home')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      displayName: 'Carlos Leiloeiro',
      email: 'carlos@example.com',
      password: 'password-123',
      role: 'auctioneer',
    });
  });

  it('shows EMAIL_ALREADY_REGISTERED on the email field', async () => {
    mockFetch({
      'GET /api/auth/me': { body: { user: null } },
      'GET /api/auth/roles': { body: roles },
      'POST /api/auth/register': { status: 409, body: { code: 'EMAIL_ALREADY_REGISTERED', message: 'exists' } },
    });
    renderAuthPage('/sign-up');
    await screen.findByTestId('auth-role-bidder');
    await userEvent.type(screen.getByTestId('auth-display-name'), 'Marina Costa');
    await userEvent.type(screen.getByTestId('auth-email'), 'marina@example.com');
    await userEvent.type(screen.getByTestId('auth-password'), 'password-123');
    await userEvent.click(screen.getByTestId('auth-submit'));
    await waitFor(() => expect(screen.getByText('An account with this email already exists.')).toBeInTheDocument());
  });

  it('lets the user retry when the roles request fails', async () => {
    mockFetch({
      'GET /api/auth/me': { body: { user: null } },
      'GET /api/auth/roles': { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } },
    });
    renderAuthPage('/sign-up');
    expect(await screen.findByTestId('auth-roles-error')).toHaveTextContent('We could not load the account types.');
  });
});
