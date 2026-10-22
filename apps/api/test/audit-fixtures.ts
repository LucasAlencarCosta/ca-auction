import { randomBytes } from 'crypto';
import type { TestApp } from './app';
import { signup } from './helpers';
import { AuditService } from '../src/domains/audit/application/audit.service';

type TestUser = Awaited<ReturnType<typeof signup>>;

/** One step of a lot's story, applied in order. Times advance one minute per step. */
export type LotStep =
  | { kind: 'bid'; bidder: number; amountCents: number }
  | { kind: 'extend'; addedMs: number }
  | { kind: 'cancel' }
  | { kind: 'close' };

export interface CreateLotOptions {
  /** Number of bidders to create (default 2). */
  bidders?: number;
  /** Shorthand: amounts bid alternately by bidder 0, 1, 0, 1... Ignored when `steps` is given. */
  bids?: number[];
  /** Full story. Takes precedence over `bids`/`close`. */
  steps?: LotStep[];
  /** Shorthand: close the lot (SOLD to the leader, or UNSOLD without bids) after `bids`. */
  close?: boolean;
  startingBidCents?: number;
  minIncrementCents?: number;
  title?: string;
  /** Reuse the seller and bidders of another fixture (same people on a second lot, e.g. to compare pseudonyms across lots). */
  reuse?: { seller: TestUser; bidders: TestUser[] };
}

/**
 * Creates an auctioneer, bidders, a lot and its history DIRECTLY through prisma + AuditService.append (one transaction per
 * step, holding the lot row lock like the real bidding engine does). Reusable by other domains' tests.
 * Returns ids, users (with emails/display names, so tests can assert they never leak) and the appended chain entries.
 */
export async function createLotWithBids(t: TestApp, opts: CreateLotOptions = {}) {
  const audit = t.app.get(AuditService);
  const seller = opts.reuse?.seller ?? (await signup(t, 'auctioneer'));
  const bidders = opts.reuse?.bidders ?? [];
  for (let i = bidders.length; i < (opts.bidders ?? 2); i++) bidders.push(await signup(t, 'bidder'));

  const base = t.clock.now().getTime();
  const originalEndsAt = new Date(base + 3_600_000);
  const lot = await t.prisma.lot.create({
    data: {
      sellerId: seller.user.id,
      source: 'test',
      sourceItemId: `item-${randomBytes(4).toString('hex')}`,
      title: opts.title ?? 'Test lot',
      subtitle: 'Test subtitle',
      attributes: [],
      sourceUrl: 'https://example.test/item',
      startingBidCents: opts.startingBidCents ?? 1000,
      minIncrementCents: opts.minIncrementCents ?? 100,
      startsAt: new Date(base - 3_600_000),
      originalEndsAt,
      endsAt: originalEndsAt,
    },
  });

  const steps: LotStep[] = opts.steps ?? [
    ...(opts.bids ?? []).map((amountCents, i): LotStep => ({ kind: 'bid', bidder: i % bidders.length, amountCents })),
    ...(opts.close ? [{ kind: 'close' } as LotStep] : []),
  ];

  const bids: { id: string; seq: number; bidderId: string; amountCents: number; at: Date }[] = [];
  const entries = [];
  let at = base - 30 * 60_000;
  for (const step of steps) {
    at += 60_000;
    const when = new Date(at);
    const entry = await t.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM lots WHERE id = ${lot.id} FOR UPDATE`;
      const current = await tx.lot.findUniqueOrThrow({ where: { id: lot.id } });
      if (step.kind === 'bid') {
        const bidderId = bidders[step.bidder].user.id;
        const bid = await tx.bid.create({ data: { lotId: lot.id, seq: current.bidCount + 1, bidderId, amountCents: step.amountCents, createdAt: when } });
        await tx.lot.update({ where: { id: lot.id }, data: { currentBidCents: step.amountCents, leaderId: bidderId, bidCount: { increment: 1 } } });
        bids.push({ id: bid.id, seq: bid.seq, bidderId, amountCents: step.amountCents, at: when });
        return audit.append(tx, lot.id, 'BID', { bidId: bid.id, bidderId, amountCents: step.amountCents, at: when.toISOString() }, when);
      }
      if (step.kind === 'extend') {
        const endsAt = new Date(current.endsAt.getTime() + step.addedMs);
        const extendedMs = current.extendedMs + step.addedMs;
        await tx.lot.update({ where: { id: lot.id }, data: { endsAt, extendedMs } });
        return audit.append(tx, lot.id, 'EXTENSION', { endsAt: endsAt.toISOString(), extendedMs, addedMs: step.addedMs, at: when.toISOString() }, when);
      }
      if (step.kind === 'cancel') {
        await tx.lot.update({ where: { id: lot.id }, data: { cancelledAt: when } });
        return audit.append(tx, lot.id, 'CANCELLED', { at: when.toISOString() }, when);
      }
      const sold = current.leaderId != null;
      const closed = await audit.append(tx, lot.id, 'CLOSED', { outcome: sold ? 'SOLD' : 'UNSOLD', winnerId: current.leaderId, finalCents: current.currentBidCents, at: when.toISOString() }, when);
      await tx.lot.update({
        where: { id: lot.id },
        data: { closedAt: when, outcome: sold ? 'SOLD' : 'UNSOLD', winnerId: current.leaderId, finalCents: current.currentBidCents },
      });
      if (sold) {
        await tx.receipt.create({
          data: { code: randomBytes(12).toString('hex'), lotId: lot.id, winnerId: current.leaderId!, sellerId: current.sellerId, amountCents: current.currentBidCents!, bidCount: current.bidCount, chainHead: closed.hash, issuedAt: when },
        });
      }
      return closed;
    });
    entries.push(entry);
  }

  return { lotId: lot.id, seller, bidders, bids, entries };
}
export type LotFixture = Awaited<ReturnType<typeof createLotWithBids>>;
