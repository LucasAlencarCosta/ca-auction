import { Injectable } from '@nestjs/common';
import { RULES, SellerPanel, lotState } from '@leiloes/shared';
import { ClockService } from '../../../../shared/clock.service';
import { PrismaService } from '../../../../shared/prisma.service';
import { LotsReadService } from '../lots-read.service';
import { SellerState, cancelledWhere, endedWhere, liveWhere, scheduledWhere, whereForState } from './lot-filters';

/** F04: the auctioneer's own lots, results and total received (UC09). */
@Injectable()
export class SellerPanelService {
  constructor(private prisma: PrismaService, private clock: ClockService, private lotsRead: LotsReadService) {}

  async mine(sellerId: string, state: SellerState | undefined, page: number): Promise<SellerPanel> {
    const now = this.clock.now();
    const safePage = Math.max(1, Math.floor(page) || 1);
    const mine = { sellerId };
    const listWhere = state ? { AND: [mine, whereForState(state, now)] } : mine;
    const [live, scheduled, ended, cancelled, total, sold, rows] = await Promise.all([
      this.prisma.lot.count({ where: { AND: [mine, liveWhere(now)] } }),
      this.prisma.lot.count({ where: { AND: [mine, scheduledWhere(now)] } }),
      this.prisma.lot.count({ where: { AND: [mine, endedWhere(now)] } }),
      this.prisma.lot.count({ where: { AND: [mine, cancelledWhere] } }),
      this.prisma.lot.count({ where: listWhere }),
      this.prisma.lot.aggregate({ where: { sellerId, outcome: 'SOLD' }, _sum: { finalCents: true } }),
      this.prisma.lot.findMany({
        where: listWhere,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (safePage - 1) * RULES.PAGE_SIZE,
        take: RULES.PAGE_SIZE,
        include: { seller: { select: { displayName: true } } },
      }),
    ]);
    return {
      totalReceivedCents: sold._sum.finalCents ?? 0,
      counts: { live, scheduled, ended, cancelled },
      lots: {
        items: rows.map((l) => {
          const summary = this.lotsRead.summary(l, now);
          const s = lotState(l, now);
          return { ...summary, canCancel: (s === 'SCHEDULED' || s === 'LIVE') && l.bidCount === 0 };
        }),
        page: safePage,
        pageSize: RULES.PAGE_SIZE,
        total,
      },
    };
  }
}
