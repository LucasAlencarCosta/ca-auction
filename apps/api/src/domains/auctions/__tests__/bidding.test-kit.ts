import { randomBytes } from 'crypto';
import type { PlaceBidResult } from '@leiloes/shared';
import type { TestApp } from '../../../../test/app';
import { fund, signup } from '../../../../test/helpers';

export type Bidder = Awaited<ReturnType<typeof signup>>;

/** Fixed reference instant used by the bidding specs (the clock is frozen on it, so time-based rules are exact). */
export const T0 = new Date('2030-01-01T12:00:00.000Z');
export const MIN = 60_000;

/** Freezes the server clock; `at` can be moved with `setNow` to simulate time passing. */
export function freezeClock(t: TestApp, at: Date = T0) {
  let now = at;
  const spy = jest.spyOn(t.clock, 'now').mockImplementation(() => new Date(now));
  return {
    setNow: (d: Date) => { now = d; },
    advance: (ms: number) => { now = new Date(now.getTime() + ms); },
    get now() { return now; },
    restore: () => spy.mockRestore(),
  };
}

export interface LotOverrides {
  startingBidCents?: number;
  minIncrementCents?: number;
  startsAt?: Date;
  endsAt?: Date;
  title?: string;
  cancelledAt?: Date;
  closedAt?: Date;
}

/** Creates a seller and a lot directly with prisma. Defaults: LIVE at T0, starting 100, increment 10, ends in 1 hour. */
export async function createLot(t: TestApp, over: LotOverrides = {}) {
  const seller = await signup(t, 'auctioneer');
  const endsAt = over.endsAt ?? new Date(T0.getTime() + 60 * MIN);
  const lot = await t.prisma.lot.create({
    data: {
      sellerId: seller.user.id,
      source: 'test',
      sourceItemId: `item-${randomBytes(4).toString('hex')}`,
      title: over.title ?? 'Test lot',
      subtitle: 'Test subtitle',
      attributes: [],
      sourceUrl: 'https://example.test/item',
      startingBidCents: over.startingBidCents ?? 100,
      minIncrementCents: over.minIncrementCents ?? 10,
      startsAt: over.startsAt ?? new Date(T0.getTime() - 60 * MIN),
      originalEndsAt: endsAt,
      endsAt,
      cancelledAt: over.cancelledAt ?? null,
      closedAt: over.closedAt ?? null,
    },
  });
  return { id: lot.id, seller, endsAt };
}

/** Signs up a bidder with `cents` of total balance. */
export async function createBidder(t: TestApp, cents: number): Promise<Bidder> {
  const b = await signup(t, 'bidder');
  await fund(t, b.user.id, cents);
  return b;
}

/** POST /lots/:id/bids as the given signed-in user. */
export const bidHttp = (b: Bidder, lotId: string, amountCents: unknown, idempotencyKey?: string) =>
  b.agent.post(`/api/lots/${lotId}/bids`).send({ amountCents, ...(idempotencyKey ? { idempotencyKey } : {}) });

export const wallet = async (t: TestApp, userId: string) => {
  const w = await t.prisma.wallet.findUniqueOrThrow({ where: { userId } });
  return { total: w.totalCents, committed: w.committedCents, available: w.totalCents - w.committedCents };
};

export type BidResult = PlaceBidResult;
