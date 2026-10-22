import { Route, Routes } from 'react-router-dom';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { NEW_LOT_DRAFT_KEY } from '../api/lotCreateDraft';
import { HOUR, localInputs, makeConditions, seedDraft } from '../api/lotCreateTestKit';
import { localTimeZone } from '../api/lotCreateTime';
import NewLotPage from './NewLotPage';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

beforeEach(() => {
  sessionStorage.clear();
  mockFetch({ 'GET /api/time': { body: { serverNow: new Date().toISOString() } } });
});
afterEach(() => vi.unstubAllGlobals());

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/seller/lots/new" element={<NewLotPage />} />
      <Route path="/seller/lots/new/review" element={<div data-testid="destination-review" />} />
      <Route path="/seller/items" element={<div data-testid="destination-items" />} />
    </Routes>,
    { route: '/seller/lots/new', auth: makeAuth(makeUser('auctioneer')) },
  );
}

const setDateTime = (prefix: 'start' | 'end', v: { date: string; time: string }) => {
  fireEvent.change(screen.getByTestId(`auctions-new-lot-${prefix}-date`), { target: { value: v.date } });
  fireEvent.change(screen.getByTestId(`auctions-new-lot-${prefix}-time`), { target: { value: v.time } });
};

describe('NewLotPage', () => {
  it('without a chosen item it offers to search instead of an empty form', () => {
    renderPage();
    expect(screen.getByTestId('page-new-lot')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-new-lot-missing')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-new-lot-missing-action')).toHaveAttribute('href', '/seller/items');
  });

  it('shows the steps, the item summary with the copy notice and the time zone note', () => {
    seedDraft({});
    renderPage();
    expect(screen.getByTestId('auctions-new-lot-step-conditions')).toHaveAttribute('data-state', 'current');
    expect(screen.getByTestId('auctions-new-lot-step-search')).toHaveAttribute('data-state', 'done');
    expect(screen.getByTestId('auctions-new-lot-item')).toHaveTextContent('Black Lotus');
    expect(screen.getByTestId('catalog-item-copy-notice')).toHaveTextContent('copied into the lot');
    expect(screen.getByTestId('auctions-new-lot-timezone-note')).toHaveTextContent(localTimeZone());
    expect(screen.getByTestId('auctions-new-lot-duration')).toHaveTextContent(/Duration: 2 h/);
  });

  it('BR-LOT-04: "Start now" hides the schedule fields and "Schedule" shows them', async () => {
    seedDraft({});
    renderPage();
    expect(screen.queryByTestId('auctions-new-lot-start-date')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('auctions-new-lot-start-scheduled'));
    expect(screen.getByTestId('auctions-new-lot-start-date')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-new-lot-start-time')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('auctions-new-lot-start-now'));
    expect(screen.queryByTestId('auctions-new-lot-start-date')).not.toBeInTheDocument();
  });

  it('BR-LOT-02/03: empty amounts show one translated error per field and block the review', async () => {
    seedDraft({});
    renderPage();
    await userEvent.click(screen.getByTestId('auctions-new-lot-submit'));
    expect(screen.getByTestId('auctions-new-lot-starting-bid-field-error')).toHaveTextContent('Enter a valid amount');
    expect(screen.getByTestId('auctions-new-lot-min-increment-field-error')).toHaveTextContent('Enter a valid amount');
    expect(screen.getByTestId('auctions-new-lot-error')).toBeInTheDocument();
    expect(screen.queryByTestId('destination-review')).not.toBeInTheDocument();
  });

  it('BR-LOT-03: zero amounts are refused', async () => {
    seedDraft({});
    renderPage();
    await userEvent.type(screen.getByTestId('auctions-new-lot-starting-bid'), '0');
    await userEvent.type(screen.getByTestId('auctions-new-lot-min-increment'), '0,00');
    await userEvent.click(screen.getByTestId('auctions-new-lot-submit'));
    expect(screen.getByTestId('auctions-new-lot-starting-bid-field-error')).toHaveTextContent('Enter a value greater than zero.');
    expect(screen.getByTestId('auctions-new-lot-min-increment-field-error')).toHaveTextContent('Enter a value greater than zero.');
  });

  it('BR-LOT-03: end before start, too short and start in the past each show a message next to the date fields', async () => {
    seedDraft({ conditions: makeConditions({ startingBidCents: 100, minIncrementCents: 10 }) });
    renderPage();
    setDateTime('end', localInputs(0)); // before the scheduled start (tomorrow)
    await userEvent.click(screen.getByTestId('auctions-new-lot-submit'));
    expect(screen.getByTestId('auctions-new-lot-ends-at-error')).toHaveTextContent('The end must be after the start.');

    setDateTime('start', localInputs(24 * HOUR));
    setDateTime('end', localInputs(24 * HOUR + 3 * 60_000));
    expect(await screen.findByText('The end must be at least 5 minutes after the start.')).toBeInTheDocument(); // errors follow the edits

    setDateTime('start', localInputs(-2 * HOUR));
    expect(await screen.findByTestId('auctions-new-lot-starts-at-error')).toHaveTextContent('The start cannot be in the past');
  });

  it('BR-LOT-03: with "Start now" the 5 minute minimum counts from now', async () => {
    seedDraft({ conditions: makeConditions({ startMode: 'NOW', ...{ endDate: localInputs(2 * 60_000).date, endTime: localInputs(2 * 60_000).time } }) });
    renderPage();
    await userEvent.click(screen.getByTestId('auctions-new-lot-submit'));
    expect(screen.getByTestId('auctions-new-lot-ends-at-error')).toHaveTextContent('at least 5 minutes');
  });

  it('valid conditions are saved in the draft and lead to the review', async () => {
    seedDraft({});
    renderPage();
    await userEvent.type(screen.getByTestId('auctions-new-lot-starting-bid'), '600,00');
    await userEvent.type(screen.getByTestId('auctions-new-lot-min-increment'), '50');
    await userEvent.type(screen.getByTestId('auctions-new-lot-description'), 'Excellent condition');
    await userEvent.click(screen.getByTestId('auctions-new-lot-submit'));
    expect(await screen.findByTestId('destination-review')).toBeInTheDocument();
    const saved = JSON.parse(sessionStorage.getItem(NEW_LOT_DRAFT_KEY)!);
    expect(saved.conditions).toMatchObject({ startingBidCents: 60000, minIncrementCents: 5000, startMode: 'NOW', description: 'Excellent condition' });
  });

  it('"Back" returns to the search keeping the typed values', async () => {
    seedDraft({});
    renderPage();
    await userEvent.type(screen.getByTestId('auctions-new-lot-starting-bid'), '12');
    await userEvent.click(screen.getByTestId('auctions-new-lot-back'));
    expect(await screen.findByTestId('destination-items')).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem(NEW_LOT_DRAFT_KEY)!).conditions.startingBidCents).toBe(1200);
  });

  it('renders in pt-BR with translated errors', async () => {
    await setLocale('pt-BR');
    seedDraft({});
    renderPage();
    expect(screen.getByText('Condições do lote', { selector: 'h1' })).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('auctions-new-lot-submit'));
    expect(screen.getByTestId('auctions-new-lot-starting-bid-field-error')).toHaveTextContent('Informe um valor válido');
  });
});
