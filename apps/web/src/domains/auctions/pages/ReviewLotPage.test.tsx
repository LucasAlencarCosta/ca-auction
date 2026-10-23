import { Route, Routes } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { setLocale } from '@/shared/i18n';
import { getToken } from '@/shared/lib/turnstile';
import { NEW_LOT_DRAFT_KEY } from '../api/lotCreateDraft';
import { HOUR, localInputs, makeConditions, seedDraft } from '../api/lotCreateTestKit';
import { localTimeZone } from '../api/lotCreateTime';
import NewLotPage from './NewLotPage';
import ReviewLotPage from './ReviewLotPage';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'fresh-token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

const TIME = { 'GET /api/time': { body: { serverNow: new Date().toISOString() } } };

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(getToken).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

function renderFlow() {
  return renderWithProviders(
    <Routes>
      <Route path="/seller/lots/new" element={<NewLotPage />} />
      <Route path="/seller/lots/new/review" element={<ReviewLotPage />} />
      <Route path="/seller/items" element={<div data-testid="destination-items" />} />
      <Route path="/seller" element={<div data-testid="destination-seller" />} />
    </Routes>,
    { route: '/seller/lots/new/review', auth: makeAuth(makeUser('auctioneer')) },
  );
}

const apiError = (status: number, code: string, data?: object) => ({ status, body: { code, message: 'x', data } });

