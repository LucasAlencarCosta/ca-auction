/** Business constants (see docs/product/requirements.md, business rules). */
export const RULES = {
  MIN_LOT_DURATION_MS: 5 * 60_000, // BR-LOT-03
  EXTENSION_WINDOW_MS: 2 * 60_000, // BR-TIME-01: anti-sniping window
  EXTENSION_STEP_MS: 2 * 60_000, // BR-TIME-01: added to the current end (option B)
  MAX_TOTAL_EXTENSION_MS: 10 * 60_000, // BR-TIME-02: max accumulated extension per lot
  VISITOR_POLL_MS: 5_000, // BR-PERF-03
  SHOWCASE_POLL_MS: 10_000, // BR-PERF-04
  MAX_DEPOSIT_CENTS: 100_000_000, // R$ 1,000,000.00 per deposit
  MIN_PASSWORD_LENGTH: 8,
  PAGE_SIZE: 12,
  TURNSTILE_PASS_TTL_MS: 4 * 60_000, // BR-SEC-04/05: read pass renewed before the 5 min token window
} as const;

export type LotState = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
export type LotOutcome = 'SOLD' | 'UNSOLD';

type Dateish = Date | string | number;
const t = (d: Dateish) => new Date(d).getTime();

/** BR-LOT-05. The end is exclusive: at exactly `endsAt` the lot is already ENDED (BR-BID-01). */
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

/** Lowest bid accepted right now (BR-BID-02/03). */
export const minAcceptableBid = (l: {
  currentBidCents: number | null;
  startingBidCents: number;
  minIncrementCents: number;
}): number => (l.currentBidCents == null ? l.startingBidCents : l.currentBidCents + l.minIncrementCents);

/**
 * BR-TIME-01/02: a bid accepted with <= 2 min left adds 2 min to the current end,
 * up to 10 min of accumulated extension. Past the cap the end no longer moves.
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
