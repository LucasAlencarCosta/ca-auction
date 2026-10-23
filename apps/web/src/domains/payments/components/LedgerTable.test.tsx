import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { i18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/format';
import { renderWithProviders } from '@/test/utils';
import { entrySign } from './ledger';
import { makeEntries, makeEntriesPage } from './ledgerFixtures';
import { LedgerTable } from './LedgerTable';

describe('LedgerTable (BR-WALLET-07)', () => {
  it('renders every movement newest first with translated type, lot link and signed, coloured amount', () => {
    const shuffled = [...makeEntries()].reverse();
    renderWithProviders(<LedgerTable entries={makeEntriesPage(shuffled)} onPageChange={vi.fn()} />);
    const table = screen.getByRole('table', { name: 'Statement' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Date', 'Movement', 'Description', 'Amount']);

    const rows = screen.getAllByTestId('payments-ledger-row');
    expect(rows.map((r) => within(r).getByTestId('payments-ledger-type').getAttribute('data-type'))).toEqual([
      'COMMIT',
      'RELEASE',
      'SETTLEMENT_DEBIT',
      'DEPOSIT',
    ]);
    expect(within(rows[0]!).getByTestId('payments-ledger-type')).toHaveTextContent('Bid committed');
    expect(within(rows[1]!).getByTestId('payments-ledger-type')).toHaveTextContent('Bid released');
    expect(within(rows[2]!).getByTestId('payments-ledger-type')).toHaveTextContent('Purchase settled');
    expect(within(rows[3]!).getByTestId('payments-ledger-type')).toHaveTextContent('Deposit');

    const link = within(rows[0]!).getByTestId('payments-ledger-lot');
    expect(link).toHaveTextContent('Black Lotus');
    expect(link).toHaveAttribute('href', '/lots/lot-1');
    expect(within(rows[3]!).queryByTestId('payments-ledger-lot')).toBeNull();
    expect(rows[3]).toHaveTextContent('Simulated deposit');

    const amount = (i: number) => within(rows[i]!).getByTestId('payments-ledger-amount');
    expect(amount(0)).toHaveAttribute('data-sign', '0');
    expect(amount(0)).not.toHaveClass('pos');
    expect(amount(0)).not.toHaveClass('neg');
    expect(amount(1)).toHaveClass('pos');
    expect(amount(1)).toHaveTextContent(`+ ${formatMoney(465000, 'en')}`);
    expect(amount(2)).toHaveClass('neg');
    expect(amount(2)).toHaveTextContent(`− ${formatMoney(9500, 'en')}`);
    expect(amount(3)).toHaveClass('pos');
    expect(amount(3)).toHaveTextContent(`+ ${formatMoney(500000, 'en')}`);
  });

  it('sign rules per movement type', () => {
    expect(entrySign('DEPOSIT')).toBe(1);
    expect(entrySign('RELEASE')).toBe(1);
    expect(entrySign('SETTLEMENT_CREDIT')).toBe(1);
    expect(entrySign('SETTLEMENT_DEBIT')).toBe(-1);
    expect(entrySign('COMMIT')).toBe(0);
  });

  it('shows the lot fallback when only the id is known', () => {
    renderWithProviders(
      <LedgerTable
        entries={makeEntriesPage([
          { id: 'x', type: 'SETTLEMENT_CREDIT', amountCents: 100, lotId: 'lot-9', lotTitle: null, createdAt: '2026-10-22T10:00:00.000Z' },
        ])}
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByTestId('payments-ledger-lot')).toHaveTextContent('Lot');
    expect(screen.getByTestId('payments-ledger-row')).toHaveTextContent('Sale received');
  });

  it('paginates 12 per page: no pagination for one page, page buttons otherwise', async () => {
    const onPageChange = vi.fn();
    const { rerender } = renderWithProviders(<LedgerTable entries={makeEntriesPage(makeEntries(), 1, 4, 12)} onPageChange={onPageChange} />);
    expect(screen.queryByTestId('payments-ledger-pagination')).toBeNull();

    rerender(<LedgerTable entries={makeEntriesPage(makeEntries(), 1, 30, 12)} onPageChange={onPageChange} />);
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(nav).toBe(screen.getByTestId('payments-ledger-pagination'));
    expect(screen.getByTestId('payments-ledger-pagination-page-3')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId('payments-ledger-pagination-next'));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('empty and loading states', () => {
    const { rerender } = renderWithProviders(<LedgerTable entries={makeEntriesPage([], 1, 0)} onPageChange={vi.fn()} />);
    expect(screen.getByTestId('payments-ledger-empty-text')).toHaveTextContent('No movements yet.');
    expect(screen.queryByTestId('payments-ledger-row')).toBeNull();
    rerender(<LedgerTable loading onPageChange={vi.fn()} />);
    expect(screen.getByTestId('payments-ledger')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('payments-ledger-empty-text')).toBeNull();
  });

  it('is translated in pt-BR', async () => {
    await i18n.changeLanguage('pt-BR');
    renderWithProviders(<LedgerTable entries={makeEntriesPage()} onPageChange={vi.fn()} />);
    expect(screen.getByRole('table', { name: 'Extrato' })).toBeInTheDocument();
    const rows = screen.getAllByTestId('payments-ledger-row');
    expect(within(rows[0]!).getByTestId('payments-ledger-type')).toHaveTextContent('Lance comprometido');
    expect(rows[1]).toHaveTextContent('você foi superado');
    expect(rows[3]).toHaveTextContent('Depósito simulado');
    expect(within(rows[3]!).getByTestId('payments-ledger-amount').textContent).toBe(`+ ${formatMoney(500000, 'pt-BR')}`);
  });
});
