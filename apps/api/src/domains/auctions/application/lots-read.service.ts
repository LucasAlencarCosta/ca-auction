import { Injectable } from '@nestjs/common';
import type { Lot } from '@prisma/client';
import { BidRow, ItemAttribute, LotRoom, LotSummary, lotState, minAcceptableBid } from '@leiloes/shared';
import { AppError } from '../../../shared/app-error';
import { ClockService } from '../../../shared/clock.service';
import { Db, PrismaService } from '../../../shared/prisma.service';
import { pseudonymFor } from '../../../shared/pseudonym';
import { viewerStanding } from './viewer-standing';

type LotWithSeller = Lot & { seller: { displayName: string } };

/**
 * Read model of lots (summary and room). Already implemented in the base because showcase, bidding, realtime,
 * settlement and my-bids depend on it. Shape changes must go through packages/shared.
 */
@Injectable()
export class LotsReadService {
  constructor(private prisma: PrismaService, private clock: ClockService) {}

  summary(lot: LotWithSeller, now: Date = this.clock.now()): LotSummary {
    return {
      id: lot.id,
      title: lot.title,
      subtitle: lot.subtitle,
      imageUrl: lot.imageUrl,
      state: lotState(lot, now),
      startsAt: lot.startsAt.toISOString(),
      endsAt: lot.endsAt.toISOString(),
      startingBidCents: lot.startingBidCents,
      currentBidCents: lot.currentBidCents,
      minNextBidCents: minAcceptableBid(lot),
      bidCount: lot.bidCount,
      sellerName: lot.seller.displayName, // BR-PRIV-04: the auctioneer is shown by display name
      outcome: (lot.outcome as 'SOLD' | 'UNSOLD' | null) ?? null,
      finalCents: lot.finalCents,
      winnerPseudonym: lot.winnerId ? pseudonymFor(lot.id, lot.winnerId) : null,
    };
  }

  /** Full room state (HTTP GET /lots/:id, the bid response and the socket snapshot). */
  async getRoom(lotId: string, viewerId: string | null, db: Db = this.prisma): Promise<LotRoom> {
    const lot = await db.lot.findUnique({ where: { id: lotId }, include: { seller: { select: { displayName: true } }, receipt: { select: { code: true, winnerId: true } } } });
    if (!lot) throw new AppError('LOT_NOT_FOUND');
    const bids = await db.bid.findMany({ where: { lotId }, orderBy: { seq: 'desc' } });
    const now = this.clock.now();
    const history: BidRow[] = bids.map((b) => ({ seq: b.seq, pseudonym: pseudonymFor(lotId, b.bidderId), amountCents: b.amountCents, at: b.createdAt.toISOString() }));

    let viewer: LotRoom['viewer'] = null;
    if (viewerId) {
      // BR-BID-11: same ranking as my-bids (single implementation)
      const standing = viewerStanding(viewerId, bids, lot, lotState(lot, now) === 'ENDED');
      viewer = { pseudonym: pseudonymFor(lotId, viewerId), ...standing };
    }

    return {
      ...this.summary(lot, now),
      description: lot.description,
      attributes: lot.attributes as unknown as ItemAttribute[],
      source: lot.source,
      sourceUrl: lot.sourceUrl,
      minIncrementCents: lot.minIncrementCents,
      originalEndsAt: lot.originalEndsAt.toISOString(),
      extendedMs: lot.extendedMs,
      serverNow: now.toISOString(),
      leaderPseudonym: lot.leaderId ? pseudonymFor(lotId, lot.leaderId) : null,
      history,
      receiptCode: viewerId && lot.receipt && lot.receipt.winnerId === viewerId ? lot.receipt.code : null,
      viewer,
    };
  }
}
