import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RULES, type ViewerStatus } from '@leiloes/shared';
import { makeAuth, makeUser, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { syncServerClock } from '@/shared/lib/serverClock';
import { isoIn, makeBid, makeRoom, viewerOf } from '../../api/roomFixtures';
import { AuctionTimer } from './AuctionTimer';
import { BidHistory } from './BidHistory';
import { ConnectionChip } from './ConnectionChip';
import { LotGallery } from './LotGallery';
import { PriceBox } from './PriceBox';
import { ResultPanel } from './ResultPanel';
import { ViewerStatusBanner } from './ViewerStatusBanner';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

beforeEach(() => {
  syncServerClock(new Date().toISOString());
});

describe('AuctionTimer', () => {
  it('counts down to the end and is calm above 2 minutes', () => {
    renderWithProviders(<AuctionTimer room={makeRoom({ endsAt: isoIn(5 * 60_000) })} />);
    const timer = screen.getByTestId('auctions-room-timer');
    expect(Number(timer.getAttribute('data-remaining-ms'))).toBeGreaterThan(4.5 * 60_000);
    expect(timer).not.toHaveClass('hot');
    expect(timer).toHaveTextContent('Ends in');
    expect(timer).toHaveTextContent(/Current end/);
    expect(timer).toHaveTextContent('Server clock');
  });

  it('turns hot under the 2-minute extension window (BR-TIME-01)', () => {
    expect(RULES.EXTENSION_WINDOW_MS).toBe(120_000);
    renderWithProviders(<AuctionTimer room={makeRoom({ endsAt: isoIn(90_000) })} />);
    expect(screen.getByTestId('auctions-room-timer')).toHaveClass('hot');
  });

  it('shows the +2 min badge while an extension notice is active (BR-TIME-03)', () => {
    const { rerender } = renderWithProviders(<AuctionTimer room={makeRoom({ extendedMs: 120_000 })} extension={{ addedMs: 120_000 }} />);
    expect(screen.getByTestId('auctions-room-extension-badge')).toHaveTextContent('+2 min');
    expect(screen.getByTestId('auctions-room-extended-total')).toHaveTextContent('Extended by 2 min');
    rerender(<AuctionTimer room={makeRoom({ extendedMs: 120_000 })} extension={null} />);
    expect(screen.queryByTestId('auctions-room-extension-badge')).toBeNull();
  });

  it('notes that the extension cap was reached only at 10 minutes (BR-TIME-02)', () => {
    const { rerender } = renderWithProviders(<AuctionTimer room={makeRoom({ extendedMs: RULES.MAX_TOTAL_EXTENSION_MS - 120_000 })} />);
    expect(screen.queryByTestId('auctions-room-cap-note')).toBeNull();
    rerender(<AuctionTimer room={makeRoom({ extendedMs: RULES.MAX_TOTAL_EXTENSION_MS })} />);
    expect(screen.getByTestId('auctions-room-cap-note')).toHaveTextContent(/limit reached/i);
  });

  it('counts down to the start of a scheduled lot and is never hot', () => {
    renderWithProviders(<AuctionTimer room={makeRoom({ state: 'SCHEDULED', startsAt: isoIn(30_000) })} />);
    const timer = screen.getByTestId('auctions-room-timer');
    expect(timer).toHaveTextContent('Starts in');
    expect(timer).not.toHaveClass('hot');
  });

  it('shows the closing moment of an ended lot and renders nothing for a cancelled one', () => {
    const { rerender } = renderWithProviders(<AuctionTimer room={makeRoom({ state: 'ENDED', extendedMs: 240_000 })} />);
    expect(screen.getByTestId('auctions-room-timer')).toHaveAttribute('data-state', 'ENDED');
    expect(screen.getByTestId('auctions-room-timer')).toHaveTextContent('Ended at');
    expect(screen.getByTestId('auctions-room-extended-total')).toHaveTextContent('4 min');
    rerender(<AuctionTimer room={makeRoom({ state: 'CANCELLED' })} />);
    expect(screen.queryByTestId('auctions-room-timer')).toBeNull();
  });
});

describe('ViewerStatusBanner', () => {
  const banner = (status: ViewerStatus, rank: number | null, my: number | null, extra = {}) =>
    renderWithProviders(
      <ViewerStatusBanner
        mode="bidder"
        viewer={viewerOf(status, rank, my)}
        currentBidCents={480_000}
        finalCents={480_000}
        availableCents={120_000}
        {...extra}
      />,
    );

  it.each<[ViewerStatus, number | null, string, string]>([
    ['LEADING', 1, 'ok', 'You are winning · Rank #1'],
    ['OUTBID', 2, 'warn', 'You were outbid · Rank #2'],
    ['WON', 1, 'ok', 'You won'],
    ['LOST', 3, 'info', 'You did not win'],
    ['NONE', null, 'info', 'Not bidding'],
  ])('%s', (status, rank, tone, title) => {
    banner(status, rank, status === 'NONE' ? null : 470_000);
    const el = screen.getByTestId('auctions-viewer-status');
    expect(el).toHaveAttribute('data-status', status);
    expect(el).toHaveClass(tone);
    expect(el).toHaveTextContent(title);
    if (rank) expect(el).toHaveAttribute('data-rank', String(rank));
  });

  it('explains the committed amount when leading, the released one when outbid, and the balance when not bidding', () => {
    const { unmount } = banner('LEADING', 1, 480_000);
    expect(screen.getByTestId('auctions-viewer-status')).toHaveTextContent(/R\$\s?4,800\.00 is committed/);
    unmount();
    const second = banner('OUTBID', 2, 470_000);
    expect(screen.getByTestId('auctions-viewer-status')).toHaveTextContent(/back in your available balance/);
    second.unmount();
    banner('NONE', null, null);
    expect(screen.getByTestId('auctions-viewer-status')).toHaveTextContent(/available balance is R\$\s?1,200\.00/);
  });

  it('visitors and auctioneers get their own message', () => {
    const { unmount } = renderWithProviders(<ViewerStatusBanner mode="visitor" viewer={null} currentBidCents={null} finalCents={null} />);
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-status', 'VISITOR');
    expect(screen.getByTestId('auctions-viewer-status')).toHaveTextContent('viewing as a visitor');
    unmount();
    renderWithProviders(<ViewerStatusBanner mode="auctioneer" viewer={null} currentBidCents={null} finalCents={null} />);
    expect(screen.getByTestId('auctions-viewer-status')).toHaveAttribute('data-status', 'AUCTIONEER');
  });

  it('renders in Portuguese', async () => {
    await act(async () => {
      await setLocale('pt-BR');
    });
    banner('LEADING', 1, 480_000);
    expect(screen.getByTestId('auctions-viewer-status')).toHaveTextContent('Você está ganhando · 1º lugar');
  });
});

describe('BidHistory', () => {
  const history = [makeBid(21, 'B21C', 465_000), makeBid(23, '9C2D', 480_000), makeBid(22, '7F3A', 470_000)];

  it('lists the newest first, shows pseudonyms and highlights the viewer as "You" (BR-PRIV-03)', () => {
    renderWithProviders(<BidHistory lotId="lot-1" history={history} viewerPseudonym="9C2D" />);
    const rows = screen.getAllByTestId('auctions-bid-history-row');
    expect(rows.map((r) => r.querySelector('td')?.textContent)).toEqual(['#23', '#22', '#21']);
    expect(rows[0]).toHaveClass('me');
    expect(rows[0]).toHaveTextContent('You');
    expect(rows[0]).not.toHaveTextContent('9C2D');
    expect(rows[1]).not.toHaveClass('me');
    expect(rows[1]).toHaveTextContent('Bidder 7F3A');
    expect(within(rows[0]!).getByText(/4,800\.00/)).toBeInTheDocument();
  });

  it('visitors never see "You", and an empty history says so', () => {
    const { unmount } = renderWithProviders(<BidHistory lotId="lot-1" history={history} />);
    expect(screen.queryByText('You')).toBeNull();
    expect(screen.getAllByTestId('auctions-bid-history-row').some((r) => r.classList.contains('me'))).toBe(false);
    unmount();
    renderWithProviders(<BidHistory lotId="lot-1" history={[]} />);
    expect(screen.getByTestId('auctions-bid-history-empty')).toHaveTextContent('No bids yet');
  });

  it('links to the audit and uses the Portuguese pseudonym label', async () => {
    await act(async () => {
      await setLocale('pt-BR');
    });
    renderWithProviders(<BidHistory lotId="lot-1" history={history} viewerPseudonym="9C2D" />);
    expect(screen.getByTestId('auctions-audit-link')).toHaveAttribute('href', '/lots/lot-1/audit');
    expect(screen.getAllByTestId('auctions-bid-history-row')[0]).toHaveTextContent('Você');
    expect(screen.getAllByTestId('auctions-bid-history-row')[1]).toHaveTextContent('Licitante 7F3A');
  });
});

describe('LotGallery', () => {
  it('shows attributes with a fallback to the key, the source link and the credits note', () => {
    renderWithProviders(
      <LotGallery
        room={makeRoom({
          attributes: [
            { key: 'unknownAttr', value: 'X' },
            { key: 'releaseDate', value: '2014-06-16' },
          ],
        })}
      />,
    );
    expect(screen.getByTestId('auctions-room-attribute-unknownAttr')).toHaveTextContent('unknownAttrX');
    expect(screen.getByTestId('auctions-room-attribute-releaseDate')).toHaveTextContent('Jun 16, 2014');
    const link = screen.getByTestId('auctions-room-source-link');
    expect(link).toHaveTextContent('Scryfall');
    expect(link).toHaveAttribute('href', 'https://scryfall.com/card/vma/4');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByTestId('auctions-room-credit')).toHaveTextContent('Item data and image from Scryfall');
    expect(screen.getByTestId('stage-fallback')).toBeInTheDocument(); // no image: neutral fallback (BR-EXT-04)
  });
});

