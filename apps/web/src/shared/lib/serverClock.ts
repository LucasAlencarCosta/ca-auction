import { useEffect, useState } from 'react';
import { API } from '@leiloes/shared';
import { http } from './api';

/**
 * BR-TIME-04: countdowns follow the SERVER clock. We keep offset = serverNow - Date.now()
 * and refresh it whenever the server tells us the time (lot snapshots, events, GET /api/time).
 */
let offsetMs = 0;
let synced = false;
let syncing: Promise<void> | null = null;

export function syncServerClock(serverNowISO: string | number): void {
  const server = typeof serverNowISO === 'number' ? serverNowISO : Date.parse(serverNowISO);
  if (Number.isNaN(server)) return;
  offsetMs = server - Date.now();
  synced = true;
}

/** Current time according to the server, in ms. */
export const serverNow = (): number => Date.now() + offsetMs;
export const getClockOffset = (): number => offsetMs;
export const isClockSynced = (): boolean => synced;
export function resetServerClock(): void {
  offsetMs = 0;
  synced = false;
  syncing = null;
}

/** Synchronizes once through GET /api/time (compensating half of the round trip). */
export function ensureClockSynced(): Promise<void> {
  if (synced) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const t0 = Date.now();
      const body = await http.get<{ serverNow: string }>(API.time);
      syncServerClock(Date.parse(body.serverNow) + (Date.now() - t0) / 2);
    } catch {
      /* keep offset 0 */
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** `{ now(), sync(iso), offsetMs }`; triggers the initial synchronization when nothing synced the clock yet. */
export function useServerClock() {
  useEffect(() => {
    if (!synced) void ensureClockSynced();
  }, []);
  return { now: serverNow, sync: syncServerClock, offsetMs: getClockOffset() };
}

/** Server time in ms, re-rendering every `tickMs`. */
export function useServerNow(tickMs = 1000): number {
  useServerClock();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(serverNow());
    const id = setInterval(() => setNow(serverNow()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}

/** Milliseconds left until `endsAtISO` by the server clock (never negative). Returns 0 when no end is given. */
export function useCountdown(endsAtISO: string | null | undefined, tickMs = 250): number {
  useServerClock();
  const compute = () => (endsAtISO ? Math.max(0, Date.parse(endsAtISO) - serverNow()) : 0);
  const [remaining, setRemaining] = useState(compute);
  useEffect(() => {
    setRemaining(compute());
    if (!endsAtISO) return;
    const id = setInterval(() => {
      const next = compute();
      setRemaining(next);
      if (next <= 0) clearInterval(id);
    }, tickMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAtISO, tickMs]);
  return remaining;
}
