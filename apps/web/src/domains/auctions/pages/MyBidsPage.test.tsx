import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RULES, type MyBidItem, type Page } from '@leiloes/shared';
import { makeAuth, makeUser, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { syncServerClock } from '@/shared/lib/serverClock';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));
vi.mock('@/shared/lib/socket', async () => {
  const f = await import('../api/roomFixtures');
  return { useLotSocket: f.fakeUseLotSocket, useUserSocket: f.fakeUseUserSocket };
});

import { fakeSocket, isoIn, resetFakeSocket } from '../api/roomFixtures';
import MyBidsPage from './MyBidsPage';

const item = (o: Partial<MyBidItem>): MyBidItem => ({
  id: 'lot-1',
  title: 'Black Lotus',
  subtitle: 'Vintage Masters · 2014',
  imageUrl: null,
  state: 'LIVE',
  startsAt: isoIn(-3_600_000),
  endsAt: isoIn(3 * 60_000 + 42_000),
  startingBidCents: 10_000,
  currentBidCents: 480_000,
  minNextBidCents: 485_000,
  bidCount: 23,
  sellerName: 'Galeria Vintage',
  outcome: null,
  finalCents: null,
  winnerPseudonym: null,
  viewerStatus: 'LEADING',
  rank: 1,
  myHighestCents: 480_000,
  receiptCode: null,
  ...o,
});

const page = (items: MyBidItem[], total = items.length, pageNo = 1): Page<MyBidItem> => ({ items, page: pageNo, pageSize: RULES.PAGE_SIZE, total });

const participating = [
  item({}),
  item({ id: 'lot-2', title: 'Mox Sapphire', viewerStatus: 'OUTBID', rank: 2, myHighestCents: 215_000, currentBidCents: 225_000 }),
];
const history = [
  item({
    id: 'lot-3',
    title: 'Sol Ring',
    state: 'ENDED',
    outcome: 'SOLD',
    finalCents: 9_500,
    currentBidCents: 9_500,
    viewerStatus: 'WON',
    rank: 1,
    myHighestCents: 9_500,
    receiptCode: 'ABC123',
    endsAt: isoIn(-3_600_000),
  }),
  item({
    id: 'lot-4',
    title: 'Tarmogoyf',
    state: 'ENDED',
    outcome: 'SOLD',
    finalCents: 8_000,
    currentBidCents: 8_000,
    viewerStatus: 'LOST',
    rank: 2,
    myHighestCents: 7_000,
    endsAt: isoIn(-7_200_000),
  }),
  item({
    id: 'lot-5',
    title: 'Force of Will',
    state: 'ENDED',
    outcome: 'SOLD',
    finalCents: 5_000,
    currentBidCents: 5_000,
    viewerStatus: 'LOST',
    rank: 3,
    myHighestCents: 4_000,
    endsAt: isoIn(-8_000_000),
  }),
];

interface Bodies {
  participating: Page<MyBidItem> | { status: number; body: unknown };
  history: Page<MyBidItem>;
}

function stubApi(bodies: Bodies) {
  const requests: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://x');
      requests.push(url.pathname + url.search);
      if (url.pathname === '/api/wallet') return new Response(JSON.stringify({ totalCents: 0, committedCents: 0, availableCents: 0 }), { status: 200 });
      if (url.pathname === '/api/me/bids') {
        const tab = url.searchParams.get('tab') as 'participating' | 'history';
        const body = bodies[tab];
        const failed = 'status' in body && 'body' in body;
        return new Response(JSON.stringify(failed ? body.body : body), { status: failed ? body.status : 200 });
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    }),
  );
  return { requests, bidRequests: () => requests.filter((r) => r.startsWith('/api/me/bids')) };
}

function renderPage(route = '/my-bids') {
  return renderWithProviders(
    <Routes>
      <Route path="/my-bids" element={<MyBidsPage />} />
    </Routes>,
    { route, auth: makeAuth(makeUser('bidder')) },
  );
}

