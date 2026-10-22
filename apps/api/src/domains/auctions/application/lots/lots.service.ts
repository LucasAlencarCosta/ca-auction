import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateLotInput, EVT, LotRoom, RULES, lotState } from '@leiloes/shared';
import { AppError } from '../../../../shared/app-error';
import { ClockService } from '../../../../shared/clock.service';
import { PrismaService } from '../../../../shared/prisma.service';
import { AuditService } from '../../../audit/application/audit.service';
import { CatalogService } from '../../../catalog/application/catalog.service';
import { RealtimeService } from '../../../realtime/application/realtime.service';
import { LotsReadService } from '../lots-read.service';

interface FieldError { field: string; message: string }

/** Lot creation and cancellation (F04). Time-based state changes need no job here: state is derived from the clock. */
@Injectable()
export class LotsService {
  constructor(
    private prisma: PrismaService,
    private clock: ClockService,
    private catalog: CatalogService,
    private audit: AuditService,
    private realtime: RealtimeService,
    private lotsRead: LotsReadService,
  ) {}

  /** BR-LOT-01..04, BR-LOT-10. */
  async create(sellerId: string, input: CreateLotInput): Promise<LotRoom> {
    const now = this.clock.now();
    const { startsAt, endsAt } = this.validate(input, now);

    // Fast pre-check; the partial unique index lots_one_active_per_item is the real guarantee (BR-LOT-10).
    const existing = await this.prisma.lot.findFirst({ where: { source: input.source, sourceItemId: input.sourceItemId, cancelledAt: null, closedAt: null }, select: { id: true } });
    if (existing) throw new AppError('LOT_ITEM_ALREADY_AUCTIONED');

    const item = await this.catalog.snapshotFor(input.source, input.sourceItemId); // ITEM_UNAVAILABLE when gone

    try {
      const lot = await this.prisma.lot.create({
        data: {
          sellerId,
          // full copy of the item (BR-LOT-01 / BR-EXT-02)
          source: input.source,
          sourceItemId: input.sourceItemId,
          title: item.title,
          subtitle: item.subtitle,
          imageUrl: item.imageUrl,
          attributes: item.attributes as unknown as Prisma.InputJsonValue,
          sourceUrl: item.sourceUrl,
          description: input.description?.trim() || null,
          startingBidCents: input.startingBidCents,
          minIncrementCents: input.minIncrementCents,
          startsAt,
          originalEndsAt: endsAt,
          endsAt,
          extendedMs: 0,
        },
      });
      return await this.lotsRead.getRoom(lot.id, sellerId);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new AppError('LOT_ITEM_ALREADY_AUCTIONED');
      throw e;
    }
  }

  /**
   * BR-LOT-07/08/11: only the owner, only without bids. The lot row is locked FOR UPDATE, so whichever of
   * "cancel" and "first bid" locks first wins; the loser sees the winner's committed state.
   */
  async cancel(sellerId: string, lotId: string): Promise<LotRoom> {
    const cancelledNow = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM lots WHERE id = ${lotId} FOR UPDATE`;
      const lot = await tx.lot.findUnique({ where: { id: lotId } });
      if (!lot) throw new AppError('LOT_NOT_FOUND');
      if (lot.sellerId !== sellerId) throw new AppError('LOT_NOT_OWNED');
      if (lot.cancelledAt) return null; // already cancelled: idempotent
      const now = this.clock.now();
      if (lotState(lot, now) === 'ENDED') throw new AppError('LOT_CANCEL_ENDED');
      if (lot.bidCount > 0) throw new AppError('LOT_CANCEL_HAS_BIDS', { bidCount: lot.bidCount });
      await tx.lot.update({ where: { id: lotId }, data: { cancelledAt: now } });
      await this.audit.append(tx, lotId, 'CANCELLED', { at: now.toISOString() }, now); // BR-AUD-07
      return now;
    });
    if (cancelledNow) this.realtime.emitToLot(lotId, EVT.CANCELLED, { lotId, serverNow: cancelledNow.toISOString() });
    return this.lotsRead.getRoom(lotId, sellerId);
  }

  /** Business rules beyond the zod schema (BR-LOT-03); reports every offending field. */
  private validate(input: CreateLotInput, now: Date): { startsAt: Date; endsAt: Date } {
    const fields: FieldError[] = [];
    if (!(input.startingBidCents > 0)) fields.push({ field: 'startingBidCents', message: 'The starting bid must be greater than zero.' });
    if (!(input.minIncrementCents > 0)) fields.push({ field: 'minIncrementCents', message: 'The minimum increment must be greater than zero.' });

    let startsAt: Date | null = null;
    if (input.startMode === 'NOW') {
      startsAt = now;
    } else if (!input.startsAt) {
      fields.push({ field: 'startsAt', message: 'Choose the start date and time.' });
    } else {
      const s = new Date(input.startsAt);
      if (Number.isNaN(s.getTime())) fields.push({ field: 'startsAt', message: 'Enter a valid start date and time.' });
      else if (s.getTime() < now.getTime()) fields.push({ field: 'startsAt', message: 'The start cannot be in the past.' });
      else startsAt = s;
    }

    const endsAt = new Date(input.endsAt);
    if (Number.isNaN(endsAt.getTime())) fields.push({ field: 'endsAt', message: 'Enter a valid end date and time.' });
    else if (startsAt) {
      if (endsAt.getTime() <= startsAt.getTime()) fields.push({ field: 'endsAt', message: 'The end must be after the start.' });
      else if (endsAt.getTime() - startsAt.getTime() < RULES.MIN_LOT_DURATION_MS) {
        fields.push({ field: 'endsAt', message: `The lot must last at least ${RULES.MIN_LOT_DURATION_MS / 60_000} minutes.` });
      }
    }

    if (fields.length || !startsAt) throw new AppError('VALIDATION_FAILED', { fields });
    return { startsAt, endsAt };
  }
}
