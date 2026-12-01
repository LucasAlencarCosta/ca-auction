/** Money is always an integer amount of cents. Currency: BRL. */
export const formatMoney = (cents: number, locale = 'pt-BR'): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(cents / 100);

/**
 * "1.234,56" | "1234,56" | "1234.56" -> 123456.
 * Returns null when invalid, with more than 2 decimals, or too large to be an exact integer number of cents.
 * Integer arithmetic only: no floating-point multiplication.
 */
export const parseMoneyToCents = (input: string): number | null => {
  const s = input.replace(/[R$\s]/g, '');
  if (!s) return null;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return null;
  const [, whole, fraction = ''] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
};
