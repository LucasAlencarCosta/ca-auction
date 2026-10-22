import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '@/shared/i18n';
import { formatDateTime, formatMoney } from '@/shared/lib/format';
import { makeAuth, renderWithProviders } from '@/test/utils';
import { makeReceipt, stubApi } from '../components/LotCard/lotFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import ReceiptPage from './ReceiptPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderReceipt = (code = 'a7F3k9Qx2LmP') =>
  renderWithProviders(
    <Routes>
      <Route path="/receipts/:code" element={<ReceiptPage />} />
    </Routes>,
    { route: `/receipts/${code}`, auth: makeAuth(null) },
  );

describe('ReceiptPage', () => {
  it('shows every receipt field for a visitor and links to the audit (BR-SETTLE-06)', async () => {
    const receipt = makeReceipt();
    const stub = stubApi({ receipt: () => ({ body: receipt }) });
    renderReceipt();

    expect(screen.getByTestId('auctions-receipt-skeleton')).toBeInTheDocument();
    const card = await screen.findByTestId('auctions-receipt');
    expect(stub.requests).toContain('/api/receipts/a7F3k9Qx2LmP');
    expect(within(card).getByTestId('auctions-receipt-title')).toHaveTextContent('Sol Ring');
    expect(within(card).getByTestId('auctions-receipt-subtitle')).toHaveTextContent('Reality Fracture Commander · 2026');
    expect(within(card).getByTestId('auctions-receipt-code')).toHaveTextContent('a7F3k9Qx2LmP');
    expect(within(card).getByTestId('auctions-receipt-amount')).toHaveAttribute('data-cents', '9500');
    expect(within(card).getByTestId('auctions-receipt-amount').textContent).toBe(formatMoney(9500, 'en'));
    expect(within(card).getByTestId('auctions-receipt-issued-at')).toHaveTextContent(formatDateTime(receipt.issuedAt, 'en'));
    expect(within(card).getByTestId('auctions-receipt-seller')).toHaveTextContent('Galeria Vintage');
    expect(within(card).getByTestId('auctions-receipt-winner')).toHaveTextContent('Bidder 7F3A');
    expect(within(card).getByTestId('auctions-receipt-bid-count')).toHaveTextContent('7');
    expect(within(card).getByTestId('auctions-receipt-source')).toHaveTextContent('Scryfall');
    expect(within(card).getByTestId('auctions-receipt-image').querySelector('img')).toHaveAttribute('src', 'https://img.example/sol-ring.jpg');
    const fingerprint = within(card).getByTestId('auctions-receipt-fingerprint');
    expect(fingerprint).toHaveAttribute('data-full', receipt.chainHead);
    expect(fingerprint.textContent).toContain('9f2c1ab7e04d');
    expect(fingerprint.textContent).toContain('5c88a0e19b3f');
    expect(fingerprint.textContent!.length).toBeLessThan(receipt.chainHead.length);
    expect(within(card).getByTestId('auctions-receipt-audit')).toHaveAttribute('href', '/lots/lot-sol-ring/audit');
    expect(within(card).getByTestId('auctions-receipt-privacy')).toHaveTextContent('does not show the winner');
    expect(card.textContent).not.toMatch(/@|userId/);
  });

  it('copies the public link and confirms with a toast', async () => {
    stubApi({ receipt: () => ({ body: makeReceipt() }) });
    const user = userEvent.setup();
    renderReceipt();
    await user.click(await screen.findByTestId('auctions-receipt-copy'));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/receipts/a7F3k9Qx2LmP`);
    expect(await screen.findByTestId('toast')).toHaveTextContent('Receipt link copied.');
  });

  it('RECEIPT_NOT_FOUND shows a dedicated state (US-SET-08)', async () => {
    stubApi({ receipt: () => ({ status: 404, body: { code: 'RECEIPT_NOT_FOUND', message: 'Receipt not found.' } }) });
    renderReceipt('XXXX-0000');
    const state = await screen.findByTestId('auctions-receipt-not-found');
    expect(state).toHaveTextContent('Receipt not found');
    expect(screen.getByTestId('auctions-receipt-back')).toHaveAttribute('href', '/auctions');
    expect(screen.queryByTestId('auctions-receipt')).toBeNull();
  });

  it('other failures show a translated banner with retry', async () => {
    let fail = true;
    stubApi({ receipt: () => (fail ? { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } : { body: makeReceipt() }) });
    const user = userEvent.setup();
    renderReceipt();
    expect(await screen.findByTestId('auctions-receipt-error')).toHaveTextContent('Something went wrong. Please try again shortly.');
    fail = false;
    await user.click(screen.getByTestId('auctions-receipt-retry'));
    expect(await screen.findByTestId('auctions-receipt')).toBeInTheDocument();
  });

  it('renders in English by default and in Portuguese (dates and money follow the language)', async () => {
    const receipt = makeReceipt();
    stubApi({ receipt: () => ({ body: receipt }) });
    const { container } = renderReceipt();
    await screen.findByTestId('auctions-receipt');
    expect(screen.getByText('Purchase receipt')).toBeInTheDocument();
    expect(screen.getByText('Final amount')).toBeInTheDocument();
    expect(screen.getByText('Copy link')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/Comprovante|Valor final|Copiar link|Licitante|Leiloeiro/);

    await act(async () => {
      await i18n.changeLanguage('pt-BR');
    });
    expect(screen.getByText('Comprovante de arremate')).toBeInTheDocument();
    expect(screen.getByText('Valor final')).toBeInTheDocument();
    expect(screen.getByText('Leiloeiro')).toBeInTheDocument();
    expect(screen.getByText('Copiar link')).toBeInTheDocument();
    expect(screen.getByText('Ver auditoria do lote')).toBeInTheDocument();
    expect(screen.getByTestId('auctions-receipt-winner')).toHaveTextContent('Licitante 7F3A');
    expect(screen.getByTestId('auctions-receipt-amount').textContent).toBe(formatMoney(9500, 'pt-BR'));
    expect(screen.getByTestId('auctions-receipt-issued-at')).toHaveTextContent(formatDateTime(receipt.issuedAt, 'pt-BR'));
    expect(screen.getByTestId('auctions-receipt-privacy')).toHaveTextContent('não exibe nome');
    expect(container.textContent).not.toMatch(/Purchase receipt|Final amount|Copy link|Auctioneer/);
  });

  it('not-found state is translated', async () => {
    await i18n.changeLanguage('pt-BR');
    stubApi({ receipt: () => ({ status: 404, body: { code: 'RECEIPT_NOT_FOUND', message: 'x' } }) });
    renderReceipt('NOPE');
    expect(await screen.findByTestId('auctions-receipt-not-found')).toHaveTextContent('Comprovante não encontrado');
    await waitFor(() => expect(screen.getByTestId('auctions-receipt-back')).toHaveTextContent('Voltar aos leilões'));
  });
});
