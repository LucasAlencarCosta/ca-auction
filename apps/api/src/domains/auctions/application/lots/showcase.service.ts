import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { RULES, ShowcasePage } from '@leiloes/shared';
import { ClockService } from '../../../../shared/clock.service';
import { PrismaService } from '../../../../shared/prisma.service';
import { LotsReadService } from '../lots-read.service';
import { endedWhere, liveWhere, scheduledWhere } from './lot-filters';

export type ShowcaseArea = 'live' | 'scheduled' | 'ended';
export interface ShowcaseFilters { q?: string; minCents?: number; maxCents?: number; endsWithinMin?: number }

/** F05: public showcase. Cancelled lots never appear (BR-LOT-06). */
@Injectable()
export class ShowcaseService {
  constructor(private prisma: PrismaService, private clock: ClockService, private lotsRead: LotsReadService) {}

  async list(area: ShowcaseArea, page: number, filters: ShowcaseFilters = {}): Promise<ShowcasePage> {
    const now = this.clock.now();
    const extra = this.filterWhere(filters, now);
    const include = { seller: { select: { displayName: true } } } as const;
    const where: Record<ShowcaseArea, Prisma.LotWhereInput> = {
      live: { AND: [liveWhere(now), ...extra] },
      scheduled: { AND: [scheduledWhere(now), ...extra] },
      ended: { AND: [endedWhere(now), ...extra] },
    };
    const orderBy: Record<ShowcaseArea, Prisma.LotOrderByWithRelationInput[]> = {
      live: [{ endsAt: 'asc' }, { id: 'asc' }], // nearest current end first
      scheduled: [{ startsAt: 'asc' }, { id: 'asc' }], // nearest start first
      ended: [{ endsAt: 'desc' }, { id: 'asc' }], // most recent first
    };
    const safePage = Math.max(1, Math.floor(page) || 1);
    const [live, scheduled, ended, rows] = await Promise.all([
      this.prisma.lot.count({ where: where.live }),
      this.prisma.lot.count({ where: where.scheduled }),
      this.prisma.lot.count({ where: where.ended }),
      this.prisma.lot.findMany({ where: where[area], orderBy: orderBy[area], skip: (safePage - 1) * RULES.PAGE_SIZE, take: RULES.PAGE_SIZE, include }),
    ]);
    const counts = { live, scheduled, ended };
    return { items: rows.map((l) => this.lotsRead.summary(l, now)), page: safePage, pageSize: RULES.PAGE_SIZE, total: counts[area], counts };
  }

  /** O1 filters. The price compared is the current bid, or the starting bid while there are no bids. Counts honour the same filters. */
  private filterWhere(f: ShowcaseFilters, now: Date): Prisma.LotWhereInput[] {
    const out: Prisma.LotWhereInput[] = [];
    const q = f.q?.trim();
    if (q) out.push({ OR: [{ title: { contains: q, mode: 'insensitive' } }, { subtitle: { contains: q, mode: 'insensitive' } }] });
    if (f.minCents != null || f.maxCents != null) {
      const range: Prisma.IntFilter = { ...(f.minCents != null ? { gte: f.minCents } : {}), ...(f.maxCents != null ? { lte: f.maxCents } : {}) };
      out.push({ OR: [{ currentBidCents: range }, { currentBidCents: null, startingBidCents: range }] });
    }
    if (f.endsWithinMin != null) out.push({ endsAt: { lte: new Date(now.getTime() + f.endsWithinMin * 60_000) } });
    return out;
  }
}
