import type { TFunction } from 'i18next';
import { RULES } from '@leiloes/shared';

/** Form values of step 2 (conditions). Date and time are the raw values of <input type="date|time"> in the user's time zone. */
export interface LotConditions {
  startingBidCents: number | null;
  minIncrementCents: number | null;
  startMode: 'NOW' | 'SCHEDULED';
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endDate: string;
  endTime: string;
  description: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const toLocalDateInput = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const toLocalTimeInput = (ms: number): string => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Epoch ms of a local date + time pair, or null when empty / not a real calendar moment (e.g. 2026-02-31). */
export function parseLocalDateTime(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, mo, da, h, mi] = [d[1], d[2], d[3], t[1], t[2]].map(Number) as [number, number, number, number, number];
  const at = new Date(y, mo - 1, da, h, mi, 0, 0);
  const ok = at.getFullYear() === y && at.getMonth() === mo - 1 && at.getDate() === da && at.getHours() === h && at.getMinutes() === mi;
  return ok ? at.getTime() : null;
}

/** Rounds up to the next full minute. */
const ceilMinute = (ms: number) => Math.ceil(ms / MINUTE) * MINUTE;

/** Default values: starts now (or in 1 h when scheduled) and lasts 1 hour. */
export function defaultConditions(nowMs: number): LotConditions {
  const start = ceilMinute(nowMs + HOUR);
  const end = ceilMinute(nowMs + 2 * HOUR);
  return {
    startingBidCents: null,
    minIncrementCents: null,
    startMode: 'NOW',
    startDate: toLocalDateInput(start),
    startTime: toLocalTimeInput(start),
    endDate: toLocalDateInput(end),
    endTime: toLocalTimeInput(end),
    description: '',
  };
}

/** Start instant used for validation/duration: "now" for immediate lots (BR-LOT-03), the typed moment otherwise. */
export function resolveStartMs(c: LotConditions, nowMs: number): number | null {
  return c.startMode === 'NOW' ? nowMs : parseLocalDateTime(c.startDate, c.startTime);
}
export const resolveEndMs = (c: LotConditions): number | null => parseLocalDateTime(c.endDate, c.endTime);

/** IANA name of the user's time zone, e.g. "America/Sao_Paulo" (BR-LOT-04). */
export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** "GMT-3" for the given instant in the user's time zone. */
export function gmtOffsetLabel(ms: number, locale?: string): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZoneName: 'shortOffset' }).formatToParts(new Date(ms));
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
}

/** "1 d 2 h 5 min" from milliseconds (labels from `auctions:newLot.durationUnits.*`). */
export function formatLotDuration(t: TFunction, ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / MINUTE));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const minutes = totalMin % 60;
  const parts: string[] = [];
  if (days) parts.push(t('newLot.durationUnits.d', { n: days }));
  if (hours) parts.push(t('newLot.durationUnits.h', { n: hours }));
  if (minutes || parts.length === 0) parts.push(t('newLot.durationUnits.m', { n: minutes }));
  return parts.join(' ');
}

export const MIN_DURATION_MINUTES = RULES.MIN_LOT_DURATION_MS / MINUTE;
