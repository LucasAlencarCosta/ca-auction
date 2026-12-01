import type { Locale } from '@leiloes/shared';
import { activeLocale, i18n } from '../i18n/instance';

type DateInput = string | number | Date;
const BRL = 'BRL';

/** Money is ALWAYS integer cents in BRL; only the notation follows the active language. */
export function formatMoney(cents: number, locale: Locale = activeLocale()): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: BRL }).format(cents / 100);
}

/** Short date, e.g. "Oct 22, 2026" / "22 de out. de 2026". */
export function formatDate(value: DateInput, locale: Locale = activeLocale()): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(value));
}

/** Date + time with an explicit time zone (BR-LOT-04). */
export function formatDateTime(value: DateInput, locale: Locale = activeLocale()): string {
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "mm:ss", "hh:mm:ss" or "<d>d hh:mm:ss" from milliseconds left (negative -> 00:00). */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}${i18n.t('common:formats.dayUnit')} ${pad(h)}:${pad(m)}:${pad(s)}`;
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86400_000],
  ['month', 30 * 86400_000],
  ['day', 86400_000],
  ['hour', 3600_000],
  ['minute', 60_000],
  ['second', 1000],
];

/** "5 minutes ago" / "in 2 hours" relative to `now` (default: Date.now()). */
export function formatRelative(value: DateInput, now: number = Date.now(), locale: Locale = activeLocale()): string {
  const diff = new Date(value).getTime() - now;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  // First unit the difference reaches; anything under a second falls through to the last entry ("second").
  const [unit, size] = UNITS.find(([, size]) => Math.abs(diff) >= size) ?? UNITS[UNITS.length - 1];
  return rtf.format(Math.round(diff / size), unit);
}
