import type { Wallet } from '@leiloes/shared';

/** Pure wallet rules (no Nest/Prisma imports). */
export interface WalletRow { totalCents: number; committedCents: number }

/** BR-WALLET-01: available = total - committed. */
export const toWallet = (r: WalletRow): Wallet => ({
  totalCents: r.totalCents,
  committedCents: r.committedCents,
  availableCents: r.totalCents - r.committedCents,
});

/** BR-WALLET-05: how much is missing for `cents` to fit in the available balance (0 when it fits). */
export const missingFor = (r: WalletRow, cents: number): number => Math.max(0, cents - (r.totalCents - r.committedCents));

/** Deposit amount rule (BR-WALLET-02): positive integer cents, up to the cap. */
export const isValidDeposit = (cents: unknown, maxCents: number): cents is number =>
  typeof cents === 'number' && Number.isInteger(cents) && cents > 0 && cents <= maxCents;

/**
 * BR-WALLET-07: ledger entries of one user must have a strictly increasing `createdAt`,
 * so the statement order is stable even when the clock is frozen or two entries share a millisecond.
 */
export function nextEntryTime(now: Date, last: Date | null): Date {
  return last && last.getTime() >= now.getTime() ? new Date(last.getTime() + 1) : now;
}

/** Invalid, missing or non-positive page numbers fall back to 1. */
export function normalizePage(page: unknown): number {
  return typeof page === 'number' && Number.isInteger(page) && page > 0 ? page : 1;
}

/** True when a database error comes from the `wallet_non_negative` CHECK constraint (the last barrier). */
export const isNonNegativeViolation = (e: unknown): boolean => /wallet_non_negative/.test(String((e as Error)?.message ?? e));
