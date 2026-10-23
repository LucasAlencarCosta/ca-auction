import { Injectable, Logger } from '@nestjs/common';
import { Bid } from '@prisma/client';
import { BidRow, EVT, LotBidEvent, LotExtendedEvent, OutbidEvent, PERMISSIONS, PlaceBidResult, Wallet, computeExtension, minAcceptableBid } from '@leiloes/shared';
import { AppError } from '../../../../shared/app-error';
import { ClockService } from '../../../../shared/clock.service';
import { PrismaService, Tx } from '../../../../shared/prisma.service';
import { pseudonymFor } from '../../../../shared/pseudonym';
import { AuthService } from '../../../auth/application/auth.service';
import { AuditService } from '../../../audit/application/audit.service';
import { PaymentsService } from '../../../payments/application/payments.service';
import { RealtimeService } from '../../../realtime/application/realtime.service';
import { LotsReadService } from '../lots-read.service';
import { assertBidAcceptable, assertValidAmount } from './bid-rules';

/** Everything the post-commit side effects need (computed inside the transaction). */
interface Accepted {
  result: PlaceBidResult;
  events: {
    lotId: string;
    title: string;
    bidderId: string;
    previousLeaderId: string | null;
    bidEvent: LotBidEvent;
    extended: LotExtendedEvent | null;
    outbid: OutbidEvent | null;
  } | null; // null on an idempotent replay: no side effects (BR-BID-09)
}

/** Bid engine (F06): BR-BID-01..11, BR-TIME-01..03, BR-WALLET-03..06, BR-AUD-07. */
@Injectable()
export class BiddingService {
  private readonly log = new Logger(BiddingService.name);

  constructor(
    private prisma: PrismaService,
    private clock: ClockService,
    private auth: AuthService,
    private payments: PaymentsService,
    private audit: AuditService,
    private lotsRead: LotsReadService,
    private realtime: RealtimeService,
  ) {}

  /**
   * BR-QA-09: concurrency is exercised by bidding-concurrency.spec.ts (real parallel transactions) and by multi-context E2E.
   * Accepts or refuses a bid in ONE transaction. Lock order (deadlock-free): the lot row first, then the wallets by ascending userId.
   * Everything below the lot lock is serialized per lot (BR-BID-08): a concurrent bid is re-evaluated against the new current bid.
   */
  async placeBid(userId: string, lotId: string, amountCents: number, idempotencyKey?: string): Promise<PlaceBidResult> {
    assertValidAmount(amountCents); // validated before anything else (BR-BID-07)
    await this.assertMayBid(userId); // login and role come first (BR-BID-05/07)

    const accepted = await this.prisma.$transaction((tx) => this.decide(tx, userId, lotId, amountCents, idempotencyKey), {
      maxWait: 20_000,
      timeout: 20_000,
    });
    if (accepted.events) await this.publish(accepted.events);
    return accepted.result;
  }

  /**
   * BR-BID-05: only users holding `bid.place`. A user who can publish lots (`lot.create`) but cannot bid gets the auctioneer message
   * (BID_AUCTIONEER_NOT_ALLOWED); any other missing permission is FORBIDDEN. Decided by permission, never by role name (BR-RBAC-01).
   */
  private async assertMayBid(userId: string): Promise<void> {
    const user = await this.auth.userFromId(userId);
    if (!user) throw new AppError('AUTH_REQUIRED');
    if (user.permissions.includes(PERMISSIONS.BID_PLACE)) return;
    if (user.permissions.includes(PERMISSIONS.LOT_CREATE)) throw new AppError('BID_AUCTIONEER_NOT_ALLOWED');
    throw new AppError('FORBIDDEN', { permission: PERMISSIONS.BID_PLACE });
  }

