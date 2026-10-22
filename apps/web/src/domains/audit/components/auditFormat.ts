import type { Locale } from '@leiloes/shared';

/** "10/22/2026, 8:52:03 PM" / "22/10/2026 20:52:03" in the viewer's time zone. */
export function formatVerifiedAt(value: string | number | Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value));
}

/** "10/22, 07:58:10 PM" / "22/10 19:58:10": compact timestamp of a bid, to the second. */
export function formatEntryTime(value: string | number | Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

/** Minutes with at most one decimal ("2", "1.5") from milliseconds; null when the value is not a positive number. */
export function minutesFromMs(ms: unknown): number | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  return Math.round((ms / 60_000) * 10) / 10;
}
