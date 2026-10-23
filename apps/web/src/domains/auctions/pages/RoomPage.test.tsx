import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ERRORS, RULES, type LotBidEvent, type LotRoom } from '@leiloes/shared';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { resetServerClock } from '@/shared/lib/serverClock';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));
vi.mock('@/shared/lib/socket', async () => {
  const f = await import('../api/roomFixtures');
  return { useLotSocket: f.fakeUseLotSocket, useUserSocket: f.fakeUseUserSocket };
});

import { fakeSocket, isoIn, makeBid, makeRoom, resetFakeSocket, viewerOf } from '../api/roomFixtures';
import RoomPage from './RoomPage';

const wallet = { totalCents: 1_000_000, committedCents: 0, availableCents: 600_000 };
const bidder = makeUser('bidder');

function setup(initial: LotRoom | { status: number; body: unknown }, opts: { user?: ReturnType<typeof makeUser> | null; route?: string } = {}) {
  let current: unknown = initial;
  const user = opts.user === undefined ? bidder : opts.user;
  const { calls } = mockFetch({
    'GET /api/wallet': { body: wallet },
    'GET /api/lots/lot-1': () =>
      current && typeof current === 'object' && 'status' in current && 'body' in current ? (current as { status: number; body: unknown }) : { body: current },
  });
  const view = renderWithProviders(
    <Routes>
      <Route path="/lots/:id" element={<RoomPage />} />
      <Route path="*" element={<div data-testid="elsewhere" />} />
    </Routes>,
    { route: opts.route ?? '/lots/lot-1', auth: makeAuth(user) },
  );
  return { ...view, calls, serve: (next: unknown) => (current = next) };
}

