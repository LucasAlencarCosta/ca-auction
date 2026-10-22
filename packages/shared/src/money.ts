/** Money is always an integer amount of cents. Currency: BRL. */
export const formatMoney = (cents: number, locale = 'pt-BR'): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(cents / 100);

/** "1.234,56" | "1234,56" | "1234.56" -> 123456. Returns null when invalid or with more than 2 decimals. */
export const parseMoneyToCents = (input: string): number | null => {
  const s = input.replace(/[R$\s]/g, '').trim();
  if (!s) return null;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(parseFloat(normalized) * 100);
};
