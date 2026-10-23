import { Route, Routes } from 'react-router-dom';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SellerLotRow, SellerPanel } from '@leiloes/shared';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import SellerPanelPage from './SellerPanelPage';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

const HOUR = 3_600_000;
const lot = (id: string, title: string, over: Partial<SellerLotRow> = {}): SellerLotRow => ({
  id,
  title,
  subtitle: 'Vintage Masters · 2014',
  imageUrl: null,
  state: 'LIVE',
  startsAt: new Date(Date.now() - HOUR).toISOString(),
  endsAt: new Date(Date.now() + HOUR).toISOString(),
  startingBidCents: 60_000,
  currentBidCents: null,
  minNextBidCents: 60_000,
  bidCount: 0,
  sellerName: 'Carlos',
  outcome: null,
  finalCents: null,
  winnerPseudonym: null,
  canCancel: true,
  ...over,
});

const panel = (items: SellerLotRow[], over: Partial<SellerPanel> = {}): SellerPanel => ({
  totalReceivedCents: 13_500,
  counts: { live: 2, scheduled: 1, ended: 2, cancelled: 0 },
  lots: { items, page: 1, pageSize: 12, total: items.length },
  ...over,
});

const FULL = panel([
  lot('l1', 'Black Lotus', { currentBidCents: 480_000, bidCount: 23, canCancel: false }),
  lot('l2', 'Underground Sea', { state: 'SCHEDULED', startsAt: new Date(Date.now() + HOUR).toISOString() }),
  lot('l3', 'Sol Ring', { state: 'ENDED', bidCount: 7, currentBidCents: 9_500, outcome: 'SOLD', finalCents: 9_500, canCancel: false }),
  lot('l4', 'Tarmogoyf', { state: 'ENDED', outcome: 'UNSOLD', canCancel: false }),
]);

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/seller" element={<SellerPanelPage />} />
    </Routes>,
    { route: '/seller', auth: makeAuth(makeUser('auctioneer')) },
  );
}

const row = (title: string) => screen.getByText(title, { selector: 'b' }).closest('tr') as HTMLElement;
const mineCalls = (calls: { method: string; url: string }[]) => calls.filter((c) => c.url.startsWith('/api/lots/mine'));

