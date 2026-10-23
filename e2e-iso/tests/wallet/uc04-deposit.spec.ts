import { API, RULES } from '@leiloes/shared';
import { errorCode } from '../../support/api';
import { expect, test } from '../../support/fixtures';
import { createUser, getWallet, uniqueId } from '../../support/scenarios';
import { TID } from '../../support/selectors';
import { centsOf, expectLedger, expectWallet, gotoWallet, ledgerRows } from '../settlement/ui';

/**
 * UC04 Deposit (BR-WALLET-02, BR-WALLET-07, US-WAL-02/03/09).
 * Every test starts from a brand-new bidder with an EMPTY wallet, so the figures are exact and the tests run in parallel.
 */
test.use({ bidderBalanceCents: 0 });

const depositInput = (page: import('@playwright/test').Page) => page.getByTestId(TID.payments.depositInput);
const submit = (page: import('@playwright/test').Page) => page.getByTestId(TID.payments.depositSubmit);
const fieldError = (page: import('@playwright/test').Page) => page.getByTestId(TID.payments.depositFieldError);

/** Counts the deposit requests the page sends, to prove a refused amount never reaches the server. */
function countDepositRequests(page: import('@playwright/test').Page) {
  const seen: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith(API.walletDeposit)) seen.push(r.url()); });
  return seen;
}

test.describe('UC04 deposit: success', () => {
  test('a valid deposit is credited immediately to total and available, with a ledger row and a toast (BR-WALLET-02/07)', async ({ bidderA }) => {
    const { page } = bidderA;
    await gotoWallet(page);
    await expectWallet(page, { total: 0, committed: 0, available: 0 });
    await expect(page.getByTestId(TID.payments.ledgerEmpty)).toBeVisible();

    await depositInput(page).fill('250.50');
    await submit(page).click();

    await expectWallet(page, { total: 25_050, committed: 0, available: 25_050 });
    await expect(page.getByTestId(TID.room.toast).first()).toBeVisible();
    await expect(depositInput(page)).toHaveValue(''); // cleared for the next deposit
    await expectLedger(page, [['DEPOSIT', 25_050]]);
    await expect(page.getByTestId(TID.layout.balanceValue)).toHaveAttribute('data-cents', '25050'); // header chip follows

    // the server agrees with what the screen shows
    expect(await getWallet(bidderA.user)).toEqual({ totalCents: 25_050, committedCents: 0, availableCents: 25_050 });
  });

  test('deposits accumulate and the ledger lists them newest first (BR-WALLET-07)', async ({ bidderA }) => {
    const { page } = bidderA;
    await gotoWallet(page);
    for (const text of ['100.00', '0.01', '1,234.56']) {
      await depositInput(page).fill(text);
      await submit(page).click();
      await expect(depositInput(page)).toHaveValue('');
    }
    await expectWallet(page, { total: 10_000 + 1 + 123_456, committed: 0 });
    await expectLedger(page, [['DEPOSIT', 123_456], ['DEPOSIT', 1], ['DEPOSIT', 10_000]]);
  });

  test('the maximum per deposit is accepted and one cent more is refused (RULES.MAX_DEPOSIT_CENTS)', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);

    await depositInput(page).fill(((RULES.MAX_DEPOSIT_CENTS + 1) / 100).toFixed(2));
    await submit(page).click();
    await expect(fieldError(page)).toBeVisible();
    await expect(fieldError(page)).toContainText(/maximum/i);
    await expectWallet(page, { total: 0, committed: 0 });
    expect(sent).toHaveLength(0);

    await depositInput(page).fill((RULES.MAX_DEPOSIT_CENTS / 100).toFixed(2));
    await expect(fieldError(page)).toHaveCount(0); // the error follows the typing
    await submit(page).click();
    await expectWallet(page, { total: RULES.MAX_DEPOSIT_CENTS, committed: 0 });
    expect(sent).toHaveLength(1);
  });

  test('quick amounts fill the field and deposit R$ 100, 500 and 1,000', async ({ bidderA }) => {
    const { page } = bidderA;
    await gotoWallet(page);
    let total = 0;
    for (const cents of [10_000, 50_000, 100_000]) {
      await page.getByTestId(`${TID.payments.quickPrefix}${cents}`).click();
      await expect(depositInput(page)).toHaveValue((cents / 100).toFixed(2));
      await submit(page).click();
      total += cents;
      await expectWallet(page, { total, committed: 0 });
      await expect(depositInput(page)).toHaveValue('');
    }
    await expectLedger(page, [['DEPOSIT', 100_000], ['DEPOSIT', 50_000], ['DEPOSIT', 10_000]]);
  });
});

