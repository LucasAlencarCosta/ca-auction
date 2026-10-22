import { cleanup, screen, waitFor, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISSIONS } from '@leiloes/shared';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { notifications } from '@/shared/lib/notifications';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import { Header } from './Header';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  notifications.clear();
});

const wallet = { totalCents: 50000, committedCents: 20000, availableCents: 30000 };

describe('Header', () => {
  it('visitor: sign in / sign up, no balance, no user menu, no private nav', () => {
    renderWithProviders(<Header />, { auth: makeAuth(null) });
    expect(screen.getByTestId('layout-sign-in')).toHaveAttribute('href', '/sign-in');
    expect(screen.getByTestId('layout-sign-up')).toHaveAttribute('href', '/sign-up');
    expect(screen.queryByTestId('layout-balance')).toBeNull();
    expect(screen.queryByTestId('layout-user-menu')).toBeNull();
    expect(screen.queryByTestId('layout-nav-wallet')).toBeNull();
    expect(screen.queryByTestId('layout-nav-seller')).toBeNull();
    expect(screen.getByTestId('layout-nav-auctions')).toBeInTheDocument();
  });

  it('shows neither visitor nor user actions while the session is loading', () => {
    renderWithProviders(<Header />, { auth: makeAuth(null, { loading: true }) });
    expect(screen.queryByTestId('layout-sign-in')).toBeNull();
    expect(screen.queryByTestId('layout-user-menu')).toBeNull();
  });

  it('bidder: available balance chip, bell, user menu and bidder navigation', async () => {
    const { calls } = mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder')) });
    await waitFor(() => expect(screen.getByTestId('layout-balance')).toBeInTheDocument());
    expect(screen.getByTestId('layout-balance-value')).toHaveTextContent('R$300.00');
    expect(screen.getByTestId('layout-notifications')).toBeInTheDocument();
    expect(screen.getByTestId('layout-user-menu')).toHaveTextContent('Marina Costa');
    expect(screen.getByTestId('layout-nav-my-bids')).toBeInTheDocument();
    expect(screen.getByTestId('layout-nav-wallet')).toBeInTheDocument();
    expect(screen.queryByTestId('layout-seller-panel')).toBeNull();
    expect(screen.queryByTestId('layout-nav-new-lot')).toBeNull();
    expect(calls.map((c) => c.url)).toEqual(['/api/wallet']);
    expect(screen.queryByTestId('layout-sign-in')).toBeNull();
  });

  it('bidder: hides the balance chip until the wallet loads (and when it fails)', async () => {
    mockFetch({ 'GET /api/wallet': { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } });
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder')) });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('layout-balance')).toBeNull();
  });

  it('auctioneer: seller panel link and new lot nav, no balance and no wallet request', async () => {
    const { fn } = mockFetch({});
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('auctioneer')) });
    expect(screen.getByTestId('layout-seller-panel')).toHaveAttribute('href', '/seller');
    expect(screen.getByTestId('layout-nav-seller')).toBeInTheDocument();
    expect(screen.getByTestId('layout-nav-new-lot')).toBeInTheDocument();
    expect(screen.queryByTestId('layout-balance')).toBeNull();
    expect(screen.queryByTestId('layout-nav-wallet')).toBeNull();
    expect(screen.queryByTestId('layout-nav-my-bids')).toBeNull();
    await new Promise((r) => setTimeout(r, 10));
    expect(fn).not.toHaveBeenCalled();
  });

  it('decides by permission, not by role name (BR-RBAC-06)', () => {
    const odd = makeUser('bidder', { role: 'whatever', permissions: [PERMISSIONS.LOT_VIEW_OWN] });
    renderWithProviders(<Header />, { auth: makeAuth(odd) });
    expect(screen.getByTestId('layout-nav-seller')).toBeInTheDocument();
    expect(screen.queryByTestId('layout-nav-wallet')).toBeNull();
  });

  it('user menu opens and signs out', async () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    const signOut = vi.fn(async () => undefined);
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder'), { signOut }) });
    await userEvent.click(screen.getByTestId('layout-user-menu'));
    await userEvent.click(screen.getByTestId('layout-sign-out'));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('bell lists outbid notifications and clears the unread dot', () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderWithProviders(<Header />, { auth: makeAuth(makeUser('bidder')) });
    act(() => notifications.push({ key: 'notifications.outbid', values: { title: 'Black Lotus', amount: 150000 }, href: '/lots/1' }));
    expect(screen.getByTestId('layout-notifications-dot')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('layout-notifications'));
    expect(screen.getByTestId('layout-notifications-panel')).toHaveTextContent('You were outbid on "Black Lotus". Current bid: R$1,500.00.');
    expect(screen.queryByTestId('layout-notifications-dot')).toBeNull();
  });

  it('search goes to the showcase with the query', async () => {
    function Probe() {
      const location = useLocation();
      return <output data-testid="probe">{`${location.pathname}${location.search}`}</output>;
    }
    renderWithProviders(
      <>
        <Header />
        <Probe />
      </>,
      { auth: makeAuth(null) },
    );
    await userEvent.type(screen.getByTestId('layout-search'), 'black lotus{enter}');
    expect(screen.getByTestId('probe')).toHaveTextContent('/auctions?q=black%20lotus');
  });
});