describe('SellerPanelPage', () => {
  it('BR-SETTLE-07 / BR-WALLET-08: shows the total received and the counts by state', async () => {
    mockFetch({ 'GET /api/lots/mine': { body: FULL } });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    expect(screen.getByTestId('auctions-seller-stat-received')).toHaveTextContent('135.00');
    expect(screen.getByTestId('auctions-seller-stat-live')).toHaveTextContent('2');
    expect(screen.getByTestId('auctions-seller-stat-scheduled')).toHaveTextContent('1');
    expect(screen.getByTestId('auctions-seller-stat-ended')).toHaveTextContent('2');
    expect(screen.getByTestId('auctions-seller-tab-all')).toHaveTextContent('All (5)');
    expect(screen.getByTestId('auctions-seller-tab-live')).toHaveTextContent('Live (2)');
    expect(screen.getByTestId('auctions-seller-tab-cancelled')).toHaveTextContent('Cancelled (0)');
  });

  it('lists the lots with state, current bid, bid count and result', async () => {
    mockFetch({ 'GET /api/lots/mine': { body: FULL } });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    expect(within(row('Black Lotus')).getByTestId('auctions-seller-state')).toHaveTextContent('Live');
    expect(row('Black Lotus')).toHaveTextContent('4,800.00');
    expect(within(row('Black Lotus')).getByTestId('auctions-seller-bid-count')).toHaveTextContent('23');
    expect(row('Underground Sea')).toHaveTextContent('(starting)');
    expect(within(row('Sol Ring')).getByTestId('auctions-seller-result')).toHaveTextContent('Sold for R$95.00');
    expect(within(row('Tarmogoyf')).getByTestId('auctions-seller-result')).toHaveTextContent('No winner');
    expect(within(row('Sol Ring')).getByTestId('auctions-seller-audit')).toHaveAttribute('href', '/lots/l3/audit');
  });

  it('state tabs ask the API for that state', async () => {
    const { calls } = mockFetch({ 'GET /api/lots/mine': { body: FULL } });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    await userEvent.click(screen.getByTestId('auctions-seller-tab-ended'));
    await waitFor(() => expect(mineCalls(calls).some((c) => c.url.includes('state=ended'))).toBe(true));
    expect(screen.getByTestId('auctions-seller-tab-ended')).toHaveAttribute('aria-selected', 'true');
  });

  it('BR-LOT-08 / UC23: Cancel is disabled with a visible reason when the lot has bids', async () => {
    mockFetch({ 'GET /api/lots/mine': { body: FULL } });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    const withBids = within(row('Black Lotus'));
    expect(withBids.getByTestId('auctions-seller-cancel')).toBeDisabled();
    expect(withBids.getByTestId('auctions-seller-cancel-reason')).toHaveTextContent('Already received bids');
    expect(within(row('Underground Sea')).getByTestId('auctions-seller-cancel')).toBeEnabled();
    expect(within(row('Sol Ring')).queryByTestId('auctions-seller-cancel')).not.toBeInTheDocument(); // ended lots cannot be cancelled
  });

  it('BR-LOT-07: confirming the dialog cancels the lot, refreshes the panel and shows a toast', async () => {
    const { calls } = mockFetch({
      'GET /api/lots/mine': { body: FULL },
      'POST /api/lots/l2/cancel': { body: { id: 'l2' } },
    });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    await userEvent.click(within(row('Underground Sea')).getByTestId('auctions-seller-cancel'));
    const dialog = await screen.findByTestId('auctions-seller-cancel-dialog');
    expect(dialog).toHaveTextContent('Cancel Underground Sea?');
    const before = mineCalls(calls).length;
    await userEvent.click(screen.getByTestId('auctions-seller-cancel-dialog-confirm'));
    expect(await screen.findByText('“Underground Sea” was cancelled.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.url === '/api/lots/l2/cancel')).toBe(true);
    await waitFor(() => expect(mineCalls(calls).length).toBeGreaterThan(before));
    expect(screen.queryByTestId('auctions-seller-cancel-dialog')).not.toBeInTheDocument();
  });

  it('"Keep lot" closes the dialog without calling the API', async () => {
    const { calls } = mockFetch({ 'GET /api/lots/mine': { body: FULL } });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    await userEvent.click(within(row('Underground Sea')).getByTestId('auctions-seller-cancel'));
    await userEvent.click(await screen.findByTestId('auctions-seller-cancel-dialog-cancel'));
    expect(screen.queryByTestId('auctions-seller-cancel-dialog')).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('BR-LOT-11: a bid that arrived first refuses the cancel (LOT_CANCEL_HAS_BIDS) with a translated message and a refresh', async () => {
    const { calls } = mockFetch({
      'GET /api/lots/mine': { body: FULL },
      'POST /api/lots/l2/cancel': { status: 409, body: { code: 'LOT_CANCEL_HAS_BIDS', message: 'x', data: { bidCount: 1 } } },
    });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    await userEvent.click(within(row('Underground Sea')).getByTestId('auctions-seller-cancel'));
    const before = mineCalls(calls).length;
    await userEvent.click(await screen.findByTestId('auctions-seller-cancel-dialog-confirm'));
    const banner = await screen.findByTestId('auctions-seller-cancel-error');
    expect(banner).toHaveTextContent('Could not cancel “Underground Sea”.');
    expect(banner).toHaveTextContent('This lot already received 1 bid(s) and cannot be cancelled.');
    await waitFor(() => expect(mineCalls(calls).length).toBeGreaterThan(before));
    await userEvent.click(screen.getByTestId('auctions-seller-cancel-error-dismiss'));
    expect(screen.queryByTestId('auctions-seller-cancel-error')).not.toBeInTheDocument();
  });

  it('other cancel failures (e.g. LOT_CANCEL_ENDED) are translated too', async () => {
    mockFetch({
      'GET /api/lots/mine': { body: FULL },
      'POST /api/lots/l2/cancel': { status: 409, body: { code: 'LOT_CANCEL_ENDED', message: 'x' } },
    });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    await userEvent.click(within(row('Underground Sea')).getByTestId('auctions-seller-cancel'));
    await userEvent.click(await screen.findByTestId('auctions-seller-cancel-dialog-confirm'));
    expect(await screen.findByTestId('auctions-seller-cancel-error')).toHaveTextContent('This lot has already ended.');
  });

  it('UC09: an empty panel invites the auctioneer to create the first lot', async () => {
    mockFetch({ 'GET /api/lots/mine': { body: panel([], { totalReceivedCents: 0, counts: { live: 0, scheduled: 0, ended: 0, cancelled: 0 } }) } });
    renderPage();
    expect(await screen.findByTestId('auctions-seller-empty')).toHaveTextContent('You have no lots yet');
    expect(screen.getByTestId('auctions-seller-empty-create')).toHaveAttribute('href', '/seller/items');
    expect(screen.queryByTestId('auctions-seller-table')).not.toBeInTheDocument();
  });

  it('an empty tab shows a short message instead of the invitation', async () => {
    mockFetch({ 'GET /api/lots/mine': () => ({ body: panel([]) }) });
    renderPage();
    expect(await screen.findByTestId('auctions-seller-table-empty')).toHaveTextContent('No lots in this state.');
  });

  it('shows a retryable error when the panel cannot be loaded', async () => {
    mockFetch({ 'GET /api/lots/mine': { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } });
    renderPage();
    expect(await screen.findByTestId('auctions-seller-error')).toHaveTextContent('Something went wrong');
    expect(screen.getByTestId('auctions-seller-retry')).toBeInTheDocument();
  });

  it('refetches periodically so states follow the clock', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { calls } = mockFetch({ 'GET /api/lots/mine': { body: FULL } });
      renderPage();
      await screen.findAllByTestId('auctions-seller-row');
      const before = mineCalls(calls).length;
      await vi.advanceTimersByTimeAsync(10_500);
      await waitFor(() => expect(mineCalls(calls).length).toBeGreaterThan(before));
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders in pt-BR', async () => {
    await setLocale('pt-BR');
    mockFetch({ 'GET /api/lots/mine': { body: FULL } });
    renderPage();
    await screen.findAllByTestId('auctions-seller-row');
    expect(screen.getByTestId('auctions-seller-stat-received')).toHaveTextContent('Total recebido');
    expect(screen.getByTestId('auctions-seller-tab-live')).toHaveTextContent('Ao vivo (2)');
    expect(within(row('Black Lotus')).getByTestId('auctions-seller-cancel-reason')).toHaveTextContent('Já recebeu lances');
    expect(within(row('Sol Ring')).getByTestId('auctions-seller-result')).toHaveTextContent('Arrematado por');
  });
});
