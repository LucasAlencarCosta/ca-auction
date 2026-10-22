import type { Locale } from '@leiloes/shared';

/** "Oct 22, 08:41 PM" / "22 de out., 20:41" in the viewer's time zone (year only when it is not the current one). */
export function formatLedgerDate(value: string | number | Date, locale: Locale): string {
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' }).format(date);
}
