import { Injectable } from '@nestjs/common';
import type { Lot } from '@prisma/client';
import { BidRow, ItemAttribute, LotRoom, LotSummary, ViewerStatus, lotState, minAcceptableBid } from '@leiloes/shared';
import { AppError } from '../../../shared/app-error';
import { ClockService } from '../../../shared/clock.service';
import { Db, PrismaService } from '../../../shared/prisma.service';
import { pseudonymFor } from '../../../shared/pseudonym';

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
      sellerName: lot.seller.displayName,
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
      const highest = new Map<string, number>();
      for (const b of bids) highest.set(b.bidderId, Math.max(highest.get(b.bidderId) ?? 0, b.amountCents));
      const ranking = [...highest.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
      const mine = highest.get(viewerId) ?? null;
      const state = lotState(lot, now);
      let status: ViewerStatus = 'NONE';
      if (mine != null) {
        if (state === 'ENDED' && lot.outcome) status = lot.winnerId === viewerId ? 'WON' : 'LOST';
        else status = lot.leaderId === viewerId ? 'LEADING' : state === 'ENDED' ? 'LOST' : 'OUTBID';
      }
      viewer = { pseudonym: pseudonymFor(lotId, viewerId), status, rank: mine != null ? ranking.indexOf(viewerId) + 1 : null, myHighestCents: mine };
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
