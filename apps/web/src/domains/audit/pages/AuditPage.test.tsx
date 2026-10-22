import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULES, type AuditView } from '@leiloes/shared';
import { i18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/format';
import { makeAuth, mockFetch, renderWithProviders } from '@/test/utils';
import { makeAuditEntries, makeAuditLot, makeIntactAudit, makeTamperedAudit } from '../components/auditFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import AuditPage from './AuditPage';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const renderAudit = (id = 'lot-1') =>
  renderWithProviders(
    <Routes>
      <Route path="/lots/:id/audit" element={<AuditPage />} />
    </Routes>,
    { route: `/lots/${id}/audit`, auth: makeAuth(null) },
  );

const stub = (body: AuditView) => mockFetch({ 'GET /api/lots/lot-1/audit': { body } });

describe('AuditPage (F10, UC18)', () => {
  it('is public: a visitor sees the intact seal, the lot conditions and every entry (BR-AUD-01)', async () => {
    const { calls } = stub(makeIntactAudit());
    renderAudit();
    expect(screen.getByTestId('audit-loading')).toBeInTheDocument();

    const seal = await screen.findByTestId('audit-seal');
    expect(calls.map((c) => c.url)).toEqual(['/api/lots/lot-1/audit']);
    expect(seal).toHaveAttribute('data-status', 'INTACT');
    expect(seal).toHaveTextContent('Intact history');
    expect(screen.getByTestId('audit-heading')).toHaveTextContent('Sol Ring · bid history');

    expect(screen.getByTestId('audit-lot-starting-bid')).toHaveTextContent(formatMoney(60000, 'en'));
    expect(screen.getByTestId('audit-lot-increment')).toHaveTextContent(formatMoney(5000, 'en'));
    expect(screen.getByTestId('audit-lot-original-end')).toBeInTheDocument();
    expect(screen.getByTestId('audit-lot-current-end')).toHaveTextContent('(extended)');
    expect(screen.getByTestId('audit-lot-state')).toHaveTextContent('Ended');
    expect(screen.getByTestId('audit-room-link')).toHaveAttribute('href', '/lots/lot-1');

    expect(screen.getAllByTestId('audit-entry-row')).toHaveLength(8);
    expect(screen.getByTestId('audit-result')).toHaveTextContent(`Final result: sold to Bidder B21C for ${formatMoney(85000, 'en')}.`);
    expect(screen.getByTestId('audit-explainer')).toHaveTextContent('What was verified');
    expect(screen.getByTestId('audit-privacy')).toHaveTextContent('different in each lot');
    expect(screen.queryByTestId('audit-live-note')).toBeNull();
  });

  it('tampered: the red seal names the first broken sequence number and the rows from there are flagged (BR-AUD-05)', async () => {
    stub(makeTamperedAudit(4));
    renderAudit();
    const seal = await screen.findByTestId('audit-seal');
    expect(seal).toHaveAttribute('data-status', 'TAMPERED');
    expect(seal).toHaveAttribute('data-first-broken-seq', '4');
    expect(within(seal).getByTestId('audit-seal-text')).toHaveTextContent('from entry #4');
    expect(screen.getAllByTestId('audit-entry-chip').filter((c) => c.getAttribute('data-verified') === 'false')).toHaveLength(5);
    expect(within(screen.getAllByTestId('audit-entry-row')[3]!).getByTestId('audit-first-broken')).toBeInTheDocument();
  });

  it('exposes the seal as a status and the history as a named table (a11y)', async () => {
    stub(makeTamperedAudit(4));
    renderAudit();
    expect(await screen.findByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Audited history of the lot, in order' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sol Ring');
    expect(screen.getAllByRole('columnheader')).toHaveLength(5);
  });

  it('live lot: polls again so new bids appear, and says so', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const live = makeIntactAudit({
      lot: makeAuditLot({ state: 'LIVE', outcome: null, finalCents: null, winnerPseudonym: null, currentBidCents: 70000 }),
      entries: makeAuditEntries().slice(0, 3),
    });
    let body: AuditView = live;
    const { calls } = mockFetch({ 'GET /api/lots/lot-1/audit': () => ({ body }) });
    renderAudit();

    await screen.findByTestId('audit-seal');
    expect(screen.getAllByTestId('audit-entry-row')).toHaveLength(3);
    expect(screen.getByTestId('audit-live-note')).toHaveTextContent(`updates every ${RULES.VISITOR_POLL_MS / 1000} s`);
    expect(screen.getByTestId('audit-result')).toHaveTextContent('still live');

    body = { ...live, verifiedAt: '2026-10-22T20:53:00.000Z', entries: makeAuditEntries().slice(0, 4) };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.VISITOR_POLL_MS + 100);
    });
    await waitFor(() => expect(screen.getAllByTestId('audit-entry-row')).toHaveLength(4));
    expect(calls.length).toBeGreaterThanOrEqual(2);
  });

  it('an ended lot is not polled', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = stub(makeIntactAudit());
    renderAudit();
    await screen.findByTestId('audit-seal');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RULES.VISITOR_POLL_MS * 3);
    });
    expect(calls).toHaveLength(1);
  });

  it('cancelled lot: CANCELLED entry and result line', async () => {
    const entries = makeAuditEntries().slice(0, 2);
    entries.push({ seq: 3, type: 'CANCELLED', pseudonym: null, amountCents: null, at: '2026-10-22T20:00:00.000Z', meta: null, ok: true });
    stub(makeIntactAudit({ lot: makeAuditLot({ state: 'CANCELLED', outcome: null, finalCents: null, winnerPseudonym: null }), entries }));
    renderAudit();
    await screen.findByTestId('audit-seal');
    expect(screen.getAllByTestId('audit-entry-row')[2]).toHaveTextContent('Lot cancelled by the auctioneer');
    expect(screen.getByTestId('audit-result')).toHaveTextContent('This lot was cancelled.');
    expect(screen.getByTestId('audit-lot-state')).toHaveTextContent('Cancelled');
  });

  it('LOT_NOT_FOUND: friendly not-found state with a way out', async () => {
    mockFetch({ 'GET /api/lots/nope/audit': { status: 404, body: { code: 'LOT_NOT_FOUND', message: 'Lot not found.' } } });
    renderAudit('nope');
    const empty = await screen.findByTestId('audit-not-found');
    expect(empty).toHaveTextContent('Lot not found');
    expect(screen.getByTestId('audit-back-to-auctions')).toHaveAttribute('href', '/auctions');
    expect(screen.queryByTestId('audit-seal')).toBeNull();
  });

  it('other failures show a retry that works', async () => {
    let fail = true;
    mockFetch({
      'GET /api/lots/lot-1/audit': () => (fail ? { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } : { body: makeIntactAudit() }),
    });
    renderAudit();
    expect(await screen.findByTestId('audit-error')).toHaveTextContent('Something went wrong');
    fail = false;
    await userEvent.setup().click(screen.getByTestId('audit-retry'));
    expect(await screen.findByTestId('audit-seal')).toBeInTheDocument();
  });

  it('renders in pt-BR with identical structure', async () => {
    await i18n.changeLanguage('pt-BR');
    stub(makeTamperedAudit(4));
    renderAudit();
    const seal = await screen.findByTestId('audit-seal');
    expect(seal).toHaveTextContent('Histórico adulterado');
    expect(screen.getByTestId('audit-heading')).toHaveTextContent('Sol Ring · histórico de lances');
    expect(screen.getByTestId('audit-explainer')).toHaveTextContent('O que foi verificado');
    expect(screen.getByTestId('audit-privacy')).toHaveTextContent('Privacidade');
    expect(screen.getAllByTestId('audit-entry-row')[0]).toHaveTextContent('Licitante 7F3A');
    expect(screen.getByTestId('audit-result')).toHaveTextContent('Resultado final: arrematado por Licitante B21C com');
    expect(screen.getByTestId('audit-room-link')).toHaveTextContent('Voltar à sala do lote');
  });
});
