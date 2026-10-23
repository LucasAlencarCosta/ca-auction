import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Wallet } from '@leiloes/shared';
import { i18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/format';
import { makeAuth, makeUser, mockFetch, newQueryClient, renderWithProviders } from '@/test/utils';
import { makeEntries, makeEntriesPage, makeWallet } from '../components/ledgerFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import WalletPage from './WalletPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderWallet = (queryClient = newQueryClient()) =>
  renderWithProviders(
    <Routes>
      <Route path="/wallet" element={<WalletPage />} />
    </Routes>,
    { route: '/wallet', auth: makeAuth(makeUser('bidder')), queryClient },
  );

describe('WalletPage (F02, UC04, UC05)', () => {
  it('shows the three balances (available = total - committed), the deposit form, the explanation and the ledger', async () => {
    const { calls } = mockFetch({
      'GET /api/wallet': { body: makeWallet(50000, 20000) },
      'GET /api/wallet/entries': { body: makeEntriesPage() },
    });
    renderWallet();

    expect(screen.getByTestId('page-wallet')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your balance');
    await waitFor(() => expect(screen.getByTestId('payments-available-value')).toHaveAttribute('data-cents', '30000'));
    expect(screen.getByTestId('payments-total-value')).toHaveAttribute('data-cents', '50000');
    expect(screen.getByTestId('payments-committed-value')).toHaveAttribute('data-cents', '20000');
    expect(screen.getByTestId('payments-deposit-input')).toBeInTheDocument();
    expect(screen.getByTestId('payments-explainer')).toHaveTextContent('How "committed" works');
    expect(await screen.findAllByTestId('payments-ledger-row')).toHaveLength(4);
    // the header balance chip shares the same wallet query: a single GET /wallet
    expect(calls.filter((c) => c.url === '/api/wallet')).toHaveLength(1);
    expect(calls.map((c) => c.url)).toContain('/api/wallet/entries?page=1');
  });

  it('a new account sees 0 / 0 / 0 and an empty ledger', async () => {
    mockFetch({ 'GET /api/wallet': { body: makeWallet(0, 0) }, 'GET /api/wallet/entries': { body: makeEntriesPage([], 1, 0) } });
    renderWallet();
    await waitFor(() => expect(screen.getByTestId('payments-available-value')).toHaveAttribute('data-cents', '0'));
    expect(await screen.findByTestId('payments-ledger-empty-text')).toHaveTextContent('No movements yet.');
  });

  it('shows skeletons first (loading state)', () => {
    mockFetch({ 'GET /api/wallet': { body: makeWallet() }, 'GET /api/wallet/entries': { body: makeEntriesPage() } });
    renderWallet();
    expect(screen.getByTestId('payments-total-skeleton')).toBeInTheDocument();
    expect(screen.getByTestId('payments-ledger')).toHaveAttribute('aria-busy', 'true');
  });

  it('paginates the ledger: next page requests page 2 and shows its rows', async () => {
    const page2 = makeEntries().slice(0, 1).map((e) => ({ ...e, id: 'p2', lotTitle: 'Mox Pearl' }));
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        seen.push(url);
        if (url === '/api/wallet') return new Response(JSON.stringify(makeWallet()), { status: 200 });
        const page = new URL(url, 'http://x').searchParams.get('page');
        return new Response(JSON.stringify(page === '2' ? makeEntriesPage(page2, 2, 13, 12) : makeEntriesPage(makeEntries(), 1, 13, 12)), { status: 200 });
      }),
    );
    renderWallet();
    expect(await screen.findAllByTestId('payments-ledger-row')).toHaveLength(4);
    await userEvent.setup().click(screen.getByTestId('payments-ledger-pagination-next'));
    await waitFor(() => expect(screen.getAllByTestId('payments-ledger-row')).toHaveLength(1));
    expect(screen.getByTestId('payments-ledger-lot')).toHaveTextContent('Mox Pearl');
    expect(seen).toContain('/api/wallet/entries?page=2');
  });

  it('refetches the ledger when the cached wallet changes (realtime wallet:updated)', async () => {
    const { calls } = mockFetch({
      'GET /api/wallet': { body: makeWallet(50000, 0) },
      'GET /api/wallet/entries': { body: makeEntriesPage() },
    });
    const queryClient = newQueryClient();
    renderWallet(queryClient);
    await screen.findAllByTestId('payments-ledger-row');
    const ledgerCalls = () => calls.filter((c) => c.url.startsWith('/api/wallet/entries')).length;
    expect(ledgerCalls()).toBe(1);

    // what the realtime bridge does when `wallet:updated` arrives
    const updated: Wallet = makeWallet(50000, 20000);
    act(() => {
      queryClient.setQueryData(['wallet', 'user-bidder'], updated);
    });
    await waitFor(() => expect(ledgerCalls()).toBe(2));
    expect(screen.getByTestId('payments-committed-value')).toHaveAttribute('data-cents', '20000');
    expect(screen.getByTestId('payments-available-value')).toHaveAttribute('data-cents', '30000');
  });

  it('a successful deposit updates the balances and refreshes the ledger', async () => {
    let total = 0;
    const { calls } = mockFetch({
      'GET /api/wallet': () => ({ body: makeWallet(total, 0) }),
      'GET /api/wallet/entries': () => ({ body: makeEntriesPage() }),
      'POST /api/wallet/deposit': () => {
        total = 50000;
        return { body: makeWallet(50000, 0) };
      },
    });
    renderWallet();
    await screen.findAllByTestId('payments-ledger-row');
    const user = userEvent.setup();
    await user.type(screen.getByTestId('payments-deposit-input'), '500');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    await waitFor(() => expect(screen.getByTestId('payments-available-value')).toHaveAttribute('data-cents', '50000'));
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/api/wallet/entries')).length).toBe(2));
    expect(screen.getByTestId('toast')).toHaveTextContent('added to your balance');
  });

  it('shows a retry when the wallet fails to load', async () => {
    let fail = true;
    mockFetch({
      'GET /api/wallet': () => (fail ? { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } : { body: makeWallet(1000, 0) }),
      'GET /api/wallet/entries': { body: makeEntriesPage() },
    });
    renderWallet();
    expect(await screen.findByTestId('payments-wallet-error')).toHaveTextContent('Something went wrong');
    fail = false;
    await userEvent.setup().click(screen.getByTestId('payments-wallet-retry'));
    await waitFor(() => expect(screen.getByTestId('payments-total-value')).toHaveAttribute('data-cents', '1000'));
  });

  it('renders in pt-BR with a11y landmarks for the tables and the form', async () => {
    await i18n.changeLanguage('pt-BR');
    mockFetch({ 'GET /api/wallet': { body: makeWallet(50000, 20000) }, 'GET /api/wallet/entries': { body: makeEntriesPage() } });
    renderWallet();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Seu saldo');
    await waitFor(() => expect(screen.getByTestId('payments-available-value').textContent).toBe(formatMoney(30000, 'pt-BR')));
    expect(screen.getByTestId('payments-available')).toHaveTextContent('Disponível para lances');
    expect(await screen.findByRole('table', { name: 'Extrato' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Depositar saldo' })).toBeInTheDocument();
    expect(screen.getByLabelText('Valor')).toBe(screen.getByTestId('payments-deposit-input'));
    expect(within(screen.getByTestId('payments-explainer')).getByRole('heading', { level: 3 })).toHaveTextContent('Como funciona o comprometido');
  });
});
