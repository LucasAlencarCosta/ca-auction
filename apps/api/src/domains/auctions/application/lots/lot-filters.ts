import type { Prisma } from '@prisma/client';

/**
 * Prisma `where` clauses for the derived lot states (BR-LOT-05). State is a function of the clock, so every clause
 * takes the `now` supplied by ClockService (never the database clock).
 */
export const liveWhere = (now: Date): Prisma.LotWhereInput => ({ cancelledAt: null, closedAt: null, startsAt: { lte: now }, endsAt: { gt: now } });
export const scheduledWhere = (now: Date): Prisma.LotWhereInput => ({ cancelledAt: null, closedAt: null, startsAt: { gt: now } });
export const endedWhere = (now: Date): Prisma.LotWhereInput => ({ cancelledAt: null, OR: [{ closedAt: { not: null } }, { endsAt: { lte: now } }] });
export const cancelledWhere: Prisma.LotWhereInput = { cancelledAt: { not: null } };

export type SellerState = 'live' | 'scheduled' | 'ended' | 'cancelled';
export function whereForState(state: SellerState, now: Date): Prisma.LotWhereInput {
  switch (state) {
    case 'live': return liveWhere(now);
    case 'scheduled': return scheduledWhere(now);
    case 'ended': return endedWhere(now);
    case 'cancelled': return cancelledWhere;
  }
}