test.describe('UC04 deposit: refusals in the form', () => {
  test('empty and zero are refused before any request (BR-WALLET-02)', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);

    await submit(page).click();
    await expect(fieldError(page)).toContainText(/required/i);

    await depositInput(page).fill('0');
    await expect(fieldError(page)).toContainText(/greater than zero/i);
    await submit(page).click();
    await depositInput(page).fill('0.00');
    await submit(page).click();
    await expect(fieldError(page)).toContainText(/greater than zero/i);

    await expectWallet(page, { total: 0, committed: 0 });
    await expect(ledgerRows(page)).toHaveCount(0);
    expect(sent).toHaveLength(0);
  });

  test('a negative amount is refused with the deposit-amount message and nothing is credited', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);

    for (const text of ['-50', '-0.01', '-100.00']) {
      await depositInput(page).fill(text);
      await submit(page).click();
      await expect(fieldError(page)).toContainText(/greater than zero with up to two decimal places/i);
    }
    await expectWallet(page, { total: 0, committed: 0 });
    expect(sent).toHaveLength(0);
  });

  test('more than two decimal places is refused, with "." as the decimal separator (en)', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);

    for (const text of ['10.005', '0.999', '1234.5678']) {
      await depositInput(page).fill(text);
      await submit(page).click();
      await expect(fieldError(page)).toContainText(/up to two decimal places/i);
    }
    await expectWallet(page, { total: 0, committed: 0 });
    expect(sent).toHaveLength(0);

    // two decimals are fine, and so is a thousands separator written with a comma
    await depositInput(page).fill('1,234.56');
    await submit(page).click();
    await expectWallet(page, { total: 123_456, committed: 0 });
  });

  test('letters and garbage are refused', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);
    for (const text of ['abc', '..', '1.2.3.4', 'ten']) {
      await depositInput(page).fill(text);
      await submit(page).click();
      await expect(fieldError(page)).toBeVisible();
    }
    await expectWallet(page, { total: 0, committed: 0 });
    expect(sent).toHaveLength(0);
  });
});

test.describe('UC04 deposit: pt-BR separators', () => {
  test.use({ locale: 'pt-BR' });

  test('"," is the decimal separator: 3 decimals refused, "1.234,56" accepted', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);

    // "10,005" is ten reais and half a cent in pt-BR (the shared parser would read it as 10.005,00)
    await depositInput(page).fill('10,005');
    await submit(page).click();
    await expect(fieldError(page)).toContainText(/até duas casas decimais/i);
    await expectWallet(page, { total: 0, committed: 0 });
    expect(sent).toHaveLength(0);

    await depositInput(page).fill('0');
    await expect(fieldError(page)).toContainText(/maior que zero/i);

    await depositInput(page).fill('-5,00');
    await expect(fieldError(page)).toContainText(/até duas casas decimais/i);

    await depositInput(page).fill('1.234,56');
    await expect(fieldError(page)).toHaveCount(0);
    await submit(page).click();
    await expectWallet(page, { total: 123_456, committed: 0 });
    await expectLedger(page, [['DEPOSIT', 123_456]]);
    expect(sent).toHaveLength(1);
  });

  test('above the cap shows the maximum in reais, formatted for pt-BR', async ({ bidderA }) => {
    const { page } = bidderA;
    await gotoWallet(page);
    await depositInput(page).fill('1000000,01');
    await submit(page).click();
    await expect(fieldError(page)).toContainText(/máximo por depósito é/i);
    await expect(fieldError(page)).toContainText('1.000.000,00');
    await expectWallet(page, { total: 0, committed: 0 });
  });
});

