import { parseMoneyToCents } from '@leiloes/shared';

/**
 * Parses what a user types in a money field into integer cents (or null when invalid / more than 2 decimals).
 * Accepts "1.234,56", "1,234.56", "1234,56", "1234.56" and "R$ 10".
 */
export function parseMoneyInput(text: string): number | null {
  if (text.includes('-')) return null;
  const s = text.replace(/[^\d.,]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  const sep = Math.max(lastComma, lastDot);
  if (sep === -1) return parseMoneyToCents(s);
  const decimals = s.length - sep - 1;
  // a lone separator followed by 3 digits ("1.234" / "1,234") is a thousands separator, not a decimal one
  const isDecimal = decimals > 0 && decimals <= 2;
  if (!isDecimal) {
    // without a decimal part the separators can only be thousands groups ("1.234" / "1,234,567")
    if (!/^\d{1,3}([.,]\d{3})+$/.test(s)) return null;
    return parseMoneyToCents(s.replace(/[.,]/g, ''));
  }
  const intPart = s.slice(0, sep).replace(/[.,]/g, '');
  return parseMoneyToCents(`${intPart || '0'}.${s.slice(sep + 1)}`);
}

/** Currency symbol of BRL for a locale, e.g. "R$". */
export function currencySymbol(locale: string): string {
  const part = new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).formatToParts(0).find((p) => p.type === 'currency');
  return part?.value ?? 'R$';
}
