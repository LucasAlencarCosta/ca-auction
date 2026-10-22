import { Route, Routes } from 'react-router-dom';
import { screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeAuth, renderWithProviders } from '@/test/utils';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import NotFoundPage from './NotFoundPage';
import { ErrorBoundary } from './ErrorBoundary';
import { PageShell } from './PageShell';
import { ThemeToggle } from './ThemeToggle';

describe('layout misc', () => {
  it('NotFoundPage renders inside the shell', () => {
    renderWithProviders(<NotFoundPage />, { auth: makeAuth(null) });
    expect(screen.getByTestId('page-not-found')).toHaveTextContent('Page not found');
    expect(screen.getByTestId('layout-header')).toBeInTheDocument();
    expect(screen.getByTestId('layout-footer')).toBeInTheDocument();
  });

  it('PageShell offers a skip link and a main landmark', () => {
    renderWithProviders(
      <PageShell>
        <p>content</p>
      </PageShell>,
      { auth: makeAuth(null) },
    );
    expect(screen.getByText('Skip to content')).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveTextContent('content');
  });

  it('ErrorBoundary shows a translated fallback and recovers on retry', () => {
    let explode = true;
    function Bomb() {
      if (explode) throw new Error('boom');
      return <p>recovered</p>;
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      renderWithProviders(
        <ErrorBoundary>
          <Bomb />
        </ErrorBoundary>,
      );
      expect(screen.getByTestId('error-boundary')).toHaveTextContent('Something went wrong');
      explode = false;
      fireEvent.click(screen.getByTestId('error-boundary-retry'));
      expect(screen.getByText('recovered')).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });

  it('ThemeToggle switches data-theme and persists it', () => {
    renderWithProviders(
      <Routes>
        <Route path="/" element={<ThemeToggle />} />
      </Routes>,
    );
    fireEvent.click(screen.getByTestId('layout-theme-toggle'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    fireEvent.click(screen.getByTestId('layout-theme-toggle'));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
