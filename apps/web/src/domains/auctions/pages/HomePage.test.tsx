import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULES, type LotSummary } from '@leiloes/shared';
import { i18n } from '@/shared/i18n';
import { resetServerClock } from '@/shared/lib/serverClock';
import { makeAuth, renderWithProviders } from '@/test/utils';
import { inMinutes, makeLot, makeScheduledLot, makeShowcase, makeSoldLot, makeUnsoldLot, stubApi } from '../components/LotCard/lotFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import HomePage from './HomePage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetServerClock();
});

interface World {
  live: LotSummary[];
  scheduled: LotSummary[];
  ended: LotSummary[];
}

const stubWorld = (world: World) =>
  stubApi({
    lots: (q) => {
      const area = q.get('area') as keyof World;
      return makeShowcase(world[area], { live: world.live.length, scheduled: world.scheduled.length, ended: world.ended.length });
    },
  });

const renderHome = () => renderWithProviders(<HomePage />, { auth: makeAuth(null) });

describe('HomePage', () => {
  it('shows skeletons while loading', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined)),
    );
    renderHome();
    expect(screen.getByTestId('auctions-home-hero-skeleton')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-home-skeleton-live')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-home-skeleton-ended')).toBeInTheDocument();
  });

  it('features the live lot with the nearest end and fills the three sections for visitors (US-LOT-17)', async () => {
    const featured = makeLot({ id: 'soon', title: 'Mox Sapphire', endsAt: inMinutes(5), currentBidCents: 215_000 });
    stubWorld({
      live: [makeLot({ title: 'Time Walk', endsAt: inMinutes(60) }), featured, makeLot({ title: 'Jace', endsAt: inMinutes(20) })],
      scheduled: [makeScheduledLot({ title: 'Underground Sea' })],
      ended: [makeSoldLot({ title: 'Sol Ring' }), makeUnsoldLot({ title: 'Tarmogoyf' })],
    });
    renderHome();

    const hero = await screen.findByTestId('auctions-home-hero');
    expect(hero).toHaveAttribute('data-lot-id', 'soon');
    expect(within(hero).getByTestId('auctions-home-hero-title')).toHaveTextContent('Mox Sapphire');
    expect(within(hero).getByTestId('auctions-home-hero-bid')).toHaveAttribute('data-cents', '215000');
    expect(within(hero).getByTestId('auctions-home-hero-bid-action')).toHaveAttribute('href', '/lots/soon');
    expect(within(hero).getByTestId('auctions-home-hero-details')).toHaveAttribute('href', '/lots/soon');
    expect(Number(within(hero).getByTestId('auctions-home-hero-countdown').getAttribute('data-remaining-ms'))).toBeLessThanOrEqual(5 * 60_000);

    const live = screen.getByTestId('auctions-home-section-live');
    expect(await within(live).findAllByTestId('auctions-lot-card')).toHaveLength(3);
    expect(within(screen.getByTestId('auctions-home-section-scheduled')).getAllByTestId('auctions-lot-card')).toHaveLength(1);
    const ended = within(screen.getByTestId('auctions-home-section-ended'));
    expect(ended.getAllByTestId('auctions-lot-card')).toHaveLength(2);
    expect(ended.getByText('Sold to', { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId('auctions-home-see-all-live')).toHaveAttribute('href', '/auctions?area=live');
    expect(screen.getAllByTestId(/auctions-home-step-/)).toHaveLength(4);
    expect(screen.queryByTestId('auctions-home-error')).toBeNull();
  });

  it('empty states: welcome hero and one empty state per section (US-LOT-17)', async () => {
    stubWorld({ live: [], scheduled: [], ended: [] });
    renderHome();
    expect(await screen.findByTestId('auctions-home-welcome')).toBeInTheDocument();
    for (const area of ['live', 'scheduled', 'ended']) expect(await screen.findByTestId(`auctions-home-empty-${area}`)).toBeInTheDocument();
    expect(screen.getByText('No lots live right now')).toBeInTheDocument();
    expect(screen.queryByTestId('auctions-home-hero')).toBeNull();
    expect(screen.getByTestId('auctions-home-how')).toBeInTheDocument();
  });

  it('shows a translated error banner when the API fails and keeps the page usable', async () => {
    stubApi({ lots: () => ({ status: 500, body: { code: 'INTERNAL_ERROR', message: 'boom' } }) });
    renderHome();
    expect(await screen.findByTestId('auctions-home-error')).toHaveTextContent('Something went wrong. Please try again shortly.');
    expect(screen.getByTestId('auctions-home-how')).toBeInTheDocument();
  });

  it('polling (BR-PERF-04): cards update and move between sections without a reload', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const bolt = makeLot({ id: 'bolt', title: 'Lightning Bolt', bidCount: 3, currentBidCents: 4_000, endsAt: inMinutes(10) });
    const jace = makeLot({ id: 'jace', title: 'Jace', bidCount: 3, currentBidCents: 12_000, endsAt: inMinutes(50) });
    const opening = makeScheduledLot({ id: 'opening', title: 'Ancestral Recall' });
    const world: World = { live: [bolt, jace], scheduled: [opening], ended: [] };
    const stub = stubWorld(world);
    renderHome();

    const card = (id: string) => screen.getAllByTestId('auctions-lot-card').find((c) => c.getAttribute('data-lot-id') === id);
    await screen.findByTestId('auctions-home-hero');
    await waitFor(() => expect(card('jace')).toBeDefined());
    expect(within(card('jace')!).getByTestId('auctions-lot-card-bid-count')).toHaveTextContent('3 bid(s)');
    expect(within(screen.getByTestId('auctions-home-section-scheduled')).getByText('Ancestral Recall')).toBeInTheDocument();
    const before = stub.lotQueries().length;

    // a bid arrives on Jace, the first lot ends and the scheduled lot opens
    world.live = [
      { ...jace, bidCount: 4, currentBidCents: 13_000 },
      { ...opening, state: 'LIVE', startsAt: inMinutes(-1), endsAt: inMinutes(30), bidCount: 0 },
    ];
    world.scheduled = [];
    world.ended = [{ ...bolt, state: 'ENDED', outcome: 'SOLD', finalCents: 4_500, winnerPseudonym: 'B21C' }];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.SHOWCASE_POLL_MS + 200);
    });

    await waitFor(() => expect(within(screen.getByTestId('auctions-home-section-live')).getByText('Ancestral Recall')).toBeInTheDocument());
    expect(within(card('jace')!).getByTestId('auctions-lot-card-bid-count')).toHaveTextContent('4 bid(s)');
    expect(within(card('jace')!).getByTestId('auctions-lot-card-bid')).toHaveAttribute('data-cents', '13000');
    expect(screen.getByTestId('auctions-home-empty-scheduled')).toBeInTheDocument();
    const endedSection = within(screen.getByTestId('auctions-home-section-ended'));
    expect(endedSection.getByText('Lightning Bolt')).toBeInTheDocument();
    expect(endedSection.getByTestId('auctions-lot-card-result')).toHaveTextContent('Sold to Bidder B21C');
    expect(stub.lotQueries().length).toBeGreaterThan(before);
  });

  it('renders in English by default and in Portuguese after switching language', async () => {
    stubWorld({ live: [makeLot({ title: 'Black Lotus' })], scheduled: [makeScheduledLot()], ended: [makeSoldLot()] });
    const { container } = renderHome();
    await screen.findByTestId('auctions-home-hero');
    expect(screen.getByText('Featured lot')).toBeInTheDocument();
    expect(screen.getByText('Recently ended')).toBeInTheDocument();
    expect(screen.getByText('How it works')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Lote em destaque|Encerrados recentes|Como funciona|Licitante|Dar lance/);

    await act(async () => {
      await i18n.changeLanguage('pt-BR');
    });
    expect(screen.getByText('Lote em destaque')).toBeInTheDocument();
    expect(screen.getByText('Encerrados recentes')).toBeInTheDocument();
    expect(screen.getByText('Como funciona')).toBeInTheDocument();
    expect(screen.getByText('Crie sua conta')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-home-hero-bid-action')).toHaveTextContent('Dar lance');
    expect(screen.getByTestId('auctions-home-hero-details')).toHaveTextContent('Ver detalhes');
    expect(container.textContent).not.toMatch(/Featured lot|Recently ended|How it works|Place bid|Sold to/);
  });
});
