import { describe, expect, it } from 'vitest';
import { RULES, type Locale } from '@leiloes/shared';
import { parseDepositText, validateDepositAmount } from './depositValidation';

/** Validates what a user typed the way the form does: parse with the money input rules, then check the deposit rules. */
const check = (typed: string, locale: Locale = 'en') => validateDepositAmount(typed, parseDepositText(typed, locale));

describe('validateDepositAmount (BR-WALLET-02, UC04)', () => {
  it('accepts valid amounts with up to two decimals', () => {
    expect(check('500')).toBeNull();
    expect(check('500,00')).toBeNull();
    expect(check('1,234.56')).toBeNull();
    expect(check('0.01')).toBeNull();
  });

  it('empty is "required"', () => {
    expect(check('')).toBe('validation.required');
    expect(check('   ')).toBe('validation.required');
  });

  it('zero is "positive"', () => {
    expect(check('0')).toBe('validation.positive');
    expect(check('0,00')).toBe('validation.positive');
  });

  it('negative, more than two decimals and non-numeric text are DEPOSIT_INVALID_AMOUNT', () => {
    expect(check('-10')).toBe('errors.DEPOSIT_INVALID_AMOUNT');
    expect(check('10.005')).toBe('errors.DEPOSIT_INVALID_AMOUNT');
    expect(check('abc')).toBe('errors.DEPOSIT_INVALID_AMOUNT');
  });

  it('follows the language: "10,005" is three decimals in pt-BR but ten thousand and five in English', () => {
    expect(check('10,005', 'pt-BR')).toBe('errors.DEPOSIT_INVALID_AMOUNT');
    expect(check('10.005', 'pt-BR')).toBeNull();
    expect(parseDepositText('10,005', 'en')).toBe(1_000_500);
    expect(parseDepositText('10,5', 'pt-BR')).toBe(1050);
    expect(parseDepositText('1.234,56', 'pt-BR')).toBe(123456);
    // malformed separators are refused instead of being guessed (UC04 e2e: "1.2.3.4" used to credit R$ 123,40)
    expect(parseDepositText('1.2.3.4', 'en')).toBeNull();
    expect(parseDepositText('12,34,56', 'pt-BR')).toBeNull();
    expect(parseDepositText('R$ 1.234,56', 'pt-BR')).toBe(123456);
  });

  it('rejects more than RULES.MAX_DEPOSIT_CENTS and accepts exactly the maximum', () => {
    expect(validateDepositAmount('x', RULES.MAX_DEPOSIT_CENTS)).toBeNull();
    expect(validateDepositAmount('x', RULES.MAX_DEPOSIT_CENTS + 1)).toEqual({ key: 'payments:deposit.errors.tooLarge', values: { max: RULES.MAX_DEPOSIT_CENTS } });
  });
});
