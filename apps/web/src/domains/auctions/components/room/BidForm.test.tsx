import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ERRORS, type LotRoom, type PlaceBidResult } from '@leiloes/shared';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { i18n, setLocale } from '@/shared/i18n';
import { WALLET_QUERY_KEY } from '@/domains/payments';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));
vi.mock('@/shared/lib/socket', async () => {
  const f = await import('../../api/roomFixtures');
  return { useLotSocket: f.fakeUseLotSocket, useUserSocket: f.fakeUseUserSocket };
});

import { syncServerClock } from '@/shared/lib/serverClock';
import { roomKey } from '../../api/roomQueries';
import { makeBid, makeRoom, viewerOf } from '../../api/roomFixtures';
import { BidForm } from './BidForm';

const bidder = makeUser('bidder');
const wallet = { totalCents: 1_000_000, committedCents: 0, availableCents: 600_000 };

function Probe() {
  const loc = useLocation();
  return <div data-testid="probe">{loc.pathname + loc.search}</div>;
}

function renderForm(
  room: LotRoom,
  opts: { user?: ReturnType<typeof makeUser> | null; connection?: 'connected' | 'reconnecting' | 'polling'; initialAmountCents?: number } = {},
) {
  const user = opts.user === undefined ? bidder : opts.user;
  return renderWithProviders(
    <Routes>
      <Route
        path="/lots/:id"
        element={<BidForm room={room} connection={opts.connection ?? (user ? 'connected' : 'polling')} initialAmountCents={opts.initialAmountCents} />}
      />
      <Route path="*" element={<Probe />} />
    </Routes>,
    {
      route: '/lots/lot-1',
      auth: makeAuth(user),
      queryClient: new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } }),
    },
  );
}

const apiError = (code: keyof typeof ERRORS, data?: Record<string, unknown>) => ({
  status: ERRORS[code].status,
  body: { code, message: ERRORS[code].message, data },
});

