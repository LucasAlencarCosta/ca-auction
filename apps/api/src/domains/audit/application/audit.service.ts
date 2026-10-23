import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditRow, AuditStatus, AuditView } from '@leiloes/shared';
import { cfg } from '../../../config';
import { AppError } from '../../../shared/app-error';
import { ClockService } from '../../../shared/clock.service';
import { PrismaService, Tx } from '../../../shared/prisma.service';
import { pseudonymFor } from '../../../shared/pseudonym';
import { LotsReadService } from '../../auctions/application/lots-read.service';
import { AuditType, BidRecord, ChainCheck, ChainEntry, buildEntry, checkChain } from '../domain/chain';

type At = string | Date;
/** Immutable payload of each kind of fact (BR-AUD-07: extensions and cancellation are part of the history). */
export interface AuditPayloads {
  BID: { bidId: string; bidderId: string; amountCents: number; at: At };
  EXTENSION: { endsAt: At; extendedMs: number; addedMs: number; at: At };
  CANCELLED: { at: At };
  CLOSED: { outcome: 'SOLD' | 'UNSOLD'; winnerId: string | null; finalCents: number | null; at: At };
}

export interface VerifyResult extends ChainCheck {
  status: AuditStatus;
  verifiedAt: string;
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * BR-AUD-06: the technique (HMAC chain + chainHead/bidCount anchors) and the step-by-step tampering guide are in the README and
 * docs/engineering/audit-integrity.md; the steps are automated in seed.spec.ts.
 * BR-QA-10: tampering is tested by changing the database directly (audit.spec.ts, seed.spec.ts, E2E SQL helpers).
 * BR-PERF-05: the public audit view reads one RepeatableRead snapshot and takes no row locks, so it never competes with bidding.
 * Tamper-evident bid history. Each lot fact is a row of audit_entries chained with HMAC-SHA256 (secret kept outside the database),
 * anchored in lots.chainHead and receipts.chainHead. Verification is recomputed on every call (BR-AUD-02), never cached.
 */
@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService, private clock: ClockService, private lotsRead: LotsReadService) {}

  /**
   * Appends a fact to the lot's chain. The caller already holds the lot row lock (SELECT ... FOR UPDATE), so seq is
   * race-free; lots.chainHead is updated in the same transaction (BR-AUD-04).
   */
  async append<T extends AuditType>(tx: Tx, lotId: string, type: T, payload: AuditPayloads[T], at: Date): Promise<ChainEntry> {
    const last = await tx.auditEntry.findFirst({ where: { lotId }, orderBy: { seq: 'desc' }, select: { seq: true, hash: true } });
    const entry = buildEntry(cfg().auditSecret, { lotId, type, payload, createdAt: at }, last);
    await tx.auditEntry.create({
      data: { lotId, seq: entry.seq, type, payload: entry.payload as Prisma.InputJsonValue, prevHash: entry.prevHash, hash: entry.hash, createdAt: at },
    });
    await tx.lot.update({ where: { id: lotId }, data: { chainHead: entry.hash } });
    return entry;
  }

  /** Recomputes the verdict from scratch (BR-AUD-02). */
  async verify(lotId: string): Promise<VerifyResult> {
    const { check } = await this.load(lotId);
    return check;
  }

  /** Public audit page data (BR-AUD-01, BR-PRIV-01): pseudonyms only, never names, e-mails or ids. */
  async getAuditView(lotId: string): Promise<AuditView> {
    const { lot, entries, check } = await this.load(lotId);
    const firstBroken = check.firstBrokenSeq;
    return {
      lot: { ...this.lotsRead.summary(lot), minIncrementCents: lot.minIncrementCents, originalEndsAt: lot.originalEndsAt.toISOString() },
      status: check.status,
      firstBrokenSeq: firstBroken,
      verifiedAt: check.verifiedAt,
      entries: entries.map((e) => this.toRow(lotId, e, firstBroken == null || e.seq < firstBroken)),
    };
  }

  /** Reads lot, chain and bids in ONE consistent snapshot (a bid placed meanwhile must not look like tampering). */
  private async load(lotId: string) {
    const [lot, rows, bids] = await this.prisma.$transaction(
      [
        this.prisma.lot.findUnique({ where: { id: lotId }, include: { seller: { select: { displayName: true } }, receipt: { select: { chainHead: true } } } }),
        this.prisma.auditEntry.findMany({ where: { lotId }, orderBy: { seq: 'asc' } }),
        this.prisma.bid.findMany({ where: { lotId }, orderBy: { seq: 'asc' } }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    if (!lot) throw new AppError('LOT_NOT_FOUND');
    const entries: ChainEntry[] = rows.map((r) => ({ lotId: r.lotId, seq: r.seq, type: r.type, payload: r.payload, prevHash: r.prevHash, hash: r.hash, createdAt: r.createdAt }));
    const bidRecords: BidRecord[] = bids.map((b) => ({ id: b.id, seq: b.seq, bidderId: b.bidderId, amountCents: b.amountCents, createdAt: b.createdAt }));
    const chain = checkChain(cfg().auditSecret, {
      entries,
      bids: bidRecords,
      lot: { chainHead: lot.chainHead, bidCount: lot.bidCount },
      receiptHead: lot.receipt ? lot.receipt.chainHead : undefined,
    });
    const check: VerifyResult = { ...chain, status: chain.firstBrokenSeq == null ? 'INTACT' : 'TAMPERED', verifiedAt: this.clock.now().toISOString() };
    return { lot, entries, check };
  }

  /** Public row: pseudonym derived from the internal id inside the payload; the id itself never leaves. Defensive against forged payloads. */
  private toRow(lotId: string, e: ChainEntry, ok: boolean): AuditRow {
    const p = (e.payload && typeof e.payload === 'object' ? e.payload : {}) as Record<string, unknown>;
    const actor = e.type === 'BID' ? str(p.bidderId) : e.type === 'CLOSED' ? str(p.winnerId) : null;
    const type = (['BID', 'EXTENSION', 'CANCELLED', 'CLOSED'].includes(e.type) ? e.type : 'BID') as AuditRow['type'];
    let amountCents: number | null = null;
    let meta: AuditRow['meta'] = null;
    if (e.type === 'BID') amountCents = num(p.amountCents);
    else if (e.type === 'EXTENSION') meta = { addedMs: num(p.addedMs), extendedMs: num(p.extendedMs), endsAt: str(p.endsAt) };
    else if (e.type === 'CLOSED') {
      amountCents = num(p.finalCents);
      meta = { outcome: str(p.outcome) };
    }
    return { seq: e.seq, type, pseudonym: actor ? pseudonymFor(lotId, actor) : null, amountCents, at: str(p.at) ?? e.createdAt.toISOString(), meta, ok };
  }
}