describe('PriceBox', () => {
  it('shows current bid, minimum now, increment and bid count', () => {
    renderWithProviders(<PriceBox room={makeRoom()} />);
    expect(screen.getByTestId('auctions-price-current').firstElementChild).toHaveAttribute('data-cents', '480000');
    expect(screen.getByTestId('auctions-price-min').firstElementChild).toHaveAttribute('data-cents', '485000');
    expect(screen.getByTestId('auctions-price-increment').firstElementChild).toHaveAttribute('data-cents', '5000');
    expect(screen.getByTestId('auctions-price-count')).toHaveTextContent('23');
  });
  it('shows the starting bid when there are no bids and the winning amount after the sale', () => {
    const { unmount } = renderWithProviders(<PriceBox room={makeRoom({ currentBidCents: null, bidCount: 0, minNextBidCents: 10_000 })} />);
    expect(screen.getByTestId('auctions-price-box')).toHaveTextContent('Starting bid');
    unmount();
    renderWithProviders(<PriceBox room={makeRoom({ state: 'ENDED', outcome: 'SOLD', finalCents: 505_000 })} />);
    expect(screen.getByTestId('auctions-price-box')).toHaveTextContent('Winning amount');
    expect(screen.getByTestId('auctions-price-current').firstElementChild).toHaveAttribute('data-cents', '505000');
  });
});