beforeEach(() => {
  resetFakeSocket();
  syncServerClock(new Date().toISOString());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MyBidsPage', () => {
  it('lists participating lots with status, rank, current bid, countdown and the room button (US-SET-10)', async () => {
    stubApi({ participating: page(participating), history: page(history) });
    renderPage();
    const rows = await screen.findAllByTestId('auctions-my-bid-row');
    expect(rows).toHaveLength(2);

    const leading = rows[0]!;
    expect(within(leading).getByTestId('auctions-my-bid-status')).toHaveAttribute('data-status', 'LEADING');
    expect(within(leading).getByTestId('auctions-my-bid-status')).toHaveTextContent('Winning · #1');
    expect(within(leading).getByTestId('auctions-my-bid-detail')).toHaveTextContent(/Current bid R\$\s?4,800\.00/);
    expect(Number(within(leading).getByTestId('auctions-my-bid-countdown').getAttribute('data-remaining-ms'))).toBeGreaterThan(3 * 60_000);
    expect(within(leading).getByTestId('auctions-my-bid-room-link')).toHaveAttribute('href', '/lots/lot-1');

    const outbid = rows[1]!;
    expect(within(outbid).getByTestId('auctions-my-bid-status')).toHaveTextContent('Outbid · #2');
    expect(within(outbid).getByTestId('auctions-my-bid-detail')).toHaveTextContent(/Your highest bid R\$\s?2,150\.00/);
    expect(within(outbid).getByTestId('auctions-my-bid-detail')).toHaveTextContent(/Current bid R\$\s?2,250\.00/);
    expect(within(outbid).getByTestId('auctions-my-bid-room-link')).toHaveTextContent('Bid again');
  });

  it('shows the counters of both tabs', async () => {
    stubApi({ participating: page(participating), history: page(history) });
    renderPage();
    await screen.findAllByTestId('auctions-my-bid-row');
    await waitFor(() => expect(screen.getByTestId('auctions-my-bids-tab-history')).toHaveTextContent('History (3)'));
    expect(screen.getByTestId('auctions-my-bids-tab-participating')).toHaveTextContent('Participating (2)');
    expect(screen.getByTestId('auctions-my-bids-tab-participating')).toHaveAttribute('aria-selected', 'true');
  });

  it('history tab: won lots link to the receipt and copy it, lost ones link to the audit', async () => {
    const user = userEvent.setup();
    const api = stubApi({ participating: page(participating), history: page(history) });
    renderPage();
    await screen.findAllByTestId('auctions-my-bid-row');
    await user.click(screen.getByTestId('auctions-my-bids-tab-history'));
    await waitFor(() => expect(screen.getByTestId('auctions-my-bids-list')).toHaveAttribute('data-tab', 'history'));
    expect(api.bidRequests()).toContain('/api/me/bids?tab=history&page=1');

    const [won, lost] = screen.getAllByTestId('auctions-my-bid-row');
    expect(won).toHaveAttribute('data-status', 'WON');
    expect(within(won!).getByTestId('auctions-my-bid-status')).toHaveTextContent('Won');
    expect(within(won!).getByTestId('auctions-my-bid-detail')).toHaveTextContent(/Sold for R\$\s?95\.00/);
    expect(within(won!).getByTestId('auctions-my-bid-receipt')).toHaveAttribute('href', '/receipts/ABC123');
    await user.click(within(won!).getByTestId('auctions-my-bid-copy-link'));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/receipts/ABC123`);

    expect(within(lost!).getByTestId('auctions-my-bid-status')).toHaveTextContent('Lost');
    expect(within(lost!).getByTestId('auctions-my-bid-detail')).toHaveTextContent(/Final amount R\$\s?80\.00/);
    expect(within(lost!).getByTestId('auctions-my-bid-audit-link')).toHaveAttribute('href', '/lots/lot-4/audit');
    expect(within(lost!).queryByTestId('auctions-my-bid-receipt')).toBeNull();
  });

  it('opens the history tab from the URL', async () => {
    stubApi({ participating: page(participating), history: page(history) });
    renderPage('/my-bids?tab=history');
    await screen.findAllByTestId('auctions-my-bid-row');
    expect(screen.getByTestId('auctions-my-bids-tab-history')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByTestId('auctions-my-bid-row')).toHaveLength(3);
  });

  it('shows an empty state per tab', async () => {
    const user = userEvent.setup();
    stubApi({ participating: page([]), history: page([]) });
    renderPage();
    expect(await screen.findByTestId('auctions-my-bids-empty')).toHaveAttribute('data-tab', 'participating');
    expect(screen.getByTestId('auctions-my-bids-browse')).toHaveAttribute('href', '/auctions');
    await user.click(screen.getByTestId('auctions-my-bids-tab-history'));
    await waitFor(() => expect(screen.getByTestId('auctions-my-bids-empty')).toHaveAttribute('data-tab', 'history'));
    expect(screen.getByTestId('auctions-my-bids-empty')).toHaveTextContent('No results yet');
  });

  it('paginates', async () => {
    const user = userEvent.setup();
    const api = stubApi({ participating: page(participating, 30), history: page(history) });
    renderPage();
    await screen.findAllByTestId('auctions-my-bid-row');
    await user.click(screen.getByTestId('auctions-my-bids-pagination-page-2'));
    await waitFor(() => expect(api.bidRequests()).toContain('/api/me/bids?tab=participating&page=2'));
  });

  it('refetches as soon as the user is outbid or the wallet changes', async () => {
    const api = stubApi({ participating: page(participating), history: page(history) });
    renderPage();
    await screen.findAllByTestId('auctions-my-bid-row');
    const before = api.bidRequests().length;
    await act(async () => {
      fakeSocket.handlers.onOutbid?.({ lotId: 'lot-1', title: 'Black Lotus', currentBidCents: 490_000 });
    });
    await waitFor(() => expect(api.bidRequests().length).toBeGreaterThan(before));
  });

  it('shows an error with a retry', async () => {
    const user = userEvent.setup();
    const api = stubApi({ participating: { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } }, history: page(history) });
    renderPage();
    expect(await screen.findByTestId('auctions-my-bids-error')).toHaveTextContent('Something went wrong');
    const before = api.bidRequests().length;
    await user.click(screen.getByTestId('auctions-my-bids-retry'));
    await waitFor(() => expect(api.bidRequests().length).toBeGreaterThan(before));
  });

  it('renders in Portuguese', async () => {
    stubApi({ participating: page(participating), history: page(history) });
    renderPage();
    await screen.findAllByTestId('auctions-my-bid-row');
    await act(async () => {
      await setLocale('pt-BR');
    });
    expect(screen.getByTestId('auctions-my-bids-tab-participating')).toHaveTextContent('Participando');
    expect(screen.getAllByTestId('auctions-my-bid-status')[0]).toHaveTextContent('Ganhando · 1º');
    expect(screen.getAllByTestId('auctions-my-bid-status')[1]).toHaveTextContent('Superado · 2º');
    expect(screen.getAllByTestId('auctions-my-bid-room-link')[0]).toHaveTextContent('Ir para a sala');
  });
});