test.describe('UC04 deposit: idempotency (BR-WALLET-02, US-WAL-09)', () => {
  test('a double click on "Deposit" credits the amount once', async ({ bidderA }) => {
    const { page } = bidderA;
    const sent = countDepositRequests(page);
    await gotoWallet(page);

    await depositInput(page).fill('300.00');
    await submit(page).dblclick();

    await expectWallet(page, { total: 30_000, committed: 0 });
    await expectLedger(page, [['DEPOSIT', 30_000]]);
    expect(sent.length).toBeLessThanOrEqual(1);
    expect((await getWallet(bidderA.user)).totalCents).toBe(30_000);
  });

  test('pressing Enter twice quickly also credits once', async ({ bidderA }) => {
    const { page } = bidderA;
    await gotoWallet(page);
    await depositInput(page).fill('75.25');
    await depositInput(page).press('Enter');
    await depositInput(page).press('Enter');
    await expectWallet(page, { total: 7_525, committed: 0 });
    await expect.poll(async () => (await getWallet(bidderA.user)).totalCents).toBe(7_525);
    await expect(ledgerRows(page)).toHaveCount(1);
  });

  test('the API replays a retried deposit with the same key without crediting twice, a new key credits again', async ({ bidderA, db }) => {
    const api = bidderA.user.api;
    const key = `e2e-key-${uniqueId()}-${uniqueId()}`;
    const first = await api.postJson<{ totalCents: number }>(API.walletDeposit, { amountCents: 5_000, idempotencyKey: key });
    const replay = await api.postJson<{ totalCents: number }>(API.walletDeposit, { amountCents: 5_000, idempotencyKey: key });
    expect(first.totalCents).toBe(5_000);
    expect(replay.totalCents).toBe(5_000);
    expect(await db.count('wallet_entries', '"userId" = $1', [bidderA.user.id])).toBe(1);

    const other = await api.postJson<{ totalCents: number }>(API.walletDeposit, { amountCents: 5_000, idempotencyKey: `${key}-2` });
    expect(other.totalCents).toBe(10_000);
    expect(await db.count('wallet_entries', '"userId" = $1', [bidderA.user.id])).toBe(2);

    // the same key on another account is independent
    const stranger = await createUser({ role: 'bidder' });
    const sameKey = await stranger.api.postJson<{ totalCents: number }>(API.walletDeposit, { amountCents: 700, idempotencyKey: key });
    expect(sameKey.totalCents).toBe(700);
  });
});

test.describe('UC04 deposit: API refusals', () => {
  test('zero, negative, fractional, above the cap and malformed amounts are refused and change nothing (BR-WALLET-02)', async ({ bidderA }) => {
    const api = bidderA.user.api;
    const invalid: unknown[] = [0, -1, -10_000, 10.5, RULES.MAX_DEPOSIT_CENTS + 1, '100', null, NaN];
    for (const amountCents of invalid) {
      const res = await api.post(API.walletDeposit, { amountCents });
      expect(res.ok, `amountCents=${String(amountCents)} must be refused`).toBe(false);
      expect(res.status).toBe(400);
      expect(['DEPOSIT_INVALID_AMOUNT', 'VALIDATION_FAILED']).toContain(errorCode(res));
    }
    expect((await api.post(API.walletDeposit, {})).status).toBe(400);
    expect(await getWallet(bidderA.user)).toEqual({ totalCents: 0, committedCents: 0, availableCents: 0 });
    expect((await api.getJson<{ items: unknown[]; total: number }>(API.walletEntries)).total).toBe(0);
  });

  test('visitors get AUTH_REQUIRED and auctioneers FORBIDDEN (no wallet.deposit permission)', async ({ visitorApi, auctioneer }) => {
    const anonymous = await visitorApi.post(API.walletDeposit, { amountCents: centsOf(10) });
    expect(anonymous.status).toBe(401);
    expect(errorCode(anonymous)).toBe('AUTH_REQUIRED');

    const seller = await auctioneer.user.api.post(API.walletDeposit, { amountCents: centsOf(10) });
    expect(seller.status).toBe(403);
    expect(errorCode(seller)).toBe('FORBIDDEN');
  });
});
