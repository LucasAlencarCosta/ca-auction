import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RULES } from '@leiloes/shared';
import { i18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/format';
import { makeAuth, makeUser, mockFetch, renderWithProviders } from '@/test/utils';
import { makeWallet } from './ledgerFixtures';

vi.mock('@/shared/lib/turnstile', () => ({
  getToken: vi.fn(async () => 'token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));

import { DepositForm } from './DepositForm';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setup = (routes: Parameters<typeof mockFetch>[0] = {}) => {
  const api = mockFetch(routes);
  // gcTime: Infinity keeps the wallet written by the mutation inspectable (no observer is mounted for it)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  const view = renderWithProviders(<DepositForm />, { auth: makeAuth(makeUser('bidder')), queryClient });
  return { ...api, ...view, user: userEvent.setup() };
};
const input = () => screen.getByTestId('payments-deposit-input');
const error = () => screen.queryByTestId('payments-deposit-field-error');
const deposits = <T extends { method: string }>(calls: T[]) => calls.filter((c) => c.method === 'POST');

describe('DepositForm validation (BR-WALLET-02, UC04)', () => {
  it('empty: required, and nothing is sent', async () => {
    const { user, calls } = setup();
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent('This field is required.');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(calls).toHaveLength(0);
  });

  it('zero: must be greater than zero', async () => {
    const { user, calls } = setup();
    await user.type(input(), '0');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent('Enter a value greater than zero.');
    expect(calls).toHaveLength(0);
  });

  it('negative: invalid deposit amount message', async () => {
    const { user, calls } = setup();
    await user.type(input(), '-10');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent('Enter a deposit amount greater than zero with up to two decimal places.');
    expect(calls).toHaveLength(0);
  });

  it('three decimals: invalid deposit amount message', async () => {
    const { user, calls } = setup();
    await user.type(input(), '10.005');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent('up to two decimal places');
    expect(calls).toHaveLength(0);
  });

  it('above the maximum: shows the limit formatted as money', async () => {
    const { user, calls } = setup();
    await user.type(input(), String(RULES.MAX_DEPOSIT_CENTS / 100 + 1));
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent(`The maximum per deposit is ${formatMoney(RULES.MAX_DEPOSIT_CENTS, 'en')}.`);
    expect(calls).toHaveLength(0);
  });

  it('the error follows the typing after the first attempt and clears when the value becomes valid', async () => {
    const { user } = setup();
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).not.toBeNull();
    await user.type(input(), '5');
    expect(error()).toBeNull();
  });

  it('pt-BR: the comma is the decimal separator, so 10,005 has three decimals and is refused; errors are translated', async () => {
    await i18n.changeLanguage('pt-BR');
    const { user, calls } = setup();
    await user.type(input(), '10,005');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent('Informe um valor de depósito maior que zero, com até duas casas decimais.');
    expect(calls).toHaveLength(0);
    await user.clear(input());
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(error()).toHaveTextContent('Este campo é obrigatório.');
  });
});

describe('DepositForm submit', () => {
  it('success: posts the cents with a fresh idempotency key, updates the cached wallet, toasts and clears the field', async () => {
    const wallet = makeWallet(50000, 0);
    const { user, calls, queryClient } = setup({ 'POST /api/wallet/deposit': { body: wallet } });
    await user.type(input(), '500,00');
    await user.click(screen.getByTestId('payments-deposit-submit'));

    await waitFor(() => expect(screen.getByTestId('toast')).toHaveTextContent(`${formatMoney(50000, 'en')} added to your balance.`));
    const first = deposits(calls)[0]!;
    expect(first.body).toMatchObject({ amountCents: 50000 });
    const key = (first.body as { idempotencyKey: string }).idempotencyKey;
    expect(key.length).toBeGreaterThanOrEqual(8);
    expect(key.length).toBeLessThanOrEqual(80);
    expect(queryClient.getQueryData(['wallet', 'user-bidder'])).toEqual(wallet);
    expect(input()).toHaveValue('');

    await user.type(input(), '500');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    await waitFor(() => expect(deposits(calls)).toHaveLength(2));
    expect((deposits(calls)[1]!.body as { idempotencyKey: string }).idempotencyKey).not.toBe(key);
  });

  it('quick amounts fill the field', async () => {
    const { user, calls } = setup({ 'POST /api/wallet/deposit': { body: makeWallet(100000, 0) } });
    await user.click(screen.getByTestId('payments-deposit-quick-100000'));
    expect(input()).toHaveValue('1000.00');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    await waitFor(() => expect(deposits(calls)).toHaveLength(1));
    expect(deposits(calls)[0]!.body).toMatchObject({ amountCents: 100000 });
  });

  it('DEPOSIT_INVALID_AMOUNT from the API is shown at the field, translated', async () => {
    const { user } = setup({ 'POST /api/wallet/deposit': { status: 400, body: { code: 'DEPOSIT_INVALID_AMOUNT', message: 'x' } } });
    await user.type(input(), '10');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(await screen.findByTestId('payments-deposit-field-error')).toHaveTextContent('Enter a deposit amount greater than zero');
    expect(input()).toHaveValue('10');
  });

  it('VALIDATION_FAILED on the amount is shown at the field', async () => {
    const { user } = setup({ 'POST /api/wallet/deposit': { status: 400, body: { code: 'VALIDATION_FAILED', message: 'x', data: { fields: [{ field: 'amountCents', message: 'bad' }] } } } });
    await user.type(input(), '10');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(await screen.findByTestId('payments-deposit-field-error')).toHaveTextContent('Enter a deposit amount');
  });

  it('other failures show a translated banner, keep the amount and allow another try', async () => {
    const { user } = setup({ 'POST /api/wallet/deposit': { status: 500, body: { code: 'INTERNAL_ERROR', message: 'x' } } });
    await user.type(input(), '10');
    await user.click(screen.getByTestId('payments-deposit-submit'));
    expect(await screen.findByTestId('payments-deposit-error')).toHaveTextContent('Something went wrong. Please try again shortly.');
    expect(input()).toHaveValue('10');
    expect(screen.getByTestId('payments-deposit-submit')).toBeEnabled();
  });
});
