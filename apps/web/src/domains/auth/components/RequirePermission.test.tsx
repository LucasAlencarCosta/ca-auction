import { Route, Routes, useLocation } from 'react-router-dom';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@leiloes/shared';
import { makeAuth, makeUser, renderWithProviders } from '@/test/utils';
import { RequirePermission } from './RequirePermission';

function SignInProbe() {
  const location = useLocation();
  return <div data-testid="sign-in-probe">{`${location.pathname}${location.search}`}</div>;
}

function renderGuard(auth: ReturnType<typeof makeAuth>, route = '/wallet?tab=entries') {
  return renderWithProviders(
    <Routes>
      <Route path="/sign-in" element={<SignInProbe />} />
      <Route
        path="/wallet"
        element={
          <RequirePermission permission={PERMISSIONS.WALLET_VIEW}>
            <div data-testid="secret" />
          </RequirePermission>
        }
      />
    </Routes>,
    { auth, route },
  );
}

describe('RequirePermission', () => {
  it('redirects visitors to /sign-in?next=<path>', () => {
    renderGuard(makeAuth(null));
    expect(screen.getByTestId('sign-in-probe')).toHaveTextContent('/sign-in?next=%2Fwallet%3Ftab%3Dentries');
    expect(screen.queryByTestId('secret')).toBeNull();
  });

  it('shows the FORBIDDEN message to users without the permission', () => {
    renderGuard(makeAuth(makeUser('auctioneer')));
    expect(screen.getByTestId('auth-forbidden')).toHaveTextContent('Your profile cannot perform this action.');
    expect(screen.queryByTestId('secret')).toBeNull();
  });

  it('renders the page for users with the permission', () => {
    renderGuard(makeAuth(makeUser('bidder')));
    expect(screen.getByTestId('secret')).toBeInTheDocument();
  });

  it('waits while the session loads', () => {
    renderGuard(makeAuth(null, { loading: true }));
    expect(screen.getByTestId('auth-guard-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('sign-in-probe')).toBeNull();
  });
});
