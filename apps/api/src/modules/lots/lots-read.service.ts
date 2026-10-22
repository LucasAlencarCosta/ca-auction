import { Injectable } from '@nestjs/common';
import type { Lot } from '@prisma/client';
import { BidRow, LotRoom, LotSummary, ViewerStatus, lotState, minAcceptableBid } from '@leiloes/shared';
import { AppError } from '../../common/app-error';
import { ClockService } from '../../common/clock.service';
import { Db, PrismaService } from '../../common/prisma.service';
import { pseudonymFor } from '../../common/pseudonym';

type LotWithSeller = Lot & { seller: { displayName: string } };

/**
 * Modelo de leitura de lotes (resumo e sala). Dono: F04/F05 (agente de lotes). Já implementado na base
 * porque F05, F06, F07, F08 e F09 dependem dele. Mudanças de formato devem passar por packages/shared.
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

  /** Foto completa da sala (HTTP GET /lots/:id, resposta do lance e snapshot do socket). */
  async getRoom(lotId: string, viewerId: string | null, db: Db = this.prisma): Promise<LotRoom> {
    const lot = await db.lot.findUnique({ where: { id: lotId }, include: { seller: { select: { displayName: true } }, receipt: { select: { code: true, winnerId: true } } } });
    if (!lot) throw new AppError('LOTE_NAO_ENCONTRADO');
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
      attributes: lot.attributes as { label: string; value: string }[],
      sourceUrl: lot.sourceUrl,
      credits: lot.credits,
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