/** Delivers a socket event and lets react-query notify its observers (it batches notifications in a macrotask). */
async function emit(fn: () => void) {
  await act(async () => {
    fn();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const bidEvent = (seq: number, pseudonym: string, amountCents: number, extra: Partial<LotBidEvent> = {}): LotBidEvent => ({
  lotId: 'lot-1',
  bid: makeBid(seq, pseudonym, amountCents, 0),
  currentBidCents: amountCents,
  minNextBidCents: amountCents + 5_000,
  bidCount: seq,
  leaderPseudonym: pseudonym,
  endsAt: isoIn(5 * 60_000),
  serverNow: new Date().toISOString(),
  ...extra,
});

beforeEach(() => {
  resetServerClock();
  resetFakeSocket();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('RoomPage: states', () => {
  it('shows a skeleton and then the whole room', async () => {
    setup(makeRoom({ viewer: viewerOf('NONE', null, null) }));
    expect(screen.getByTestId('auctions-room-skeleton')).toBeInTheDocument();
    expect(await screen.findByTestId('auctions-room-title')).toHaveTextContent('Black Lotus');
    for (const id of [
      'auctions-room-gallery',
      'auctions-price-box',
      'auctions-room-timer',
      'auctions-viewer-status',
      'auctions-bid-form',
      'auctions-bid-history',
      'auctions-audit-link',
    ]) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId('auctions-room-state')).toHaveTextContent('Live');
    expect(screen.getByTestId('auctions-connection')).toHaveAttribute('data-state', 'connected');
    expect(screen.getByTestId('page-room')).toBeInTheDocument();
  });

  it('shows LOT_NOT_FOUND with a way back', async () => {
    setup({ status: 404, body: { code: 'LOT_NOT_FOUND', message: ERRORS.LOT_NOT_FOUND.message } });
    const empty = await screen.findByTestId('auctions-room-not-found');
    expect(empty).toHaveTextContent('Lot not found');
    expect(screen.getByTestId('auctions-room-back')).toHaveAttribute('href', '/auctions');
  });

  it('shows a cancelled lot without a bid form', async () => {
    setup(makeRoom({ state: 'CANCELLED', currentBidCents: null, bidCount: 0, history: [] }));
    expect(await screen.findByTestId('auctions-room-cancelled')).toBeInTheDocument();
    expect(screen.queryByTestId('auctions-bid-form')).toBeNull();
    expect(screen.queryByTestId('auctions-room-timer')).toBeNull();
  });

  it('shows the result of an ended lot instead of the form', async () => {
    setup(
      makeRoom({ state: 'ENDED', outcome: 'SOLD', finalCents: 505_000, winnerPseudonym: '9C2D', viewer: viewerOf('WON', 1, 505_000), receiptCode: 'ABC123' }),
    );
    expect(await screen.findByTestId('auctions-result-panel')).toHaveAttribute('data-outcome', 'SOLD');
    expect(screen.getByTestId('auctions-result-receipt-link')).toHaveAttribute('href', '/receipts/ABC123');
    expect(screen.queryByTestId('auctions-bid-form')).toBeNull();
    expect(screen.queryByTestId('auctions-connection')).toBeNull();
  });

  it('renders in both languages', async () => {
    setup(makeRoom({ viewer: viewerOf('LEADING', 1, 480_000) }));
    expect(await screen.findByTestId('auctions-viewer-status')).toHaveTextContent('You are winning · Rank #1');
    await act(async () => {
      await setLocale('pt-BR');
    });
    expect(screen.getByTestId('auctions-viewer-status')).toHaveTextContent('Você está ganhando · 1º lugar');
    expect(screen.getByTestId('auctions-connection')).toHaveTextContent('Conectado · tempo real');
    expect(screen.getByTestId('auctions-bid-blocked')).toHaveTextContent('Você já está ganhando este lote');
  });

  it('restores the amount carried through the login in the bid field', async () => {
    setup(makeRoom({ viewer: viewerOf('NONE', null, null) }), { route: '/lots/lot-1?amount=12000' });
    expect(await screen.findByTestId('auctions-bid-input')).toHaveValue('120.00');
  });

  it('auctioneers see the lot but the form is disabled', async () => {
    setup(makeRoom({ viewer: viewerOf('NONE', null, null) }), { user: makeUser('auctioneer') });
    await screen.findByTestId('auctions-room-title');
    expect(screen.getByTestId('auctions-bid-blocked')).toHaveAttribute('data-reason', 'AUCTIONEER');
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-status', 'AUCTIONEER');
  });
});

describe('RoomPage: realtime for signed-in users (BR-PERF-03)', () => {
  it('joins the lot room and applies snapshot, bids, outbid status and ignores out-of-order events', async () => {
    setup(
      makeRoom({ leaderPseudonym: '9C2D', viewer: viewerOf('LEADING', 1, 480_000), history: [makeBid(23, '9C2D', 480_000), makeBid(22, '7F3A', 470_000)] }),
    );
    await screen.findByTestId('auctions-room-title');
    expect(fakeSocket.lotId).toBe('lot-1');
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-status', 'LEADING');

    await emit(() => fakeSocket.handlers.onBid!(bidEvent(24, 'B21C', 490_000)));
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-status', 'OUTBID');
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-rank', '2');
    expect(screen.getByTestId('auctions-price-current').firstElementChild).toHaveAttribute('data-cents', '490000');
    expect(screen.getByTestId('auctions-bid-input')).toHaveValue('4950.00'); // untouched input follows the new minimum
    expect(screen.getAllByTestId('auctions-bid-history-row')).toHaveLength(3);

    await emit(() => fakeSocket.handlers.onBid!(bidEvent(26, '7F3A', 510_000)));
    await emit(() => fakeSocket.handlers.onBid!(bidEvent(25, 'B21C', 500_000))); // older than 26: ignored
    await emit(() => fakeSocket.handlers.onBid!(bidEvent(26, '7F3A', 510_000))); // repeated: ignored
    expect(screen.getByTestId('auctions-price-current').firstElementChild).toHaveAttribute('data-cents', '510000');
    expect(screen.getAllByTestId('auctions-bid-history-row').map((r) => r.querySelector('td')?.textContent)).toEqual(['#26', '#24', '#23', '#22']);
    expect(screen.getByTestId('auctions-price-count')).toHaveTextContent('26');
  });

  it('a snapshot replaces the state (join and reconnect)', async () => {
    setup(makeRoom());
    await screen.findByTestId('auctions-room-title');
    await emit(() =>
      fakeSocket.handlers.onSnapshot!(
        makeRoom({
          bidCount: 30,
          currentBidCents: 600_000,
          minNextBidCents: 605_000,
          history: [makeBid(30, 'AAAA', 600_000)],
          viewer: viewerOf('OUTBID', 3, 480_000),
        }),
      ),
    );
    expect(screen.getByTestId('auctions-price-count')).toHaveTextContent('30');
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-rank', '3');
  });

  it('lot:extended shows the +2 min badge and a toast, and the cap note appears at 10 minutes', async () => {
    setup(makeRoom({ extendedMs: 480_000 }));
    await screen.findByTestId('auctions-room-title');
    expect(screen.queryByTestId('auctions-room-extension-badge')).toBeNull();
    await emit(() =>
      fakeSocket.handlers.onExtended!({
        lotId: 'lot-1',
        endsAt: isoIn(8 * 60_000),
        extendedMs: 600_000,
        addedMs: 120_000,
        serverNow: new Date().toISOString(),
      }),
    );
    expect(screen.getByTestId('auctions-room-extension-badge')).toHaveTextContent('+2 min');
    expect(await screen.findByText('Lot extended')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-room-cap-note')).toBeInTheDocument();
  });

  it('shows "Reconnecting…", disables bidding, and re-enables it when the snapshot comes back', async () => {
    setup(makeRoom());
    await screen.findByTestId('auctions-room-title');
    expect(screen.getByTestId('auctions-bid-submit')).toBeEnabled();
    await emit(() => fakeSocket.setStatus('reconnecting'));
    expect(screen.getByTestId('auctions-connection')).toHaveAttribute('data-state', 'reconnecting');
    expect(screen.getByTestId('auctions-reconnecting-banner')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-bid-submit')).toBeDisabled();
    expect(screen.getByTestId('auctions-bid-input')).toBeDisabled();
    await emit(() => fakeSocket.setStatus('connected'));
    await emit(() => fakeSocket.handlers.onSnapshot!(makeRoom({ bidCount: 24, currentBidCents: 490_000, history: [makeBid(24, 'AAAA', 490_000)] })));
    expect(screen.queryByTestId('auctions-reconnecting-banner')).toBeNull();
    expect(screen.getByTestId('auctions-bid-submit')).toBeEnabled();
  });

  it('lot:closed shows the result and fetches the receipt code for the winner', async () => {
    const live = makeRoom({ leaderPseudonym: '9C2D', viewer: viewerOf('LEADING', 1, 480_000) });
    const { serve } = setup(live);
    await screen.findByTestId('auctions-room-title');
    serve({
      ...live,
      state: 'ENDED',
      outcome: 'SOLD',
      finalCents: 480_000,
      winnerPseudonym: '9C2D',
      viewer: viewerOf('WON', 1, 480_000),
      receiptCode: 'XYZ789',
    });
    await emit(() =>
      fakeSocket.handlers.onClosed!({ lotId: 'lot-1', outcome: 'SOLD', finalCents: 480_000, winnerPseudonym: '9C2D', serverNow: new Date().toISOString() }),
    );
    expect(screen.getByTestId('auctions-result-panel')).toHaveAttribute('data-outcome', 'SOLD');
    expect(screen.queryByTestId('auctions-bid-form')).toBeNull();
    expect(await screen.findByTestId('auctions-result-receipt-link')).toHaveAttribute('href', '/receipts/XYZ789');
  });

  it('lot:cancelled and lot:opened change the room without reloading', async () => {
    const { unmount } = setup(
      makeRoom({ state: 'SCHEDULED', startsAt: isoIn(60_000), currentBidCents: null, bidCount: 0, history: [], minNextBidCents: 10_000 }),
    );
    await screen.findByTestId('auctions-room-title');
    expect(screen.getByTestId('auctions-bid-blocked')).toHaveAttribute('data-reason', 'NOT_STARTED');
    await emit(() => fakeSocket.handlers.onOpened!({ lotId: 'lot-1' }));
    expect(screen.queryByTestId('auctions-bid-blocked')).toBeNull();
    await emit(() => fakeSocket.handlers.onCancelled!({ lotId: 'lot-1' }));
    expect(screen.getByTestId('auctions-room-cancelled')).toBeInTheDocument();
    unmount();
  });
});

describe('RoomPage: visitors poll instead of using a socket (BR-PERF-03)', () => {
  it('shows the periodic-updates label and re-reads the lot every VISITOR_POLL_MS', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls, serve } = setup(makeRoom(), { user: null });
    await screen.findByTestId('auctions-room-title');
    expect(screen.getByTestId('auctions-connection')).toHaveAttribute('data-state', 'polling');
    expect(screen.getByTestId('auctions-connection')).toHaveTextContent('Periodic updates');
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-status', 'VISITOR');
    expect(screen.getByTestId('auctions-bid-submit')).toHaveTextContent('Sign in to bid');
    const reads = () => calls.filter((c) => c.url.endsWith('/api/lots/lot-1')).length;
    expect(reads()).toBe(1);

    serve(makeRoom({ bidCount: 24, currentBidCents: 490_000, minNextBidCents: 495_000, history: [makeBid(24, 'AAAA', 490_000), ...makeRoom().history] }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.VISITOR_POLL_MS + 100);
    });
    await waitFor(() => expect(reads()).toBe(2));
    await waitFor(() => expect(screen.getByTestId('auctions-price-current').firstElementChild).toHaveAttribute('data-cents', '490000'));
  });

  it('keeps showing the last data with a warning when a poll fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { serve } = setup(makeRoom(), { user: null });
    await screen.findByTestId('auctions-room-title');
    serve({ status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.VISITOR_POLL_MS + 100);
    });
    expect(await screen.findByTestId('auctions-room-stale')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-room-title')).toBeInTheDocument();
  });

  it('a visitor submitting a bid is sent to sign in, with the amount to restore', async () => {
    setup(makeRoom(), { user: null });
    await screen.findByTestId('auctions-room-title');
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    expect(await screen.findByTestId('elsewhere')).toBeInTheDocument();
  });

  it('does not poll once the lot is over', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = setup(makeRoom({ state: 'ENDED', outcome: 'UNSOLD', finalCents: null }), { user: null });
    await screen.findByTestId('auctions-result-panel');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.VISITOR_POLL_MS * 3);
    });
    expect(calls.filter((c) => c.url.endsWith('/api/lots/lot-1'))).toHaveLength(1);
    expect(within(screen.getByTestId('auctions-result-panel')).getByRole('heading')).toHaveTextContent('Ended without a winner');
  });
});
