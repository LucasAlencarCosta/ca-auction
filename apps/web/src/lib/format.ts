/** Formatação de datas/horas e contagens. Sempre com fuso explícito (RN-TMP): o horário exibido não depende do navegador. */
export const APP_TIME_ZONE = 'America/Sao_Paulo';
const LOCALE = 'pt-BR';

const dtf = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIME_ZONE, ...opts });
const fmtDateTime = dtf({ day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtShort = dtf({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtTime = dtf({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtTimeSec = dtf({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const fmtDate = dtf({ day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtDayKey = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

type Dateish = string | number | Date;
const d = (v: Dateish) => new Date(v);

/** "22/10/2026 20:41" */
export const formatDateTime = (v: Dateish) => fmtDateTime.format(d(v)).replace(',', '');
/** "22/10 20:41" */
export const formatShortDateTime = (v: Dateish) => fmtShort.format(d(v)).replace(',', '');
/** "20:41" */
export const formatTime = (v: Dateish) => fmtTime.format(d(v));
/** "20:41:03" */
export const formatTimeSeconds = (v: Dateish) => fmtTimeSec.format(d(v));
/** "22/10/2026" */
export const formatDate = (v: Dateish) => fmtDate.format(d(v));

const dayKey = (v: Dateish) => fmtDayKey.format(d(v));

/** "Hoje, 21:00" | "Amanhã, 10:00" | "22/10 10:00" (calendário no fuso do app). */
export function formatRelativeDay(v: Dateish, now: Dateish = Date.now()): string {
  const key = dayKey(v);
  const nowMs = d(now).getTime();
  if (key === dayKey(nowMs)) return `Hoje, ${formatTime(v)}`;
  if (key === dayKey(nowMs + 24 * 3_600_000)) return `Amanhã, ${formatTime(v)}`;
  return formatShortDateTime(v);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Contagem regressiva: "03:42" abaixo de 1 h, "1:05:09" a partir de 1 h. Negativos viram "00:00". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
