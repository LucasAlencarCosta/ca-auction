import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULES, type LotSummary } from '@leiloes/shared';
import { i18n } from '@/shared/i18n';
import { resetServerClock } from '@/shared/lib/serverClock';
import { makeAuth, renderWithProviders } from '@/test/utils';
import { inMinutes, makeLot, makeScheduledLot, makeShowcase, makeSoldLot, stubApi } from '../components/LotCard/lotFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import ShowcasePage from './ShowcasePage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetServerClock();
});

function LocationProbe() {
  const { search } = useLocation();
  return <output data-testid="probe">{search}</output>;
}

const renderShowcase = (route = '/auctions') =>
  renderWithProviders(
    <>
      <ShowcasePage />
      <LocationProbe />
    </>,
    { route, auth: makeAuth(null) },
  );

const counts = { live: 3, scheduled: 1, ended: 2 };
const lastQuery = (stub: ReturnType<typeof stubApi>) => stub.lotQueries().at(-1)!;
const titles = () => screen.queryAllByTestId('auctions-lot-card-title').map((n) => n.textContent);

describe('ShowcasePage', () => {
  it('lists the live tab in the order returned by the API, with counts in the tab labels (US-LOT-14)', async () => {
    const stub = stubApi({
      lots: () =>
        makeShowcase(
          [
            makeLot({ title: 'Five minutes', endsAt: inMinutes(5) }),
            makeLot({ title: 'Ten minutes', endsAt: inMinutes(10) }),
            makeLot({ title: 'Twenty minutes', endsAt: inMinutes(20) }),
          ],
          counts,
        ),
    });
    renderShowcase();
    await waitFor(() => expect(titles()).toEqual(['Five minutes', 'Ten minutes', 'Twenty minutes']));
    expect(lastQuery(stub).get('area')).toBe('live');
    expect(screen.getByTestId('auctions-showcase-tab-live')).toHaveTextContent('Live (3)');
    expect(screen.getByTestId('auctions-showcase-tab-scheduled')).toHaveTextContent('Scheduled (1)');
    expect(screen.getByTestId('auctions-showcase-tab-ended')).toHaveTextContent('Ended (2)');
    expect(screen.getByTestId('auctions-showcase-tab-live')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('auctions-showcase-order')).toHaveTextContent('Sorted by nearest end');
    expect(screen.getByTestId('auctions-showcase-total')).toHaveTextContent('3 lot(s)');
    expect(screen.queryByTestId('auctions-showcase-pagination')).toBeNull();
  });

  it('switches tabs, keeps the area in the URL and shows each tab order and result cards', async () => {
    const stub = stubApi({
      lots: (q) => {
        const area = q.get('area');
        if (area === 'scheduled') return makeShowcase([makeScheduledLot({ title: 'Opens first' }), makeScheduledLot({ title: 'Opens later' })], counts);
        if (area === 'ended') return makeShowcase([makeSoldLot({ title: 'Sold lot' })], counts);
        return makeShowcase([makeLot({ title: 'Live lot' })], counts);
      },
    });
    const user = userEvent.setup();
    renderShowcase();
    await waitFor(() => expect(titles()).toEqual(['Live lot']));

    await user.click(screen.getByTestId('auctions-showcase-tab-scheduled'));
    await waitFor(() => expect(titles()).toEqual(['Opens first', 'Opens later']));
    expect(screen.getByTestId('probe')).toHaveTextContent('?area=scheduled');
    expect(lastQuery(stub).get('area')).toBe('scheduled');
    expect(screen.getByTestId('auctions-showcase-order')).toHaveTextContent('Sorted by nearest start');

    await user.click(screen.getByTestId('auctions-showcase-tab-ended'));
    await waitFor(() => expect(titles()).toEqual(['Sold lot']));
    expect(screen.getByTestId('auctions-lot-card-result')).toHaveTextContent('Sold to Bidder 7F3A');
    expect(screen.getByTestId('auctions-showcase-order')).toHaveTextContent('Most recent first');
    expect(screen.queryByTestId('auctions-showcase-within')).toBeNull();
  });

  it('restores the whole state from a shared URL (area, page, q, price)', async () => {
    const stub = stubApi({ lots: () => makeShowcase([makeSoldLot({ title: 'Result' })], counts, { page: 2, total: 30 }) });
    renderShowcase('/auctions?area=ended&page=2&q=lotus&minCents=1000&maxCents=50000');
    await waitFor(() => expect(titles()).toEqual(['Result']));
    const q = lastQuery(stub);
    expect(Object.fromEntries(q)).toEqual({ area: 'ended', page: '2', q: 'lotus', minCents: '1000', maxCents: '50000' });
    expect(screen.getByTestId('auctions-showcase-search')).toHaveValue('lotus');
    expect(screen.getByTestId('auctions-showcase-tab-ended')).toHaveAttribute('aria-selected', 'true');
  });

  it('falls back to defaults for invalid URL values', async () => {
    const stub = stubApi({ lots: () => makeShowcase([makeLot()], counts) });
    renderShowcase('/auctions?area=bogus&page=-3&minCents=abc');
    await waitFor(() => expect(titles()).toHaveLength(1));
    expect(Object.fromEntries(lastQuery(stub))).toEqual({ area: 'live' });
  });

  it('paginates (12 per page) and keeps the page in the URL', async () => {
    const stub = stubApi({
      lots: (q) => {
        const page = Number(q.get('page') ?? 1);
        return makeShowcase([makeLot({ title: `Page ${page} lot` })], { live: 30 }, { page, total: 30 });
      },
    });
    const user = userEvent.setup();
    renderShowcase();
    await waitFor(() => expect(titles()).toEqual(['Page 1 lot']));
    const pagination = screen.getByTestId('auctions-showcase-pagination');
    expect(within(pagination).getByTestId('auctions-showcase-pagination-page-3')).toBeInTheDocument();
    expect(within(pagination).queryByTestId('auctions-showcase-pagination-page-4')).toBeNull();

    await user.click(within(pagination).getByTestId('auctions-showcase-pagination-next'));
    await waitFor(() => expect(titles()).toEqual(['Page 2 lot']));
    expect(screen.getByTestId('probe')).toHaveTextContent('page=2');
    expect(lastQuery(stub).get('page')).toBe('2');

    await user.click(screen.getByTestId('auctions-showcase-tab-scheduled'));
    await waitFor(() => expect(screen.getByTestId('probe')).not.toHaveTextContent('page='));
  });

  it('O1 filters: debounced text search, price range, ends within and clear', async () => {
    const stub = stubApi({ lots: () => makeShowcase([makeLot({ title: 'Match' })], counts) });
    const user = userEvent.setup();
    renderShowcase();
    await waitFor(() => expect(titles()).toEqual(['Match']));
    expect(screen.queryByTestId('auctions-showcase-clear')).toBeNull();
    const before = stub.lotQueries().length;

    await user.type(screen.getByTestId('auctions-showcase-search'), 'lotus');
    expect(stub.lotQueries().length).toBe(before); // still debouncing
    await waitFor(() => expect(lastQuery(stub).get('q')).toBe('lotus'));
    expect(stub.lotQueries().length).toBe(before + 1); // a single request for the whole word
    expect(screen.getByTestId('probe')).toHaveTextContent('q=lotus');

    await user.type(screen.getByTestId('auctions-showcase-min'), '100,50');
    await user.type(screen.getByTestId('auctions-showcase-max'), '2.500,00');
    await waitFor(() => expect(lastQuery(stub).get('maxCents')).toBe('250000'));
    expect(lastQuery(stub).get('minCents')).toBe('10050');

    await user.selectOptions(screen.getByTestId('auctions-showcase-within'), '60');
    await waitFor(() => expect(lastQuery(stub).get('endsWithinMin')).toBe('60'));
    expect(screen.getByTestId('probe')).toHaveTextContent('endsWithinMin=60');

    await user.click(screen.getByTestId('auctions-showcase-clear'));
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent(/^\?area=live$/));
    expect(screen.getByTestId('auctions-showcase-search')).toHaveValue('');
    expect(screen.getByTestId('auctions-showcase-within')).toHaveValue('');
    expect(screen.getByTestId('auctions-showcase-min')).toHaveValue('');
  });

  it('empty states per tab and for filters', async () => {
    stubApi({ lots: () => makeShowcase([], { live: 0, scheduled: 0, ended: 0 }) });
    const user = userEvent.setup();
    renderShowcase();
    expect(await screen.findByTestId('auctions-showcase-empty')).toHaveTextContent('No lots live right now');
    await user.click(screen.getByTestId('auctions-showcase-tab-scheduled'));
    await waitFor(() => expect(screen.getByTestId('auctions-showcase-empty')).toHaveTextContent('No scheduled lots'));
    await user.click(screen.getByTestId('auctions-showcase-tab-ended'));
    await waitFor(() => expect(screen.getByTestId('auctions-showcase-empty')).toHaveTextContent('No ended lots yet'));
    cleanup();

    renderShowcase('/auctions?q=nothing');
    expect(await screen.findByTestId('auctions-showcase-empty')).toHaveTextContent('No lots match your filters');
  });

  it('shows a translated error with a retry', async () => {
    let fail = true;
    stubApi({ lots: () => (fail ? { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } : makeShowcase([makeLot({ title: 'Back' })], counts)) });
    const user = userEvent.setup();
    renderShowcase();
    expect(await screen.findByTestId('auctions-showcase-error')).toHaveTextContent('Something went wrong. Please try again shortly.');
    fail = false;
    await user.click(screen.getByTestId('auctions-showcase-retry'));
    await waitFor(() => expect(titles()).toEqual(['Back']));
    expect(screen.queryByTestId('auctions-showcase-error')).toBeNull();
  });

  it('polling (BR-PERF-04): refreshes the current tab without a reload', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lots: LotSummary[] = [makeLot({ id: 'a', title: 'Lot A', bidCount: 1 })];
    stubApi({ lots: () => makeShowcase(lots, { live: lots.length }) });
    renderShowcase();
    await waitFor(() => expect(titles()).toEqual(['Lot A']));
    lots = [makeLot({ id: 'a', title: 'Lot A', bidCount: 2, currentBidCents: 500_000 }), makeLot({ id: 'b', title: 'Lot B' })];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.SHOWCASE_POLL_MS + 200);
    });
    await waitFor(() => expect(titles()).toEqual(['Lot A', 'Lot B']));
    expect(screen.getAllByTestId('auctions-lot-card-bid-count')[0]).toHaveTextContent('2 bid(s)');
    expect(screen.getByTestId('auctions-showcase-tab-live')).toHaveTextContent('Live (2)');
  });

  it('renders in English by default and in Portuguese after switching language', async () => {
    stubApi({ lots: () => makeShowcase([makeLot()], counts) });
    const { container } = renderShowcase();
    await waitFor(() => expect(titles()).toHaveLength(1));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Everything up for bid');
    expect(screen.getByTestId('auctions-showcase-search')).toHaveAttribute('placeholder', 'Search by name or collection');
    expect(container.textContent).not.toMatch(/Ao vivo|Agendados|Encerrados|Tudo o que|Dar lance|Ordenado/);

    await act(async () => {
      await i18n.changeLanguage('pt-BR');
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tudo o que está em disputa');
    expect(screen.getByTestId('auctions-showcase-tab-live')).toHaveTextContent('Ao vivo (3)');
    expect(screen.getByTestId('auctions-showcase-tab-ended')).toHaveTextContent('Encerrados (2)');
    expect(screen.getByTestId('auctions-showcase-order')).toHaveTextContent('Ordenado por fim mais próximo');
    expect(screen.getByTestId('auctions-showcase-search')).toHaveAttribute('placeholder', 'Buscar por nome ou coleção');
    expect(screen.getByTestId('auctions-showcase-total')).toHaveTextContent('1 lote(s)');
    expect(screen.getByTestId('auctions-lot-card-action')).toHaveTextContent('Dar lance');
    expect(container.textContent).not.toMatch(/Sorted by|Everything up for bid|Place bid|Scheduled/);
  });
});
