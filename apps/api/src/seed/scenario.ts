import type { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { WalletEntryType, computeExtension, minAcceptableBid } from '@leiloes/shared';
import type { ClockService } from '../shared/clock.service';
import type { PrismaService } from '../shared/prisma.service';
import { RbacService } from '../domains/auth/application/rbac.service';
import { AuditService } from '../domains/audit/application/audit.service';
import { LotsReadService } from '../domains/auctions/application/lots-read.service';
import { generateReceiptCode } from '../domains/auctions/application/settlement/receipt-code';
import { nextEntryTime } from '../domains/payments/domain/wallet';
import { toCatalogItem } from '../domains/catalog/infrastructure/scryfall.normalizer';
import type { ScryfallCard } from '../domains/catalog/domain/catalog.types';
import cardsJson from './cards.json';

/** Documented demo credentials (README). Reused by the E2E suite. */
export const SEED_PASSWORD = 'Demo@12345';
export const SEED_USERS = {
  auctioneer: { email: 'auctioneer@demo.test', displayName: 'Vintage Gallery', role: 'auctioneer' },
  bidder1: { email: 'bidder1@demo.test', displayName: 'Marina Costa', role: 'bidder' },
  bidder2: { email: 'bidder2@demo.test', displayName: 'Rafael Lima', role: 'bidder' },
} as const;
export type SeedUserKey = keyof typeof SEED_USERS;

/** Total balance (R$ 20,000.00) each bidder holds once the scenario is built. */
export const SEED_BIDDER_BALANCE_CENTS = 2_000_000;

/** Lots of the scenario, by key (see the README for the story of each one). */
export const SEED_LOT_KEYS = [
  'liveWithBids', // ends in ~3 h, 8 bids, bidder2 leads
  'liveEndingSoon', // ends in ~20 min, 4 bids, bidder1 leads
  'ended', // SOLD to bidder1, with extensions and a receipt
  'unsold', // ENDED without bids
  'cancelled', // CANCELLED without bids
  'scheduledSoon', // starts in 1 h
  'scheduledTomorrow', // starts in 1 day
] as const;
export type SeedLotKey = (typeof SEED_LOT_KEYS)[number];

export interface SeedResult {
  /** True when the database already had the scenario (nothing was written). */
  skipped: boolean;
  userIds: Record<SeedUserKey, string>;
  lotIds: Record<SeedLotKey, string>;
  /** Ids of the lots that are LIVE and have no bids. */
  liveWithoutBidsIds: string[];
  /** Public receipt code of the SOLD lot (random, so it differs per run). */
  receiptCode: string;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const CARDS = cardsJson as unknown as ScryfallCard[];
function snapshot(name: string) {
  const card = CARDS.find((c) => c.name === name);
  const item = toCatalogItem(card);
  if (!item) throw new Error(`seed/cards.json has no valid card named "${name}"`);
  return item;
}

/** Live lots without bids: card, hours since the start, time until the end, starting bid, minimum increment. */
const LIVE_WITHOUT_BIDS: [string, number, number, number, number][] = [
  ['Ancestral Recall', 1, 45 * MIN, 350_000, 25_000],
  ['Time Walk', 2, 90 * MIN, 300_000, 20_000],
  ['Mox Sapphire', 3, 2 * HOUR, 280_000, 20_000],
  ['Mox Jet', 4, 4 * HOUR, 250_000, 10_000],
  ['Counterspell', 1, 6 * HOUR, 5_000, 500],
  ['Serra Angel', 6, 9 * HOUR, 8_000, 500],
  ['Shivan Dragon', 2, 14 * HOUR, 12_000, 1_000],
  ['Wrath of God', 5, 20 * HOUR, 30_000, 2_500],
  ['Jace, the Mind Sculptor', 8, 30 * HOUR, 90_000, 5_000],
  ['Tarmogoyf', 12, 2 * DAY, 45_000, 2_500],
  ['Llanowar Elves', 1, 3 * DAY, 2_500, 250],
];

type Entry = { userId: string; type: WalletEntryType; amountCents: number; lotId: string | null; lotTitle: string | null; createdAt: Date; idempotencyKey: string | null };

/** In-memory mirror of one lot while the story is replayed. */
interface LotState {
  id: string;
  title: string;
  sellerId: string;
  startingBidCents: number;
  minIncrementCents: number;
  endsAt: Date;
  extendedMs: number;
  currentBidCents: number | null;
  leaderId: string | null;
  bidCount: number;
}

/**
 * Demo/test scenario (F11): 1 auctioneer, 2 bidders with R$ 20,000.00 each, and 18 lots built from real Scryfall cards
 * (seed/cards.json): 13 LIVE (one with 8 bids ending in ~3 h, one with 4 bids ending in ~20 min, 11 without bids),
 * 2 SCHEDULED, 1 ENDED and SOLD with a receipt, 1 ENDED without bids, 1 CANCELLED.
 * Every time is relative to `clock.now()`.
 *
 * The data is written straight through prisma + AuditService.append (no Nest app, no HTTP), replaying each lot's story
 * in time order exactly like the bidding/settlement engines do (same wallet movements, same HMAC chain), in ONE transaction.
 * The audit chain, lots.chainHead, bidCount, receipts.chainHead and the wallets are therefore consistent and INTACT.
 * It is signed with AUDIT_SECRET: seeding with one secret and running with another makes every seeded lot TAMPERED.
 * Idempotent: when the demo auctioneer already exists nothing is written. Used by /api/test/reset, `npm run db:seed`
 * and SEED_ON_BOOT=1.
 */
export async function seedScenario(prisma: PrismaClient, clock: ClockService): Promise<SeedResult> {
  const existing = await prisma.user.findUnique({ where: { email: SEED_USERS.auctioneer.email }, select: { id: true } });
  if (existing) return alreadySeeded(prisma);

  const db = prisma as unknown as PrismaService;
  await new RbacService(db).ensureBaseData();
  const roles = new Map((await prisma.role.findMany()).map((r) => [r.name, r.id]));
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10); // hashed once, shared by the three demo users
  const audit = new AuditService(db, clock, new LotsReadService(db, clock));
  const now = clock.now().getTime();
  const at = (offsetMs: number) => new Date(now + offsetMs);

  return prisma.$transaction(
    async (tx) => {
      // ---------------------------------------------------------------- users
      const userIds = {} as Record<SeedUserKey, string>;
      for (const key of Object.keys(SEED_USERS) as SeedUserKey[]) {
        const u = SEED_USERS[key];
        const roleId = roles.get(u.role);
        if (!roleId) throw new Error(`Role "${u.role}" is missing`);
        const user = await tx.user.create({
          data: { email: u.email, displayName: u.displayName, passwordHash, roleId, createdAt: at(-3 * DAY), wallet: { create: {} } },
        });
        userIds[key] = user.id;
      }
      const { auctioneer, bidder1, bidder2 } = userIds;

      // ---------------------------------------------------------------- wallet ledger (replayed in memory, written at the end)
      const ledger: Entry[] = [];
      const wallets = new Map<string, { total: number; committed: number }>(Object.values(userIds).map((id) => [id, { total: 0, committed: 0 }]));
      const lastEntryAt = new Map<string, Date>();
      const addEntry = (userId: string, type: WalletEntryType, amountCents: number, when: Date, lot: LotState | null, idempotencyKey: string | null = null) => {
        const w = wallets.get(userId)!;
        if (type === 'DEPOSIT') w.total += amountCents;
        else if (type === 'COMMIT') w.committed += amountCents;
        else if (type === 'RELEASE') w.committed -= amountCents;
        else if (type === 'SETTLEMENT_DEBIT') { w.committed -= amountCents; w.total -= amountCents; }
        else if (type === 'SETTLEMENT_CREDIT') w.total += amountCents;
        if (w.committed < 0 || w.committed > w.total) throw new Error(`Seed would break the wallet invariants of ${userId} (${type})`);
        const createdAt = nextEntryTime(when, lastEntryAt.get(userId) ?? null); // BR-WALLET-07: strictly increasing per user
        lastEntryAt.set(userId, createdAt);
        ledger.push({ userId, type, amountCents, lotId: lot?.id ?? null, lotTitle: lot?.title ?? null, createdAt, idempotencyKey });
      };

      // ---------------------------------------------------------------- lots
      const createLot = async (a: {
        card: string; startsAt: Date; endsAt: Date; startingBidCents: number; minIncrementCents: number; description?: string;
      }): Promise<LotState> => {
        const item = snapshot(a.card);
        const lot = await tx.lot.create({
          data: {
            sellerId: auctioneer,
            source: item.source,
            sourceItemId: item.sourceId,
            title: item.title,
            subtitle: item.subtitle,
            imageUrl: item.imageUrl,
            attributes: item.attributes as unknown as Prisma.InputJsonValue,
            sourceUrl: item.sourceUrl,
            description: a.description ?? null,
            startingBidCents: a.startingBidCents,
            minIncrementCents: a.minIncrementCents,
            startsAt: a.startsAt,
            originalEndsAt: a.endsAt,
            endsAt: a.endsAt,
            createdAt: new Date(Math.min(a.startsAt.getTime(), now) - 2 * HOUR),
          },
        });
        const s: LotState = {
          id: lot.id, title: lot.title, sellerId: auctioneer, startingBidCents: a.startingBidCents, minIncrementCents: a.minIncrementCents,
          endsAt: a.endsAt, extendedMs: 0, currentBidCents: null, leaderId: null, bidCount: 0,
        };
        return s;
      };

      const liveWithBids = await createLot({
        card: 'Black Lotus', startsAt: at(-5 * HOUR), endsAt: at(3 * HOUR), startingBidCents: 500_000, minIncrementCents: 25_000,
        description: 'The centerpiece of the evening. A long auction with plenty of time to place a bid.',
      });
      const endingSoon = await createLot({
        card: 'Lightning Bolt', startsAt: at(-2 * HOUR), endsAt: at(20 * MIN), startingBidCents: 10_000, minIncrementCents: 1_000,
        description: 'Closing soon: place a bid in the last two minutes to watch the anti-sniping extension.',
      });
      const liveWithoutBids: LotState[] = [];
      for (const [card, startedHoursAgo, endsIn, startingBidCents, minIncrementCents] of LIVE_WITHOUT_BIDS) {
        liveWithoutBids.push(await createLot({ card, startsAt: at(-startedHoursAgo * HOUR), endsAt: at(endsIn), startingBidCents, minIncrementCents }));
      }
      const scheduledSoon = await createLot({
        card: 'Snapcaster Mage', startsAt: at(HOUR), endsAt: at(5 * HOUR), startingBidCents: 40_000, minIncrementCents: 2_500,
        description: 'Opens in one hour: watch it open on its own.',
      });
      const scheduledTomorrow = await createLot({
        card: 'Birds of Paradise', startsAt: at(DAY), endsAt: at(DAY + 6 * HOUR), startingBidCents: 15_000, minIncrementCents: 1_000,
      });
      const endedEnd = at(-3 * HOUR);
      const ended = await createLot({
        card: 'Sol Ring', startsAt: at(-30 * HOUR), endsAt: endedEnd, startingBidCents: 100_000, minIncrementCents: 10_000,
        description: 'Sold at the end of an extended auction: see its receipt and audit trail.',
      });
      const unsold = await createLot({ card: 'Swords to Plowshares', startsAt: at(-50 * HOUR), endsAt: at(-26 * HOUR), startingBidCents: 20_000, minIncrementCents: 1_000 });
      const cancelled = await createLot({ card: 'Demonic Tutor', startsAt: at(5 * HOUR), endsAt: at(9 * HOUR), startingBidCents: 60_000, minIncrementCents: 5_000 });

      // ---------------------------------------------------------------- the story, as time-ordered events
      type Ev = { when: Date; run: () => Promise<void> };
      const events: Ev[] = [];
      let receiptCode = '';

      const bid = (lot: LotState, bidderId: string, amountCents: number, when: Date) =>
        events.push({
          when,
          run: async () => {
            // The same checks the bidding engine makes (BR-BID-01..04), so a broken story fails loudly.
            if (when.getTime() >= lot.endsAt.getTime()) throw new Error(`Seed bid after the end of "${lot.title}"`);
            if (lot.leaderId === bidderId) throw new Error(`Seed bid by the current leader of "${lot.title}"`);
            if (amountCents < minAcceptableBid(lot)) throw new Error(`Seed bid below the minimum on "${lot.title}"`);
            const previousLeaderId = lot.leaderId;
            const previousCents = lot.currentBidCents;
            // wallet movements in the engine's order (ascending userId after the lot lock)
            if (previousLeaderId && previousLeaderId < bidderId) {
              addEntry(previousLeaderId, 'RELEASE', previousCents!, when, lot);
              addEntry(bidderId, 'COMMIT', amountCents, when, lot);
            } else {
              addEntry(bidderId, 'COMMIT', amountCents, when, lot);
              if (previousLeaderId) addEntry(previousLeaderId, 'RELEASE', previousCents!, when, lot);
            }
            const row = await tx.bid.create({ data: { lotId: lot.id, seq: lot.bidCount + 1, bidderId, amountCents, createdAt: when } });
            const ext = computeExtension(lot.endsAt, when, lot.extendedMs); // BR-TIME-01/02
            lot.currentBidCents = amountCents;
            lot.leaderId = bidderId;
            lot.bidCount = row.seq;
            await tx.lot.update({
              where: { id: lot.id },
              data: { currentBidCents: amountCents, leaderId: bidderId, bidCount: row.seq, ...(ext.addedMs > 0 ? { endsAt: ext.endsAt, extendedMs: ext.extendedMs } : {}) },
            });
            await audit.append(tx, lot.id, 'BID', { bidId: row.id, bidderId, amountCents, at: when.toISOString() }, when);
            if (ext.addedMs > 0) {
              lot.endsAt = ext.endsAt;
              lot.extendedMs = ext.extendedMs;
              await audit.append(tx, lot.id, 'EXTENSION', { endsAt: ext.endsAt.toISOString(), extendedMs: ext.extendedMs, addedMs: ext.addedMs, at: when.toISOString() }, when);
            }
          },
        });

      /** Settlement as the settlement service does it (BR-SETTLE-01..06), at the lot's current end. */
      const close = (lot: LotState, when: Date) => {
        events.push({
          when,
          run: async () => {
            if (lot.endsAt.getTime() !== when.getTime()) throw new Error(`Seed closes "${lot.title}" at a time that is not its final end`);
            if (lot.leaderId == null || lot.currentBidCents == null) {
              await audit.append(tx, lot.id, 'CLOSED', { outcome: 'UNSOLD', winnerId: null, finalCents: null, at: when.toISOString() }, when);
              await tx.lot.update({ where: { id: lot.id }, data: { outcome: 'UNSOLD', winnerId: null, finalCents: null, closedAt: when } });
              return;
            }
            const winnerId = lot.leaderId;
            const finalCents = lot.currentBidCents;
            addEntry(winnerId, 'SETTLEMENT_DEBIT', finalCents, when, lot);
            addEntry(lot.sellerId, 'SETTLEMENT_CREDIT', finalCents, when, lot);
            const closed = await audit.append(tx, lot.id, 'CLOSED', { outcome: 'SOLD', winnerId, finalCents, at: when.toISOString() }, when);
            await tx.lot.update({ where: { id: lot.id }, data: { outcome: 'SOLD', winnerId, finalCents, closedAt: when } });
            receiptCode = generateReceiptCode();
            await tx.receipt.create({
              data: { code: receiptCode, lotId: lot.id, winnerId, sellerId: lot.sellerId, amountCents: finalCents, bidCount: lot.bidCount, chainHead: closed.hash, issuedAt: when },
            });
          },
        });
      };

      // Lot (a): 8 bids alternating, bidder2 leads at R$ 8,000.00; ends in ~3 h.
      [500_000, 525_000, 550_000, 600_000, 650_000, 700_000, 750_000, 800_000].forEach((cents, i) =>
        bid(liveWithBids, i % 2 === 0 ? bidder1 : bidder2, cents, at([-285, -250, -200, -160, -110, -70, -35, -12][i] * MIN)),
      );
      // Lot (b): 4 bids, bidder1 leads at R$ 150.00; ends in ~20 min.
      [10_000, 11_000, 13_000, 15_000].forEach((cents, i) => bid(endingSoon, i % 2 === 0 ? bidder2 : bidder1, cents, at([-90, -55, -30, -8][i] * MIN)));
      // Lot (e): bids, two anti-sniping extensions, sold to bidder1 at R$ 1,750.00.
      bid(ended, bidder2, 100_000, at(-20 * HOUR));
      bid(ended, bidder1, 110_000, at(-12 * HOUR));
      bid(ended, bidder2, 125_000, at(-5 * HOUR));
      bid(ended, bidder1, 150_000, new Date(endedEnd.getTime() - 100_000)); // 1m40 left: +2 min
      bid(ended, bidder2, 160_000, new Date(endedEnd.getTime() + 30_000)); // 1m30 left: +2 min
      bid(ended, bidder1, 175_000, new Date(endedEnd.getTime() + 3 * MIN)); // 1m left: +2 min
      // Closings and the cancellation.
      close(ended, new Date(endedEnd.getTime() + 6 * MIN)); // original end + 3 extensions of 2 min
      close(unsold, unsold.endsAt);
      events.push({
        when: at(-HOUR),
        run: async () => {
          const when = at(-HOUR);
          await tx.lot.update({ where: { id: cancelled.id }, data: { cancelledAt: when } });
          await audit.append(tx, cancelled.id, 'CANCELLED', { at: when.toISOString() }, when);
        },
      });

      // Deposits: both bidders end the scenario with exactly R$ 20,000.00 in total (the sale to bidder1 is debited).
      const soldCents = 175_000;
      addEntry(bidder1, 'DEPOSIT', 1_000_000, at(-70 * HOUR), null, 'seed-deposit-1');
      addEntry(bidder1, 'DEPOSIT', 1_000_000 + soldCents, at(-69 * HOUR), null, 'seed-deposit-2');
      addEntry(bidder2, 'DEPOSIT', SEED_BIDDER_BALANCE_CENTS, at(-70 * HOUR), null, 'seed-deposit-1');

      events.sort((x, y) => x.when.getTime() - y.when.getTime());
      for (const ev of events) await ev.run();

      // ---------------------------------------------------------------- persist the ledger and the wallets
      await tx.walletEntry.createMany({ data: ledger });
      for (const [userId, w] of wallets) await tx.wallet.update({ where: { userId }, data: { totalCents: w.total, committedCents: w.committed } });
      for (const id of [bidder1, bidder2]) {
        if (wallets.get(id)!.total !== SEED_BIDDER_BALANCE_CENTS) throw new Error('Seed bidder balance drifted from the documented amount');
      }
      if (!receiptCode) throw new Error('Seed did not issue the receipt');

      const lotIds: Record<SeedLotKey, string> = {
        liveWithBids: liveWithBids.id,
        liveEndingSoon: endingSoon.id,
        ended: ended.id,
        unsold: unsold.id,
        cancelled: cancelled.id,
        scheduledSoon: scheduledSoon.id,
        scheduledTomorrow: scheduledTomorrow.id,
      };
      return { skipped: false, userIds, lotIds, liveWithoutBidsIds: liveWithoutBids.map((l) => l.id), receiptCode };
    },
    { timeout: 60_000, maxWait: 20_000 },
  );
}

/** Reads the identifiers back when the scenario already exists (second run). */
async function alreadySeeded(prisma: PrismaClient): Promise<SeedResult> {
  const users = await prisma.user.findMany({ where: { email: { in: Object.values(SEED_USERS).map((u) => u.email) } }, select: { id: true, email: true } });
  const userIds = {} as Record<SeedUserKey, string>;
  for (const key of Object.keys(SEED_USERS) as SeedUserKey[]) userIds[key] = users.find((u) => u.email === SEED_USERS[key].email)?.id ?? '';
  const receipt = await prisma.receipt.findFirst({ where: { sellerId: userIds.auctioneer }, orderBy: { issuedAt: 'desc' } });
  const lotByCard = async (name: string) => (await prisma.lot.findFirst({ where: { sellerId: userIds.auctioneer, title: name }, select: { id: true } }))?.id ?? '';
  const lotIds: Record<SeedLotKey, string> = {
    liveWithBids: await lotByCard('Black Lotus'),
    liveEndingSoon: await lotByCard('Lightning Bolt'),
    ended: await lotByCard('Sol Ring'),
    unsold: await lotByCard('Swords to Plowshares'),
    cancelled: await lotByCard('Demonic Tutor'),
    scheduledSoon: await lotByCard('Snapcaster Mage'),
    scheduledTomorrow: await lotByCard('Birds of Paradise'),
  };
  const liveWithoutBidsIds = await Promise.all(LIVE_WITHOUT_BIDS.map(([name]) => lotByCard(name)));
  return { skipped: true, userIds, lotIds, liveWithoutBidsIds, receiptCode: receipt?.code ?? '' };
}
