/** Constantes de negócio (ver docs/ESPECIFICACAO.md, seção 4). */
export const RULES = {
  MIN_LOT_DURATION_MS: 5 * 60_000, // RN-LOT-03
  EXTENSION_WINDOW_MS: 2 * 60_000, // RN-TMP-01: janela de anti-sniping
  EXTENSION_STEP_MS: 2 * 60_000, // RN-TMP-01: soma ao fim vigente (opção B)
  MAX_TOTAL_EXTENSION_MS: 10 * 60_000, // RN-TMP-02: soma máxima de prorrogação por lote
  VISITOR_POLL_MS: 5_000, // RN-PER-03
  VITRINE_POLL_MS: 10_000, // RN-PER-04
  MAX_DEPOSIT_CENTS: 100_000_000, // R$ 1.000.000,00 por depósito
  MIN_PASSWORD_LENGTH: 8,
  PAGE_SIZE: 12,
  TURNSTILE_PASS_TTL_MS: 4 * 60_000, // RN-SEG-04/05: passe de leitura renovado antes dos 5 min do token
} as const;

export type LotState = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
export type LotOutcome = 'SOLD' | 'UNSOLD';

type Dateish = Date | string | number;
const t = (d: Dateish) => new Date(d).getTime();

/** RN-LOT-05. O fim é exclusivo: em `endsAt` exato o lote já está ENDED (RN-LAN-01). */
export function lotState(
  l: { startsAt: Dateish; endsAt: Dateish; cancelledAt?: Dateish | null; closedAt?: Dateish | null },
  now: Dateish,
): LotState {
  if (l.cancelledAt) return 'CANCELLED';
  if (l.closedAt) return 'ENDED';
  const n = t(now);
  if (n < t(l.startsAt)) return 'SCHEDULED';
  if (n < t(l.endsAt)) return 'LIVE';
  return 'ENDED';
}

/** Menor lance aceito agora (RN-LAN-02/03). */
export const minAcceptableBid = (l: {
  currentBidCents: number | null;
  startingBidCents: number;
  minIncrementCents: number;
}): number => (l.currentBidCents == null ? l.startingBidCents : l.currentBidCents + l.minIncrementCents);

/**
 * RN-TMP-01/02: lance aceito quando restam <= 2 min soma 2 min ao fim vigente,
 * até 10 min de prorrogação acumulada. Passado o limite o fim não muda.
 */
export function computeExtension(
  endsAt: Dateish,
  now: Dateish,
  extendedMs: number,
): { endsAt: Date; extendedMs: number; addedMs: number } {
  const end = t(endsAt);
  const remaining = end - t(now);
  if (remaining > RULES.EXTENSION_WINDOW_MS || extendedMs >= RULES.MAX_TOTAL_EXTENSION_MS) {
    return { endsAt: new Date(end), extendedMs, addedMs: 0 };
  }
  const addedMs = Math.min(RULES.EXTENSION_STEP_MS, RULES.MAX_TOTAL_EXTENSION_MS - extendedMs);
  return { endsAt: new Date(end + addedMs), extendedMs: extendedMs + addedMs, addedMs };
}
