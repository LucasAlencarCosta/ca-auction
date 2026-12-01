import { LotState, lotState, minAcceptableBid } from '@leiloes/shared';
import { AppError } from '../../../../shared/app-error';

/** Largest amount that fits the Int column of the database (2^31 - 1 cents). */
export const MAX_BID_CENTS = 2_147_483_647;

export interface BidTarget {
  startsAt: Date;
  endsAt: Date;
  cancelledAt: Date | null;
  closedAt: Date | null;
  startingBidCents: number;
  minIncrementCents: number;
  currentBidCents: number | null;
  leaderId: string | null;
}

/** The amount shape is validated before anything else (BR-BID-07): positive integer cents that fit the database. */
export function assertValidAmount(amountCents: unknown): asserts amountCents is number {
  if (typeof amountCents !== 'number' || !Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > MAX_BID_CENTS) {
    throw new AppError('BID_INVALID_AMOUNT');
  }
}

/**
 * BR-BID-07 (lot part): the first failing check wins. Order: lot state (BR-BID-01; end exclusive, decided on the server clock)
 * -> already leading (BR-BID-04) -> below the minimum (BR-BID-02/03). The balance check comes last, inside PaymentsService.commit.
 */
export function assertBidAcceptable(lot: BidTarget, bidderId: string, amountCents: number, now: Date): void {
  const state: LotState = lotState(lot, now);
  if (state === 'CANCELLED') throw new AppError('BID_LOT_CANCELLED');
  if (state === 'SCHEDULED') throw new AppError('BID_LOT_NOT_STARTED', { startsAt: lot.startsAt.toISOString() });
  if (state === 'ENDED') throw new AppError('BID_LOT_ENDED');
  if (lot.leaderId === bidderId) throw new AppError('BID_ALREADY_LEADING', { currentBidCents: lot.currentBidCents });
  const minNextBidCents = minAcceptableBid(lot);
  if (amountCents <= minNextBidCents) {
    throw new AppError('BID_BELOW_MINIMUM', { minNextBidCents, currentBidCents: lot.currentBidCents });
  }
}
