import { describe, expect, it } from 'vitest';
import { currencySymbol, parseMoneyInput } from './money';

describe('parseMoneyInput', () => {
  it.each([
    ['10', 1000],
    ['10,5', 1050],
    ['10.50', 1050],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['1234,56', 123456],
    ['R$ 1.000', 100000],
    ['0,99', 99],
  ])('parses %s', (input, cents) => {
    expect(parseMoneyInput(input)).toBe(cents);
  });

  it.each(['', 'abc', '10,1234', '-5'])('rejects %s', (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });

  it('treats a lone separator followed by three digits as a thousands separator', () => {
    expect(parseMoneyInput('1,234')).toBe(123400);
  });

  it('exposes the BRL symbol', () => {
    expect(currencySymbol('en')).toBe('R$');
  });
});