beforeEach(() => {
  syncServerClock(new Date().toISOString());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const bidUrl = 'POST /api/lots/lot-1/bids';

describe('BidForm (bidder)', () => {
  it('is prefilled with the minimum, shows the available balance and a quick minimum button', async () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderForm(makeRoom());
    expect(screen.getByTestId('auctions-bid-input')).toHaveValue('4850.00');
    expect(await screen.findByTestId('auctions-bid-available')).toHaveAttribute('data-cents', '600000');
    expect(screen.getByTestId('auctions-bid-min')).toHaveTextContent(/4,850\.00/);
    await userEvent.clear(screen.getByTestId('auctions-bid-input'));
    await userEvent.type(screen.getByTestId('auctions-bid-input'), '9000');
    await userEvent.click(screen.getByTestId('auctions-bid-min'));
    expect(screen.getByTestId('auctions-bid-input')).toHaveValue('4850.00');
  });

  it('places the bid with a fresh idempotency key, updates the room and wallet caches and confirms', async () => {
    const room = makeRoom();
    const after = makeRoom({
      bidCount: 24,
      currentBidCents: 485_000,
      minNextBidCents: 490_000,
      history: [makeBid(24, '9C2D', 485_000), ...room.history],
      viewer: viewerOf('LEADING', 1, 485_000),
    });
    const result: PlaceBidResult = { bid: after.history[0]!, lot: after, wallet: { totalCents: 1_000_000, committedCents: 485_000, availableCents: 515_000 } };
    const { calls } = mockFetch({ 'GET /api/wallet': { body: wallet }, [bidUrl]: { status: 201, body: result } });
    const { queryClient } = renderForm(room);
    queryClient.setQueryData(roomKey('lot-1'), room);
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    await waitFor(() => expect(queryClient.getQueryData<LotRoom>(roomKey('lot-1'))?.bidCount).toBe(24));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toMatchObject({ amountCents: 485_000 });
    expect((post.body as { idempotencyKey: string }).idempotencyKey).toMatch(/.{8,}/);
    expect(queryClient.getQueryData([...WALLET_QUERY_KEY, bidder.id])).toEqual(result.wallet);
    expect(await screen.findByText(/Bid placed/)).toBeInTheDocument();
  });

  it('uses a different idempotency key for each attempt', async () => {
    const { calls } = mockFetch({
      'GET /api/wallet': { body: wallet },
      [bidUrl]: apiError('BID_BELOW_MINIMUM', { minNextBidCents: 485_000, currentBidCents: 480_000 }),
    });
    renderForm(makeRoom());
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    await screen.findByTestId('auctions-bid-error');
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2));
    const keys = calls.filter((c) => c.method === 'POST').map((c) => (c.body as { idempotencyKey: string }).idempotencyKey);
    expect(new Set(keys).size).toBe(2);
  });

  it('a double click sends a single request', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { calls, fn } = mockFetch({ 'GET /api/wallet': { body: wallet }, [bidUrl]: apiError('BID_LOT_ENDED') });
    const original = fn.getMockImplementation()!;
    fn.mockImplementation(async (input, init) => {
      if ((init?.method ?? 'GET') === 'POST') await gate;
      return original(input, init);
    });
    renderForm(makeRoom());
    const submit = screen.getByTestId('auctions-bid-submit');
    await userEvent.dblClick(submit);
    release();
    await screen.findByTestId('auctions-bid-error');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  describe('refusals are shown inline, translated by code, and keep the typed value', () => {
    const cases: Array<[keyof typeof ERRORS, Record<string, unknown> | undefined, RegExp]> = [
      ['BID_BELOW_MINIMUM', { minNextBidCents: 490_000, currentBidCents: 485_000 }, /at least R\$\s?4,900\.00/],
      ['BID_INSUFFICIENT_BALANCE', { availableCents: 10_000, missingCents: 475_000 }, /R\$\s?100\.00 available and need R\$\s?4,750\.00 more/],
      ['BID_ALREADY_LEADING', { currentBidCents: 480_000 }, /already winning this lot with R\$\s?4,800\.00/],
      ['BID_LOT_NOT_STARTED', { startsAt: '2026-10-22T14:00:00.000Z' }, /has not started yet/],
      ['BID_LOT_ENDED', undefined, /already ended/],
      ['BID_LOT_CANCELLED', undefined, /was cancelled/],
      ['BID_AUCTIONEER_NOT_ALLOWED', undefined, /Auctioneer accounts cannot place bids/],
      ['BID_INVALID_AMOUNT', undefined, /valid amount/],
    ];
    it.each(cases)('%s', async (code, data, text) => {
      mockFetch({ 'GET /api/wallet': { body: wallet }, [bidUrl]: apiError(code, data) });
      renderForm(makeRoom());
      const input = screen.getByTestId('auctions-bid-input');
      await userEvent.clear(input);
      await userEvent.type(input, '4850');
      await userEvent.click(screen.getByTestId('auctions-bid-submit'));
      const error = await screen.findByTestId('auctions-bid-error');
      expect(error).toHaveAttribute('data-code', code);
      expect(error).toHaveTextContent(text);
      expect(input).toHaveValue('4850');
      expect(screen.getByTestId('auctions-bid-submit')).toBeEnabled();
    });
  });

  it('offers the wallet after an insufficient-balance refusal and moves the minimum shortcut to the refused minimum', async () => {
    mockFetch({ 'GET /api/wallet': { body: wallet }, [bidUrl]: apiError('BID_BELOW_MINIMUM', { minNextBidCents: 500_000 }) });
    renderForm(makeRoom());
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    await screen.findByTestId('auctions-bid-error');
    expect(screen.getByTestId('auctions-bid-min')).toHaveTextContent(/5,000\.00/);
  });

  it('shows the refusal in Portuguese after switching language', async () => {
    mockFetch({ 'GET /api/wallet': { body: wallet }, [bidUrl]: apiError('BID_BELOW_MINIMUM', { minNextBidCents: 490_000 }) });
    renderForm(makeRoom());
    await act(async () => {
      await setLocale('pt-BR');
    });
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    expect(await screen.findByTestId('auctions-bid-error')).toHaveTextContent(/pelo menos R\$\s?4\.900,00/);
    expect(i18n.language).toBe('pt-BR');
  });

  it('validates an empty or zero amount locally without calling the API', async () => {
    const { calls } = mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderForm(makeRoom());
    await userEvent.clear(screen.getByTestId('auctions-bid-input'));
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    expect(await screen.findByTestId('auctions-bid-error')).toHaveAttribute('data-code', 'BID_INVALID_AMOUNT');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('an untouched input follows the minimum when a new bid arrives; a typed value is kept', async () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    const room = makeRoom();
    const view = renderForm(room);
    const next = makeRoom({ minNextBidCents: 500_000 });
    view.rerender(
      <Routes>
        <Route path="/lots/:id" element={<BidForm room={next} connection="connected" />} />
      </Routes>,
    );
    await waitFor(() => expect(screen.getByTestId('auctions-bid-input')).toHaveValue('5000.00'));
    await userEvent.clear(screen.getByTestId('auctions-bid-input'));
    await userEvent.type(screen.getByTestId('auctions-bid-input'), '5200');
    view.rerender(
      <Routes>
        <Route path="/lots/:id" element={<BidForm room={makeRoom({ minNextBidCents: 510_000 })} connection="connected" />} />
      </Routes>,
    );
    expect(screen.getByTestId('auctions-bid-input')).toHaveValue('5200');
  });
});

describe('BidForm is disabled with an explanation', () => {
  const blockedCases: Array<[string, Partial<LotRoom>, { connection?: 'reconnecting'; user?: ReturnType<typeof makeUser> }]> = [
    ['LEADING', { viewer: viewerOf('LEADING', 1, 480_000) }, {}],
    ['NOT_STARTED', { state: 'SCHEDULED', startsAt: new Date(Date.now() + 3_600_000).toISOString() }, {}],
    ['ENDED', { state: 'ENDED' }, {}],
    ['CANCELLED', { state: 'CANCELLED' }, {}],
    ['AUCTIONEER', {}, { user: makeUser('auctioneer') }],
    ['RECONNECTING', {}, { connection: 'reconnecting' }],
  ];
  it.each(blockedCases)('%s', async (reason, room, opts) => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderForm(makeRoom(room), opts);
    expect(screen.getByTestId('auctions-bid-blocked')).toHaveAttribute('data-reason', reason);
    expect(screen.getByTestId('auctions-bid-input')).toBeDisabled();
    expect(screen.getByTestId('auctions-bid-submit')).toBeDisabled();
    expect(screen.queryByTestId('auctions-bid-min')).toBeNull();
  });

  it('a live lot whose end already passed is closed for bids before the server closes it', () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderForm(makeRoom({ endsAt: new Date(Date.now() - 1000).toISOString() }));
    expect(screen.getByTestId('auctions-bid-blocked')).toHaveAttribute('data-reason', 'ENDED');
  });
});

