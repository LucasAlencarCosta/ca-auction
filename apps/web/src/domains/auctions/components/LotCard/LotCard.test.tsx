import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/shared/i18n';
import { resetServerClock } from '@/shared/lib/serverClock';
import { renderWithProviders } from '@/test/utils';
import { inMinutes, makeLot, makeScheduledLot, makeSoldLot, makeUnsoldLot, stubApi } from './lotFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import { LotCard, LotGrid, PseudonymLabel, variantFor } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetServerClock();
});

describe('LotCard', () => {
  it('live: title, countdown by the server clock, current bid, bid count and link to the room (BR-LOT-05)', () => {
    stubApi({});
    const lot = makeLot({ id: 'abc', title: 'Black Lotus', endsAt: inMinutes(4), currentBidCents: 480_000, bidCount: 23 });
    renderWithProviders(<LotCard lot={lot} />);
    const card = screen.getByTestId('auctions-lot-card');
    expect(card).toHaveAttribute('data-variant', 'live');
    expect(within(card).getByTestId('auctions-lot-card-title')).toHaveTextContent('Black Lotus');
    expect(within(card).getByTestId('auctions-lot-card-link')).toHaveAttribute('href', '/lots/abc');
    expect(Number(within(card).getByTestId('auctions-lot-card-countdown').getAttribute('data-remaining-ms'))).toBeGreaterThan(3 * 60_000);
    expect(within(card).getByTestId('auctions-lot-card-bid')).toHaveAttribute('data-cents', '480000');
    expect(within(card).getByTestId('auctions-lot-card-bid-count')).toHaveTextContent('23 bid(s)');
    expect(within(card).getByText('Current bid', { exact: false })).toBeInTheDocument();
    expect(within(card).getByTestId('auctions-lot-card-action')).toHaveAttribute('href', '/lots/abc');
    expect(within(card).getByTestId('auctions-lot-card-action')).toHaveTextContent('Place bid');
  });

  it('live without bids shows the starting bid', () => {
    stubApi({});
    renderWithProviders(<LotCard lot={makeLot({ currentBidCents: null, bidCount: 0, startingBidCents: 12_300 })} />);
    expect(screen.getByTestId('auctions-lot-card-bid')).toHaveAttribute('data-cents', '12300');
    expect(screen.getByText('Starting bid', { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId('auctions-lot-card-bid-count')).toHaveTextContent('No bids yet');
  });

  it('scheduled: start instant, starting bid, no countdown (BR-LOT-05)', () => {
    const startsAt = inMinutes(180);
    renderWithProviders(<LotCard lot={makeScheduledLot({ startsAt, startingBidCents: 60_000 })} />);
    expect(screen.getByTestId('auctions-lot-card')).toHaveAttribute('data-variant', 'scheduled');
    expect(screen.getByTestId('auctions-lot-card-starts-at')).toHaveAttribute('datetime', startsAt);
    expect(screen.getByTestId('auctions-lot-card-starts-at')).toHaveTextContent(/^Opens /);
    expect(screen.getByTestId('auctions-lot-card-bid')).toHaveAttribute('data-cents', '60000');
    expect(screen.queryByTestId('auctions-lot-card-countdown')).toBeNull();
    expect(screen.getByTestId('auctions-lot-card-action')).toHaveTextContent('View lot');
  });

  it('ended and sold: winner pseudonym and final amount', () => {
    renderWithProviders(<LotCard lot={makeSoldLot({ winnerPseudonym: '7F3A', finalCents: 9_500 })} />);
    const result = screen.getByTestId('auctions-lot-card-result');
    expect(result).toHaveAttribute('data-outcome', 'SOLD');
    expect(result).toHaveTextContent('Sold to Bidder 7F3A');
    expect(within(result).getByTestId('auctions-lot-card-bid')).toHaveAttribute('data-cents', '9500');
    expect(screen.queryByTestId('auctions-lot-card-action')).toBeNull();
  });

  it('ended without bids: no winner', () => {
    renderWithProviders(<LotCard lot={makeUnsoldLot()} />);
    expect(screen.getByTestId('auctions-lot-card-result')).toHaveAttribute('data-outcome', 'UNSOLD');
    expect(screen.getByTestId('auctions-lot-card-result')).toHaveTextContent('No bids · no winner');
  });

  it('falls back when the item has no image (BR-EXT-04)', () => {
    renderWithProviders(<LotCard lot={makeLot({ imageUrl: null })} />);
    expect(screen.getByTestId('stage-fallback')).toBeInTheDocument();
  });

  it('renders in Portuguese without leaking English defaults', async () => {
    await i18n.changeLanguage('pt-BR');
    stubApi({});
    renderWithProviders(
      <>
        <LotCard lot={makeLot()} data-testid="live" />
        <LotCard lot={makeScheduledLot()} data-testid="scheduled" />
        <LotCard lot={makeSoldLot()} data-testid="sold" />
      </>,
    );
    expect(screen.getByTestId('live-action')).toHaveTextContent('Dar lance');
    expect(screen.getByTestId('live')).toHaveTextContent('Lance atual');
    expect(screen.getByTestId('live-bid-count')).toHaveTextContent('23 lance(s)');
    expect(screen.getByTestId('scheduled-action')).toHaveTextContent('Ver lote');
    expect(screen.getByTestId('scheduled-starts-at')).toHaveTextContent(/^Abre /);
    expect(screen.getByTestId('sold-result')).toHaveTextContent('Arrematado por Licitante 7F3A');
    expect(screen.getByTestId('sold')).toHaveTextContent('Encerrado');
    expect(screen.getByTestId('live-bid')).toHaveTextContent('R$');
  });

  it('maps lot states to variants', () => {
    expect(variantFor('LIVE')).toBe('live');
    expect(variantFor('SCHEDULED')).toBe('scheduled');
    expect(variantFor('ENDED')).toBe('ended');
    expect(variantFor('CANCELLED')).toBe('ended');
  });
});

describe('LotGrid and PseudonymLabel', () => {
  it('renders one card per lot', () => {
    stubApi({});
    renderWithProviders(<LotGrid lots={[makeLot(), makeLot(), makeSoldLot()]} />);
    expect(within(screen.getByTestId('auctions-lot-grid')).getAllByTestId('auctions-lot-card')).toHaveLength(3);
  });

  it('PseudonymLabel translates the code (BR-PRIV-02)', async () => {
    renderWithProviders(<PseudonymLabel code="B21C" data-testid="p" />);
    expect(screen.getByTestId('p')).toHaveTextContent('Bidder B21C');
    cleanup();
    await i18n.changeLanguage('pt-BR');
    renderWithProviders(<PseudonymLabel code="B21C" data-testid="p" />);
    expect(screen.getByTestId('p')).toHaveTextContent('Licitante B21C');
  });
});