describe('ReviewLotPage', () => {
  it('without a draft it points back to the right step', () => {
    mockFetch(TIME);
    renderFlow();
    expect(screen.getByTestId('auctions-new-lot-missing')).toBeInTheDocument();
  });

  it('BR-LOT-04/09: shows the summary with the explicit time zone and the no-edit warning', () => {
    mockFetch(TIME);
    seedDraft({ conditions: makeConditions({ description: 'Mint' }) });
    renderFlow();
    expect(screen.getByTestId('auctions-new-lot-step-review')).toHaveAttribute('data-state', 'current');
    expect(screen.getByTestId('auctions-review-warning')).toHaveTextContent('Once published, the lot cannot be edited');
    expect(screen.getByTestId('auctions-review-starts-at')).toHaveTextContent(localTimeZone());
    expect(screen.getByTestId('auctions-review-ends-at')).toHaveTextContent(localTimeZone());
    expect(screen.getByTestId('auctions-review-starting-bid')).toHaveTextContent('600.00');
    expect(screen.getByTestId('auctions-review-description')).toHaveTextContent('Mint');
    expect(screen.getByTestId('auctions-review-duration')).toHaveTextContent('1 h');
  });

  it('shows "right after publishing" for a lot that starts now', () => {
    mockFetch(TIME);
    const end = localInputs(HOUR);
    seedDraft({ conditions: makeConditions({ startMode: 'NOW', endDate: end.date, endTime: end.time }) });
    renderFlow();
    expect(screen.getByTestId('auctions-review-starts-at')).toHaveTextContent('Right after publishing');
  });

  it('publishes with a fresh Turnstile token, shows a toast, clears the draft and goes to the panel', async () => {
    const { calls } = mockFetch({ ...TIME, 'POST /api/lots': { status: 201, body: { id: 'lot-1' } } });
    seedDraft({ conditions: makeConditions() });
    renderFlow();
    await userEvent.click(screen.getByTestId('auctions-review-publish'));
    expect(await screen.findByTestId('destination-seller')).toBeInTheDocument();
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.url).toBe('/api/lots');
    expect(post.body).toMatchObject({ source: 'scryfall', sourceItemId: 'lotus-1', startingBidCents: 60000, minIncrementCents: 5000, startMode: 'SCHEDULED' });
    expect(post.headers['cf-turnstile-response']).toBe('fresh-token');
    expect(getToken).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('“Black Lotus” was published.')).toBeInTheDocument();
    expect(sessionStorage.getItem(NEW_LOT_DRAFT_KEY)).toBeNull();
  });

  it.each([
    ['LOT_ITEM_ALREADY_AUCTIONED', 409, 'This item is already in another active lot.'],
    ['ITEM_UNAVAILABLE', 404, 'This item is no longer available at the source.'],
  ])('BR-LOT-10 / BR-EXT-03: %s explains the problem and only offers to choose another item', async (code, status, message) => {
    mockFetch({ ...TIME, 'POST /api/lots': apiError(status, code) });
    seedDraft({ conditions: makeConditions() });
    renderFlow();
    await userEvent.click(screen.getByTestId('auctions-review-publish'));
    expect(await screen.findByTestId('auctions-review-error')).toHaveTextContent(message);
    expect(screen.queryByTestId('auctions-review-publish')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('auctions-review-choose-another'));
    expect(await screen.findByTestId('destination-items')).toBeInTheDocument();
    expect(sessionStorage.getItem(NEW_LOT_DRAFT_KEY)).toBeNull();
  });

  it('UC07: a start that passed while reviewing sends the user back to the form with the field error', async () => {
    mockFetch({
      ...TIME,
      'POST /api/lots': apiError(400, 'VALIDATION_FAILED', { fields: [{ field: 'startsAt', message: 'The start cannot be in the past.' }] }),
    });
    const past = localInputs(-HOUR);
    seedDraft({ conditions: makeConditions({ startDate: past.date, startTime: past.time, endDate: localInputs(HOUR).date, endTime: localInputs(HOUR).time }) });
    renderFlow();
    await userEvent.click(screen.getByTestId('auctions-review-publish'));
    expect(await screen.findByTestId('auctions-new-lot-form')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-new-lot-starts-at-error')).toHaveTextContent('The start cannot be in the past');
    expect(screen.getByTestId('auctions-new-lot-error')).toHaveTextContent('Some values were not accepted');
    // the typed values are still there
    expect(screen.getByTestId('auctions-new-lot-starting-bid')).toHaveValue('600.00');
  });

  it('maps other server field errors onto their fields', async () => {
    mockFetch({
      ...TIME,
      'POST /api/lots': apiError(400, 'VALIDATION_FAILED', {
        fields: [
          { field: 'endsAt', message: 'x' },
          { field: 'minIncrementCents', message: 'x' },
        ],
      }),
    });
    seedDraft({ conditions: makeConditions() });
    renderFlow();
    await userEvent.click(screen.getByTestId('auctions-review-publish'));
    expect(await screen.findByTestId('auctions-new-lot-ends-at-error')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-new-lot-min-increment-field-error')).toBeInTheDocument();
  });

  it('other failures show a translated message and keep the Publish button for another try', async () => {
    mockFetch({ ...TIME, 'POST /api/lots': apiError(500, 'INTERNAL_ERROR') });
    seedDraft({ conditions: makeConditions() });
    renderFlow();
    await userEvent.click(screen.getByTestId('auctions-review-publish'));
    expect(await screen.findByTestId('auctions-review-error')).toHaveTextContent('Something went wrong');
    await waitFor(() => expect(screen.getByTestId('auctions-review-publish')).toBeEnabled());
  });

  it('"Back and adjust" returns to the conditions form', async () => {
    mockFetch(TIME);
    seedDraft({ conditions: makeConditions() });
    renderFlow();
    await userEvent.click(screen.getByTestId('auctions-review-back'));
    expect(await screen.findByTestId('auctions-new-lot-form')).toBeInTheDocument();
  });

  it('renders in pt-BR', async () => {
    await setLocale('pt-BR');
    mockFetch(TIME);
    seedDraft({ conditions: makeConditions() });
    renderFlow();
    expect(screen.getByTestId('auctions-review-warning')).toHaveTextContent('Depois de publicado, o lote não pode ser editado');
    expect(screen.getByTestId('auctions-review-publish')).toHaveTextContent('Publicar lote');
  });
});
