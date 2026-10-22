import type { TestApp } from '../../../../test/app';
import { createLotWithBids, CreateLotOptions } from '../../../../test/audit-fixtures';
import { fund, signup } from '../../../../test/helpers';
import { HOUR } from './lots-support';

export const SELLER_NAME = 'Seller Sam Auctioneer';
export const WINNER_NAME = 'Wendy Winner Secret';
export const LOSER_NAME = 'Larry Loser Private';

/** Seller plus two bidders with recognizable names (so privacy tests can look for them in JSON). */
export async function people(t: TestApp) {
  const seller = await signup(t, 'auctioneer', { displayName: SELLER_NAME });
  const loser = await signup(t, 'bidder', { displayName: LOSER_NAME });
  const winner = await signup(t, 'bidder', { displayName: WINNER_NAME });
  return { seller, bidders: [loser, winner] };
}
export type People = Awaited<ReturnType<typeof people>>;

/**
 * Creates a live lot (ends 1 h after the test clock) with bids, mirroring what the bidding engine leaves behind:
 * every bidder has funds and the CURRENT LEADER has the leading amount committed.
 */
export async function liveLot(t: TestApp, p: People, opts: CreateLotOptions = {}) {
  const fx = await createLotWithBids(t, { ...opts, reuse: { seller: p.seller, bidders: p.bidders } });
  for (const b of p.bidders) await fund(t, b.user.id, 100_000);
  const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
  if (lot.leaderId) await t.prisma.wallet.update({ where: { userId: lot.leaderId }, data: { committedCents: { increment: lot.currentBidCents! } } });
  return { ...fx, lot };
}

export const wallet = (t: TestApp, userId: string) => t.prisma.wallet.findUnique({ where: { userId } });
/** Moves the test clock just past the original end of a fixture lot. */
export const passEnd = (t: TestApp) => t.clock.advance(HOUR + 1000);
