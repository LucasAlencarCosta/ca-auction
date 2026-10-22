import type { Locale } from '@leiloes/shared';

/** "20:41:03" in the active language, in the viewer's time zone. */
export function formatTime(value: string | number | Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

/** "10/22/2026, 8:47:12 PM" / "22/10/2026 20:47:12" in the active language. */
export function formatDateTimeSeconds(value: string | number | Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value));
}

/** Date-only attribute values ("2014-06-16") are shown as a local calendar date, without a time-zone shift. */
export function formatAttributeValue(key: string, value: string, locale: Locale): string {
  if (key === 'releaseDate') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }
  return value;
}
