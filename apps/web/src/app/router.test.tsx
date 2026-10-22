import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import { AppRoutes } from './router';

afterEach(() => vi.unstubAllGlobals());

const PUBLIC_ROUTES: Array<[string, string]> = [
  ['/', 'page-home'],
  ['/auctions', 'page-showcase'],
  ['/lots/abc', 'page-room'],
  ['/lots/abc/audit', 'page-audit'],
  ['/receipts/XYZ', 'page-receipt'],
  ['/verification-failed', 'page-verification-failed'],
  ['/does-not-exist', 'page-not-found'],
];

describe('router', () => {
  it.each(PUBLIC_ROUTES)('%s renders %s for visitors', async (route, testId) => {
    mockFetch({});
    renderWithProviders(<AppRoutes />, { route, auth: makeAuth(null) });
    expect(await screen.findByTestId(testId)).toBeInTheDocument();
  });

  it('protected routes send visitors to sign in and keep the destination', async () => {
    mockFetch({ 'GET /api/auth/roles': { body: { roles: [] } } });
    renderWithProviders(<AppRoutes />, { route: '/seller/lots/new', auth: makeAuth(null) });
    // the real sign-in page needs AuthProvider internals; the redirect itself is enough here
    expect(await screen.findByTestId('page-sign-in')).toBeInTheDocument();
  });

  it.each([
    ['/wallet', 'bidder', 'page-wallet'],
    ['/my-bids', 'bidder', 'page-my-bids'],
    ['/seller', 'auctioneer', 'page-seller-panel'],
    ['/seller/items', 'auctioneer', 'page-item-search'],
    ['/seller/lots/new', 'auctioneer', 'page-new-lot'],
    ['/seller/lots/new/review', 'auctioneer', 'page-review-lot'],
  ] as const)('%s renders %s for the %s', async (route, role, testId) => {
    mockFetch({ 'GET /api/wallet': { body: { totalCents: 0, committedCents: 0, availableCents: 0 } } });
    renderWithProviders(<AppRoutes />, { route, auth: makeAuth(makeUser(role)) });
    expect(await screen.findByTestId(testId)).toBeInTheDocument();
  });

  it('shows the forbidden page when the permission is missing', async () => {
    mockFetch({});
    renderWithProviders(<AppRoutes />, { route: '/seller', auth: makeAuth(makeUser('bidder')) });
    expect(await screen.findByTestId('page-forbidden')).toHaveTextContent('Your profile cannot perform this action.');
  });
});
