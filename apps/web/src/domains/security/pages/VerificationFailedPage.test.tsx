import { Route, Routes } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeAuth, renderWithProviders } from '@/test/utils';

const ensurePass = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/turnstile', () => ({ getToken: vi.fn(), ensurePass, invalidatePass: vi.fn() }));

import VerificationFailedPage from './VerificationFailedPage';

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/verification-failed" element={<VerificationFailedPage />} />
      <Route path="/" element={<div data-testid="home" />} />
    </Routes>,
    { auth: makeAuth(null), route: '/verification-failed' },
  );
}

describe('VerificationFailedPage', () => {
  it('explains the failure and shows the reason code', () => {
    renderPage();
    expect(screen.getByTestId('page-verification-failed')).toHaveTextContent('We could not confirm you are human');
    expect(screen.getByTestId('security-reason-code')).toHaveTextContent('TURNSTILE_FAILED');
  });

  it('retries the verification and goes home on success', async () => {
    ensurePass.mockResolvedValueOnce(undefined);
    renderPage();
    await userEvent.click(screen.getByTestId('security-retry'));
    expect(ensurePass).toHaveBeenCalledWith(true);
    expect(await screen.findByTestId('home')).toBeInTheDocument();
  });

  it('keeps the page and shows an error when the retry fails again', async () => {
    ensurePass.mockRejectedValueOnce(new Error('blocked'));
    renderPage();
    await userEvent.click(screen.getByTestId('security-retry'));
    await waitFor(() => expect(screen.getByTestId('security-still-failing')).toBeInTheDocument());
  });
});