  private async decide(tx: Tx, userId: string, lotId: string, amountCents: number, idempotencyKey?: string): Promise<Accepted> {
    // (1) lot row lock: everything below is serialized per lot (BR-BID-08)
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM lots WHERE id = ${lotId} FOR UPDATE`;
    if (locked.length === 0) throw new AppError('LOT_NOT_FOUND');

    // (2) idempotent retry (BR-BID-09): same (bidder, lot, key) returns the original bid with no side effects
    if (idempotencyKey) {
      const dup = await tx.bid.findUnique({ where: { bidderId_lotId_idempotencyKey: { bidderId: userId, lotId, idempotencyKey } } });
      if (dup) {
        return {
          result: { bid: this.toRow(lotId, dup), lot: await this.lotsRead.getRoom(lotId, userId, tx), wallet: await this.payments.getWallet(userId, tx) },
          events: null,
        };
      }
    }

    // (3) decision order of BR-BID-07, on the server clock
    const lot = await tx.lot.findUniqueOrThrow({ where: { id: lotId } });
    const now = this.clock.now();
    assertBidAcceptable(lot, userId, amountCents, now);

    // (4) accept: wallets in ascending userId after the lot lock. Release the previous leader (BR-WALLET-04), commit the bidder (BR-WALLET-03/05/06).
    const ref = { id: lot.id, title: lot.title };
    const previousLeaderId = lot.leaderId;
    const release = async () => {
      if (previousLeaderId && lot.currentBidCents != null) await this.payments.release(tx, previousLeaderId, lot.currentBidCents, ref);
    };
    let wallet: Wallet;
    if (previousLeaderId && previousLeaderId < userId) {
      await release();
      wallet = await this.payments.commit(tx, userId, amountCents, ref);
    } else {
      wallet = await this.payments.commit(tx, userId, amountCents, ref);
      await release();
    }

    const bid = await tx.bid.create({
      data: { lotId, seq: lot.bidCount + 1, bidderId: userId, amountCents, idempotencyKey: idempotencyKey ?? null, createdAt: now },
    });
    const ext = computeExtension(lot.endsAt, now, lot.extendedMs);
    const updated = await tx.lot.update({
      where: { id: lotId },
      data: {
        currentBidCents: amountCents,
        leaderId: userId,
        bidCount: bid.seq,
        ...(ext.addedMs > 0 ? { endsAt: ext.endsAt, extendedMs: ext.extendedMs } : {}),
      },
    });

    const at = now.toISOString();
    await this.audit.append(tx, lotId, 'BID', { bidId: bid.id, bidderId: userId, amountCents, at }, now);
    if (ext.addedMs > 0) {
      await this.audit.append(tx, lotId, 'EXTENSION', { endsAt: ext.endsAt.toISOString(), extendedMs: ext.extendedMs, addedMs: ext.addedMs, at }, now);
    }

    const row = this.toRow(lotId, bid);
    const serverNow = at;
    return {
      result: { bid: row, lot: await this.lotsRead.getRoom(lotId, userId, tx), wallet },
      events: {
        lotId,
        title: lot.title,
        bidderId: userId,
        previousLeaderId,
        bidEvent: {
          lotId,
          bid: row,
          currentBidCents: amountCents,
          minNextBidCents: minAcceptableBid(updated),
          bidCount: updated.bidCount,
          leaderPseudonym: row.pseudonym,
          endsAt: updated.endsAt.toISOString(),
          serverNow,
        },
        extended: ext.addedMs > 0 ? { lotId, endsAt: ext.endsAt.toISOString(), extendedMs: ext.extendedMs, addedMs: ext.addedMs, serverNow } : null,
        outbid: previousLeaderId ? { lotId, title: lot.title, currentBidCents: amountCents } : null,
      },
    };
  }

  /** (5) After the commit: room events, outbid notice and wallet refresh. A realtime failure never undoes an accepted bid. */
  private async publish(e: NonNullable<Accepted['events']>): Promise<void> {
    try {
      this.realtime.emitToLot(e.lotId, EVT.BID, e.bidEvent);
      if (e.extended) this.realtime.emitToLot(e.lotId, EVT.EXTENDED, e.extended);
      if (e.previousLeaderId && e.outbid) this.realtime.emitToUser(e.previousLeaderId, EVT.OUTBID, e.outbid);
      await this.payments.emitWallet(e.bidderId);
      if (e.previousLeaderId) await this.payments.emitWallet(e.previousLeaderId);
    } catch (err) {
      this.log.warn(`post-commit emit failed for lot ${e.lotId}: ${(err as Error).message}`);
    }
  }

  private toRow(lotId: string, b: Pick<Bid, 'seq' | 'bidderId' | 'amountCents' | 'createdAt'>): BidRow {
    return { seq: b.seq, pseudonym: pseudonymFor(lotId, b.bidderId), amountCents: b.amountCents, at: b.createdAt.toISOString() };
  }
}