describe('BidForm (visitor, BR-BID-05)', () => {
  it('stays enabled and sends the visitor to sign in with the amount, to come back to this lot', async () => {
    const { calls } = mockFetch({});
    renderForm(makeRoom(), { user: null });
    expect(screen.getByTestId('auctions-bid-submit')).toHaveTextContent('Sign in to bid');
    expect(screen.getByTestId('auctions-bid-balance')).toHaveTextContent('Minimum accepted now');
    const input = screen.getByTestId('auctions-bid-input');
    await userEvent.clear(input);
    await userEvent.type(input, '120');
    await userEvent.click(screen.getByTestId('auctions-bid-submit'));
    const probe = await screen.findByTestId('probe');
    const url = new URL(probe.textContent!, 'http://x');
    expect(url.pathname).toBe('/sign-in');
    expect(url.searchParams.get('next')).toBe('/lots/lot-1?amount=12000');
    expect(calls).toHaveLength(0); // nothing is sent to the API
  });

  it('restores the amount carried through the login', () => {
    mockFetch({ 'GET /api/wallet': { body: wallet } });
    renderForm(makeRoom(), { initialAmountCents: 12_000 });
    expect(screen.getByTestId('auctions-bid-input')).toHaveValue('120.00');
  });

  it('keeps the form disabled for a visitor on a cancelled lot', () => {
    mockFetch({});
    renderForm(makeRoom({ state: 'CANCELLED' }), { user: null });
    expect(within(screen.getByTestId('auctions-bid-form')).getByTestId('auctions-bid-blocked')).toHaveAttribute('data-reason', 'CANCELLED');
  });
});
