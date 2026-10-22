import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/format';
import { renderWithProviders } from '@/test/utils';
import { makeWallet } from './ledgerFixtures';
import { WalletSummary } from './WalletSummary';

describe('WalletSummary (BR-WALLET-01)', () => {
  it('shows total, committed and available = total - committed', () => {
    renderWithProviders(<WalletSummary wallet={makeWallet(50000, 20000)} />);
    expect(screen.getByTestId('payments-total-value')).toHaveAttribute('data-cents', '50000');
    expect(screen.getByTestId('payments-committed-value')).toHaveAttribute('data-cents', '20000');
    expect(screen.getByTestId('payments-available-value')).toHaveAttribute('data-cents', '30000');
    expect(screen.getByTestId('payments-available-value')).toHaveTextContent(formatMoney(30000, 'en'));
    expect(screen.getByTestId('payments-total')).toHaveTextContent('Total balance');
    expect(screen.getByTestId('payments-available')).toHaveTextContent('Total − committed');
  });

  it('a brand-new wallet is 0 / 0 / 0', () => {
    renderWithProviders(<WalletSummary wallet={makeWallet(0, 0)} />);
    for (const id of ['total', 'committed', 'available']) expect(screen.getByTestId(`payments-${id}-value`)).toHaveAttribute('data-cents', '0');
  });

  it('shows skeletons while loading and marks the region busy', () => {
    renderWithProviders(<WalletSummary />);
    expect(screen.getByTestId('payments-summary')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('payments-total-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('payments-total-value')).toBeNull();
  });

  it('is translated in pt-BR', async () => {
    await i18n.changeLanguage('pt-BR');
    renderWithProviders(<WalletSummary wallet={makeWallet(50000, 20000)} />);
    expect(screen.getByTestId('payments-total')).toHaveTextContent('Saldo total');
    expect(screen.getByTestId('payments-committed')).toHaveTextContent('Comprometido em lances');
    expect(screen.getByTestId('payments-available')).toHaveTextContent('Disponível para lances');
    expect(screen.getByTestId('payments-available-value').textContent).toBe(formatMoney(30000, 'pt-BR'));
  });
});
