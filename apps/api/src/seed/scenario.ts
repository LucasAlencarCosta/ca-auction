import type { PrismaClient } from '@prisma/client';
import type { ClockService } from '../shared/clock.service';

/**
 * Demo/test data (delivery feature): 1 auctioneer, 2 bidders with balance, a live lot with bids, a scheduled lot,
 * an ended lot with a winner and receipt, an ended lot with no bids. Times are relative to `clock.now()`.
 * Stub in the base; the delivery agent implements it. Used by /api/test/reset and `npm run db:seed`.
 */
export async function seedScenario(_prisma: PrismaClient, _clock: ClockService): Promise<void> {
  /* implemented in the delivery feature */
}
