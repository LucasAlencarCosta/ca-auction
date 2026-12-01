import { describe, expect, it } from 'vitest';
import { formatMoney, parseMoneyToCents } from '../src/money';

const plain = (s: string) => s.replace(/ /g, ' ');

describe('parseMoneyToCents (money is integer cents, BRL)', () => {
  it.each([
    ['1.234,56', 123_456],
    ['1234,56', 123_456],
    ['1234.56', 123_456],
    ['R$ 10,5', 1_050],
    ['10', 1_000],
    ['0,01', 1],
    ['0', 0],
    ['  7,00  ', 700],
  ])('parses %s as %i cents', (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });

  it.each(['', '   ', 'abc', '1,234', '10,123', '-5', '1,2,3', '12.345,6x', '1e3'])('rejects %j', (input) => {
    expect(parseMoneyToCents(input)).toBeNull();
  });

  it('rejects amounts that cannot be represented exactly as integer cents', () => {
    expect(parseMoneyToCents('90071992547410')).toBeNull();
    expect(parseMoneyToCents('99999999999999999999')).toBeNull();
    expect(parseMoneyToCents('90071992547409,90')).toBe(9_007_199_254_740_990);
  });

  it('never returns a fractional number of cents', () => {
    expect(Number.isInteger(parseMoneyToCents('19,99'))).toBe(true);
    expect(parseMoneyToCents('19,99')).toBe(1_999);
  });
});

describe('formatMoney', () => {
  it('formats cents as BRL in pt-BR by default', () => {
    expect(plain(formatMoney(123_456))).toBe('R$ 1.234,56');
    expect(plain(formatMoney(0))).toBe('R$ 0,00');
    expect(plain(formatMoney(5))).toBe('R$ 0,05');
  });
  it('uses the given locale but keeps the BRL currency', () => {
    expect(plain(formatMoney(123_456, 'en-US'))).toBe('R$1,234.56');
  });
  it('round-trips with parseMoneyToCents', () => {
    for (const cents of [1, 99, 100, 123_456, 100_000_000]) {
      expect(parseMoneyToCents(plain(formatMoney(cents)))).toBe(cents);
    }
  });
});
