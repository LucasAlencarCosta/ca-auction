import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MyBidItem, Page, RULES } from '@leiloes/shared';
import { ClockService } from '../../../../shared/clock.service';
import { PrismaService } from '../../../../shared/prisma.service';
import { LotsReadService } from '../lots-read.service';
import { endedWhere } from '../lots/lot-filters';
import { viewerStanding } from '../viewer-standing';

export type MyBidsTab = 'participating' | 'history';

/** F09 (back): lots the user bid on. participating = still open; history = ended (WON/LOST). Cancelled lots appear in neither. */
@Injectable()
export class MyBidsService {
  constructor(private prisma: PrismaService, private clock: ClockService, private lotsRead: LotsReadService) {}

  async list(userId: string, tab: MyBidsTab, page: number): Promise<Page<MyBidItem>> {
    const now = this.clock.now();
    const pageSize = RULES.PAGE_SIZE;
    const lotWhere: Prisma.LotWhereInput =
      tab === 'history' ? endedWhere(now) : { cancelledAt: null, closedAt: null, endsAt: { gt: now } };

    // One row per lot, ordered by the user's latest bid (newest first).
    const groups = await this.prisma.bid.groupBy({
      by: ['lotId'],
      where: { bidderId: userId, lot: lotWhere },
      _max: { createdAt: true },
      orderBy: [{ _max: { createdAt: 'desc' } }, { lotId: 'desc' }],
    });
    const total = groups.length;
    const ids = groups.slice((page - 1) * pageSize, page * pageSize).map((g) => g.lotId);
    if (ids.length === 0) return { items: [], page, pageSize, total };

    const [lots, bids] = await Promise.all([
      this.prisma.lot.findMany({
        where: { id: { in: ids } },
        include: { seller: { select: { displayName: true } }, receipt: { select: { code: true, winnerId: true } } },
      }),
      this.prisma.bid.findMany({ where: { lotId: { in: ids } }, select: { lotId: true, bidderId: true, amountCents: true } }),
    ]);
    const byId = new Map(lots.map((l) => [l.id, l]));
    const items = ids.flatMap((id): MyBidItem[] => {
      const lot = byId.get(id);
      if (!lot) return [];
      const summary = this.lotsRead.summary(lot, now);
      const standing = viewerStanding(userId, bids.filter((b) => b.lotId === id), lot, summary.state === 'ENDED');
      return [{
        ...summary,
        viewerStatus: standing.status,
        rank: standing.rank,
        myHighestCents: standing.myHighestCents ?? 0,
        receiptCode: lot.receipt && lot.receipt.winnerId === userId ? lot.receipt.code : null,
      }];
    });
    return { items, page, pageSize, total };
  }
}
