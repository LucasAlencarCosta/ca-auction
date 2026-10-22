import { describe, expect, it } from 'vitest';
import { RULES } from '@leiloes/shared';
import { parseMoneyInput } from '@/shared/lib/money';
import { validateDepositAmount } from './depositValidation';

/** Validates what a user typed the way the form does: parse with the money input rules, then check the deposit rules. */
const check = (typed: string) => validateDepositAmount(typed, typed.trim() === '' ? null : parseMoneyInput(typed));

describe('validateDepositAmount (BR-WALLET-02, UC04)', () => {
  it('accepts valid amounts with up to two decimals', () => {
    expect(check('500')).toBeNull();
    expect(check('500,00')).toBeNull();
    expect(check('1.234,56')).toBeNull();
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
    expect(check('10,005')).toBe('errors.DEPOSIT_INVALID_AMOUNT');
    expect(check('abc')).toBe('errors.DEPOSIT_INVALID_AMOUNT');
  });

  it('rejects more than RULES.MAX_DEPOSIT_CENTS and accepts exactly the maximum', () => {
    expect(validateDepositAmount('x', RULES.MAX_DEPOSIT_CENTS)).toBeNull();
    expect(validateDepositAmount('x', RULES.MAX_DEPOSIT_CENTS + 1)).toEqual({ key: 'payments:deposit.errors.tooLarge', values: { max: RULES.MAX_DEPOSIT_CENTS } });
  });
});