describe('ConnectionChip', () => {
  it.each([
    ['connected', 'Connected · real time', false],
    ['reconnecting', 'Reconnecting…', true],
    ['polling', 'Periodic updates', true],
  ] as const)('%s', (connection, text, off) => {
    renderWithProviders(<ConnectionChip connection={connection} />);
    const chip = screen.getByTestId('auctions-connection');
    expect(chip).toHaveTextContent(text);
    expect(chip.classList.contains('off')).toBe(off);
  });
});

describe('ResultPanel', () => {
  const sold = { state: 'ENDED', outcome: 'SOLD', finalCents: 505_000, winnerPseudonym: '9C2D' } as const;

  it('the winner sees "You won" with the receipt link and can copy it (US-SET-11)', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ResultPanel room={makeRoom({ ...sold, viewer: viewerOf('WON', 1, 505_000), receiptCode: 'ABC123' })} />, {
      auth: makeAuth(makeUser('bidder')),
    });
    expect(screen.getByTestId('auctions-result-panel')).toHaveAttribute('data-outcome', 'SOLD');
    expect(screen.getByRole('heading', { name: 'You won this lot!' })).toBeInTheDocument();
    expect(screen.getByTestId('auctions-result-amount')).toHaveAttribute('data-cents', '505000');
    expect(screen.getByTestId('auctions-result-receipt-link')).toHaveAttribute('href', '/receipts/ABC123');
    await user.click(screen.getByTestId('auctions-result-copy-link'));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/receipts/ABC123`);
    expect(screen.getByTestId('auctions-result-copy-link')).toHaveTextContent('Copied');
  });

  it('the winner without a receipt code yet sees that it is being prepared', () => {
    renderWithProviders(<ResultPanel room={makeRoom({ ...sold, viewer: viewerOf('WON', 1, 505_000) })} />);
    expect(screen.getByTestId('auctions-result-receipt-pending')).toBeInTheDocument();
    expect(screen.queryByTestId('auctions-result-receipt-link')).toBeNull();
  });

  it('everybody else sees who bought it, without actions', () => {
    renderWithProviders(<ResultPanel room={makeRoom({ ...sold, winnerPseudonym: '7F3A', viewer: viewerOf('LOST', 2, 480_000) })} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Sold to Bidder 7F3A');
    expect(screen.queryByTestId('auctions-result-receipt-link')).toBeNull();
  });

  it('shows an unsold lot, a cancelled lot, and nothing while the lot is open', () => {
    const a = renderWithProviders(<ResultPanel room={makeRoom({ state: 'ENDED', outcome: 'UNSOLD', finalCents: null, bidCount: 0, currentBidCents: null })} />);
    expect(screen.getByTestId('auctions-result-panel')).toHaveAttribute('data-outcome', 'UNSOLD');
    expect(screen.getByRole('heading')).toHaveTextContent('Ended without a winner');
    a.unmount();
    const b = renderWithProviders(<ResultPanel room={makeRoom({ state: 'CANCELLED' })} />);
    expect(screen.getByTestId('auctions-room-cancelled')).toHaveTextContent('Lot cancelled');
    b.unmount();
    renderWithProviders(<ResultPanel room={makeRoom()} />);
    expect(screen.queryByTestId('auctions-result-panel')).toBeNull();
    expect(screen.queryByTestId('auctions-room-cancelled')).toBeNull();
  });
});
