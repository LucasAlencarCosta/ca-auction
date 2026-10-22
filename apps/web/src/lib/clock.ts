import { useEffect, useState } from 'react';
import { API } from '@leiloes/shared';

/**
 * RN-TMP-04: a contagem usa o relógio do servidor. Guardamos offset = serverNow - Date.now()
 * sempre que o servidor informa a hora (snapshot da sala, eventos, /api/time).
 */
let offsetMs = 0;
let synced = false;
let syncing: Promise<void> | null = null;

export function syncServerClock(serverNowISO: string | number) {
  const server = typeof serverNowISO === 'number' ? serverNowISO : Date.parse(serverNowISO);
  if (Number.isNaN(server)) return;
  offsetMs = server - Date.now();
  synced = true;
}

/** Hora atual segundo o servidor, em ms. */
export const serverNow = () => Date.now() + offsetMs;
export const getClockOffset = () => offsetMs;
export const isClockSynced = () => synced;
export function resetServerClock() {
  offsetMs = 0;
  synced = false;
  syncing = null;
}

/** Sincroniza uma vez via GET /api/time (sem passar pelo wrapper de api.ts, para evitar ciclo). */
export function ensureClockSynced(): Promise<void> {
  if (synced) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      const t0 = Date.now();
      const res = await fetch(API.time, { credentials: 'include' });
      if (!res.ok) return;
      const body = (await res.json()) as { serverNow: string };
      // compensa metade do tempo de ida e volta
      syncServerClock(Date.parse(body.serverNow) + (Date.now() - t0) / 2);
    } catch {
      /* mantém offset 0 */
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** { now(), sync(iso), offsetMs }: dispara a sincronização inicial se ainda não houve. */
export function useServerClock() {
  useEffect(() => {
    if (!synced) void ensureClockSynced();
  }, []);
  return { now: serverNow, sync: syncServerClock, offsetMs: getClockOffset() };
}

/** Milissegundos restantes até `endsAtISO` pelo relógio do servidor (>= 0). Sem fim informado, retorna 0. */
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
