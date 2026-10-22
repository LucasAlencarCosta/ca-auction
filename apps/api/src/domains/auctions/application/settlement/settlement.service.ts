import { Injectable, Logger } from '@nestjs/common';
import { EVT, LotClosedEvent } from '@leiloes/shared';
import { ClockService } from '../../../../shared/clock.service';
import { PrismaService } from '../../../../shared/prisma.service';
import { pseudonymFor } from '../../../../shared/pseudonym';
import { AuditService } from '../../../audit/application/audit.service';
import { PaymentsService } from '../../../payments/application/payments.service';
import { RealtimeService } from '../../../realtime/application/realtime.service';
import { generateReceiptCode } from './receipt-code';

interface ClosedLot {
  lotId: string;
  outcome: 'SOLD' | 'UNSOLD';
  finalCents: number | null;
  winnerId: string | null;
  sellerId: string;
  serverNow: Date;
}

/**
 * Closing and settlement (F08): BR-SETTLE-01..05, BR-TIME-05, BR-AUD-04.
 * Everything that changes state (money, outcome, audit CLOSED, receipt) happens in ONE transaction holding the lot
 * row lock, so a lot is settled completely or not at all, and never twice (BR-SETTLE-03).
 */
@Injectable()
export class SettlementService {
  private readonly log = new Logger(SettlementService.name);

  constructor(
    private prisma: PrismaService,
    private clock: ClockService,
    private payments: PaymentsService,
    private audit: AuditService,
    private realtime: RealtimeService,
  ) {}

  /** Closes every lot whose current end has passed. Idempotent. Returns how many lots THIS call closed. */
  async closeDueLots(): Promise<number> {
    const due = await this.prisma.lot.findMany({
      where: { endsAt: { lte: this.clock.now() }, closedAt: null, cancelledAt: null },
      select: { id: true },
      orderBy: { endsAt: 'asc' },
    });
    let closed = 0;
    for (const { id } of due) {
      try {
        if (await this.closeLot(id)) closed++;
      } catch (e) {
        // One failing lot must not block the others; it is retried on the next tick (the transaction rolled back).
        this.log.error(`Failed to close lot ${id}: ${(e as Error).message}`);
      }
    }
    return closed;
  }

  /** Closes one lot if it is due. Returns false when it was already closed, cancelled, not due or does not exist. */
  async closeLot(lotId: string): Promise<boolean> {
    const done = await this.prisma.$transaction(async (tx): Promise<ClosedLot | null> => {
      await tx.$queryRaw`SELECT id FROM lots WHERE id = ${lotId} FOR UPDATE`;
      const lot = await tx.lot.findUnique({ where: { id: lotId } });
      const now = this.clock.now();
      // The end is read here, under the lock: an extension committed meanwhile moves it (BR-TIME-01).
      if (!lot || lot.closedAt || lot.cancelledAt || lot.endsAt.getTime() > now.getTime()) return null;

      const winnerId = lot.leaderId;
      const finalCents = lot.currentBidCents;
      if (winnerId == null || finalCents == null) {
        // BR-SETTLE-02: no bids -> closes without a winner and without moving money.
        await this.audit.append(tx, lot.id, 'CLOSED', { outcome: 'UNSOLD', winnerId: null, finalCents: null, at: now.toISOString() }, now);
        await tx.lot.update({ where: { id: lot.id }, data: { outcome: 'UNSOLD', winnerId: null, finalCents: null, closedAt: now } });
        return { lotId: lot.id, outcome: 'UNSOLD', finalCents: null, winnerId: null, sellerId: lot.sellerId, serverNow: now };
      }

      // BR-SETTLE-01/04/05: the amount was committed when the bid was accepted; the seller receives 100%.
      await this.payments.settle(tx, { winnerId, sellerId: lot.sellerId, cents: finalCents, lot: { id: lot.id, title: lot.title } });
      const closedEntry = await this.audit.append(tx, lot.id, 'CLOSED', { outcome: 'SOLD', winnerId, finalCents, at: now.toISOString() }, now);
      await tx.lot.update({ where: { id: lot.id }, data: { outcome: 'SOLD', winnerId, finalCents, closedAt: now } });
      await tx.receipt.create({
        data: {
          code: generateReceiptCode(),
          lotId: lot.id,
          winnerId,
          sellerId: lot.sellerId,
          amountCents: finalCents,
          bidCount: lot.bidCount,
          chainHead: closedEntry.hash, // BR-AUD-04: fingerprint of the history AFTER the CLOSED entry
          issuedAt: now,
        },
      });
      return { lotId: lot.id, outcome: 'SOLD', finalCents, winnerId, sellerId: lot.sellerId, serverNow: now };
    });
    if (!done) return false;
    await this.afterCommit(done);
    return true;
  }

  /** Emits `lot:opened` for scheduled lots whose start fell in (since, now]. Returns how many were announced. */
  async announceOpened(since: Date, now: Date): Promise<number> {
    if (now.getTime() <= since.getTime()) return 0;
    const opened = await this.prisma.lot.findMany({
      where: { cancelledAt: null, closedAt: null, startsAt: { gt: since, lte: now }, endsAt: { gt: now } },
      select: { id: true },
    });
    for (const { id } of opened) this.realtime.emitToLot(id, EVT.OPENED, { lotId: id, serverNow: now.toISOString() });
    return opened.length;
  }

  /** Realtime side effects, only after the transaction committed. Failures here never undo the settlement. */
  private async afterCommit(c: ClosedLot): Promise<void> {
    const event: LotClosedEvent = {
      lotId: c.lotId,
      outcome: c.outcome,
      finalCents: c.finalCents,
      winnerPseudonym: c.winnerId ? pseudonymFor(c.lotId, c.winnerId) : null,
      serverNow: c.serverNow.toISOString(),
    };
    try {
      this.realtime.emitToLot(c.lotId, EVT.CLOSED, event);
      if (c.winnerId) {
        await this.payments.emitWallet(c.winnerId);
        await this.payments.emitWallet(c.sellerId);
      }
    } catch (e) {
      this.log.warn(`Post-close events failed for lot ${c.lotId}: ${(e as Error).message}`);
    }
  }
}
