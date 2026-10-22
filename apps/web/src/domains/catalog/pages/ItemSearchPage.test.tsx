import { Route, Routes } from 'react-router-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { NEW_LOT_DRAFT_KEY } from '@/domains/auctions/api/lotCreateDraft';
import { makeItem } from '../testItems';
import ItemSearchPage from './ItemSearchPage';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('ItemSearchPage', () => {
  it('choosing an item stores it in the draft and goes to the lot conditions', async () => {
    const item = makeItem();
    mockFetch({ 'GET /api/catalog/search': { body: { items: [item], page: 1, total: 1, fromCache: false } } });
    renderWithProviders(
      <Routes>
        <Route path="/seller/items" element={<ItemSearchPage />} />
        <Route path="/seller/lots/new" element={<div data-testid="destination-new-lot" />} />
      </Routes>,
      { route: '/seller/items', auth: makeAuth(makeUser('auctioneer')) },
    );
    expect(screen.getByTestId('auctions-new-lot-step-search')).toHaveAttribute('data-state', 'current');
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    await userEvent.click(await screen.findByTestId('catalog-item-choose'));
    expect(await screen.findByTestId('destination-new-lot')).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem(NEW_LOT_DRAFT_KEY)!).item).toMatchObject({ sourceId: item.sourceId, title: 'Black Lotus' });
  });
});
