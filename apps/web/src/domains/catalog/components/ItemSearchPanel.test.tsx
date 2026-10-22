import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { makeItem } from '../testItems';
import { ItemSearchPanel } from './ItemSearchPanel';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

afterEach(() => vi.unstubAllGlobals());

const searchCalls = (calls: { method: string; url: string }[]) => calls.filter((c) => c.url.startsWith('/api/catalog/search'));
const page = (items = [makeItem()], total = items.length) => ({ body: { items, page: 1, total, fromCache: false } });

describe('ItemSearchPanel', () => {
  it('BR-EXT-05: searches only after a typing pause (one request for a burst of keystrokes)', async () => {
    const { calls } = mockFetch({ 'GET /api/catalog/search': page() });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={150} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    expect(searchCalls(calls)).toHaveLength(0);
    expect(await screen.findByTestId('catalog-results')).toBeInTheDocument();
    expect(searchCalls(calls)).toHaveLength(1);
    expect(searchCalls(calls)[0]!.url).toContain('q=lotus');
  });

  it('shows the idle state before searching and the loading state while waiting', async () => {
    let release: () => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (release = () => resolve(new Response(JSON.stringify(page().body), { status: 200 }))))),
    );
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={0} />);
    expect(screen.getByTestId('catalog-search-idle')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'a');
    expect(await screen.findByTestId('catalog-search-loading')).toBeInTheDocument();
    release();
    expect(await screen.findByTestId('catalog-results')).toBeInTheDocument();
    expect(screen.queryByTestId('catalog-search-loading')).not.toBeInTheDocument();
  });

  it('renders the results grid with the summary and calls onChoose', async () => {
    const onChoose = vi.fn();
    const items = [makeItem(), makeItem({ sourceId: 'mox-1', title: 'Mox Sapphire' })];
    mockFetch({ 'GET /api/catalog/search': page(items) });
    renderWithProviders(<ItemSearchPanel onChoose={onChoose} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'mox');
    expect(await screen.findAllByTestId('catalog-item-card')).toHaveLength(2);
    expect(screen.getByTestId('catalog-results-summary')).toHaveTextContent('Results: 2 · Source: Scryfall');
    await userEvent.click(screen.getAllByTestId('catalog-item-choose')[1]!);
    expect(onChoose).toHaveBeenCalledWith(items[1]);
  });

  it('the Search button runs the search immediately, without waiting for the pause', async () => {
    const { calls } = mockFetch({ 'GET /api/catalog/search': page() });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={5000} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    await userEvent.click(screen.getByTestId('catalog-search-submit'));
    expect(await screen.findByTestId('catalog-results')).toBeInTheDocument();
    expect(searchCalls(calls)).toHaveLength(1);
  });

  it('shows the empty state when nothing matches', async () => {
    mockFetch({ 'GET /api/catalog/search': page([], 0) });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'zzzz');
    expect(await screen.findByTestId('catalog-search-empty')).toHaveTextContent('No results for “zzzz”');
  });

  it('BR-LOT-10: items already in an active lot cannot be chosen', async () => {
    const onChoose = vi.fn();
    mockFetch({ 'GET /api/catalog/search': page([makeItem({ inActiveLot: true })]) });
    renderWithProviders(<ItemSearchPanel onChoose={onChoose} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    const choose = await screen.findByTestId('catalog-item-choose');
    expect(choose).toBeDisabled();
    expect(screen.getByTestId('catalog-item-in-auction')).toBeInTheDocument();
    await userEvent.click(choose);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('BR-EXT-03: SEARCH_UNAVAILABLE shows the banner and the recent items marked as from a previous search', async () => {
    const onChoose = vi.fn();
    const recent = [makeItem({ fromCache: true }), makeItem({ sourceId: 'mox-1', title: 'Mox Sapphire', fromCache: true })];
    mockFetch({ 'GET /api/catalog/search': { status: 503, body: { code: 'SEARCH_UNAVAILABLE', message: 'down', data: { recent } } } });
    renderWithProviders(<ItemSearchPanel onChoose={onChoose} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    expect(await screen.findByTestId('catalog-search-unavailable')).toHaveTextContent('Item search is unavailable right now');
    expect(screen.getAllByTestId('catalog-item-from-previous')).toHaveLength(2);
    expect(screen.getByTestId('catalog-search-input')).toBeInTheDocument(); // the search field stays usable
    await userEvent.click(screen.getAllByTestId('catalog-item-choose')[0]!);
    expect(onChoose).toHaveBeenCalledWith(recent[0]);
  });

  it('SEARCH_UNAVAILABLE without recent items explains there is nothing to offer', async () => {
    mockFetch({ 'GET /api/catalog/search': { status: 503, body: { code: 'SEARCH_UNAVAILABLE', message: 'down', data: { recent: [] } } } });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    expect(await screen.findByTestId('catalog-search-recent-empty')).toBeInTheDocument();
  });

  it('SEARCH_RATE_LIMITED shows the retry hint with retryAfterSec and locks the retry button meanwhile', async () => {
    mockFetch({ 'GET /api/catalog/search': { status: 429, body: { code: 'SEARCH_RATE_LIMITED', message: 'slow', data: { retryAfterSec: 12 } } } });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    expect(await screen.findByTestId('catalog-search-rate-limited')).toHaveTextContent('Try again in 12 seconds.');
    expect(screen.getByTestId('catalog-search-retry')).toBeDisabled();
    expect(screen.getByTestId('catalog-search-retry')).toHaveTextContent('Try again in 12 s');
  });

  it('renders the states in pt-BR', async () => {
    await setLocale('pt-BR');
    mockFetch({ 'GET /api/catalog/search': { status: 429, body: { code: 'SEARCH_RATE_LIMITED', message: 'slow', data: { retryAfterSec: 7 } } } });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={0} />);
    expect(screen.getByText('Busque um item para começar')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    await waitFor(() => expect(screen.getByTestId('catalog-search-rate-limited')).toHaveTextContent('Tente de novo em 7 segundos.'));
  });

  it('paginates when the source reports more than one page', async () => {
    const { calls } = mockFetch({ 'GET /api/catalog/search': page([makeItem()], 400) });
    renderWithProviders(<ItemSearchPanel onChoose={() => undefined} debounceMs={0} />);
    await userEvent.type(screen.getByTestId('catalog-search-input'), 'lotus');
    await screen.findByTestId('catalog-pagination');
    await userEvent.click(screen.getByTestId('catalog-pagination-next'));
    await waitFor(() => expect(searchCalls(calls).some((c) => c.url.includes('page=2'))).toBe(true));
  });
});
