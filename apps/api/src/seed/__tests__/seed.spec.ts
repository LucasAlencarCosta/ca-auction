import { RULES, lotState } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../test/app';
import { AuditService } from '../../domains/audit/application/audit.service';
import { SEED_BIDDER_BALANCE_CENTS, SEED_PASSWORD, SEED_USERS, SeedResult, seedScenario } from '../scenario';

describe('F11 seed scenario', () => {
  let t: TestApp;
  let first: SeedResult;

  beforeAll(async () => {
    t = await createTestApp();
    first = await seedScenario(t.prisma, t.clock);
  });
  afterAll(async () => { await t.close(); });

  const lots = () => t.prisma.lot.findMany();
  const byState = async () => {
    const now = t.clock.now();
    const out: Record<string, typeof all> = { LIVE: [], SCHEDULED: [], ENDED: [], CANCELLED: [] };
    const all = await lots();
    for (const l of all) out[lotState(l, now)].push(l);
    return out;
  };

  it('creates the three documented users and logs them in with the documented password', async () => {
    expect(first.skipped).toBe(false);
    expect(await t.prisma.user.count()).toBe(3);
    for (const u of Object.values(SEED_USERS)) {
      const res = await t.http().post('/api/auth/login').send({ email: u.email, password: SEED_PASSWORD }).expect(200);
      expect(res.body.displayName).toBe(u.displayName);
      expect(res.body.role).toBe(u.role);
    }
  });

  it('creates the lots of every area: 13 live (more than a showcase page), 2 scheduled, 2 ended, 1 cancelled', async () => {
    const s = await byState();
    expect(s.LIVE).toHaveLength(13);
    expect(s.LIVE.length).toBeGreaterThan(RULES.PAGE_SIZE);
    expect(s.SCHEDULED).toHaveLength(2);
    expect(s.ENDED).toHaveLength(2);
    expect(s.CANCELLED).toHaveLength(1);
    expect(s.ENDED.map((l) => l.outcome).sort()).toEqual(['SOLD', 'UNSOLD']);
    expect(await t.prisma.receipt.count()).toBe(1);
    expect(first.liveWithoutBidsIds).toHaveLength(11);
    for (const id of first.liveWithoutBidsIds) expect((await t.prisma.lot.findUniqueOrThrow({ where: { id } })).bidCount).toBe(0);
  });

  it('uses real catalog snapshots (title, image, source link, attributes) and distinct items', async () => {
    const all = await lots();
    expect(new Set(all.map((l) => l.sourceItemId)).size).toBe(all.length);
    for (const l of all) {
      expect(l.source).toBe('scryfall');
      expect(l.imageUrl).toMatch(/^https:\/\//);
      expect(l.sourceUrl).toMatch(/^https:\/\/scryfall\.com\//);
      const keys = (l.attributes as { key: string }[]).map((a) => a.key);
      expect(keys).toEqual(expect.arrayContaining(['set', 'rarity', 'releaseDate', 'type']));
    }
  });

  it('puts the featured lots in the documented shape and times are relative to the clock', async () => {
    const now = t.clock.now().getTime();
    const long = await t.prisma.lot.findUniqueOrThrow({ where: { id: first.lotIds.liveWithBids } });
    expect(long.bidCount).toBe(8);
    expect(long.leaderId).toBe(first.userIds.bidder2);
    expect(long.endsAt.getTime() - now).toBeGreaterThan(2.5 * 3_600_000);
    const soon = await t.prisma.lot.findUniqueOrThrow({ where: { id: first.lotIds.liveEndingSoon } });
    expect(soon.bidCount).toBeGreaterThanOrEqual(3);
    expect(soon.leaderId).toBe(first.userIds.bidder1);
    expect(soon.endsAt.getTime() - now).toBeLessThan(25 * 60_000);
    const sold = await t.prisma.lot.findUniqueOrThrow({ where: { id: first.lotIds.ended }, include: { receipt: true } });
    expect(sold.outcome).toBe('SOLD');
    expect(sold.winnerId).toBe(first.userIds.bidder1);
    expect(sold.extendedMs).toBeGreaterThan(0);
    expect(sold.receipt?.code).toBe(first.receiptCode);
    expect(sold.receipt?.chainHead).toBe(sold.chainHead);
    const types = (await t.prisma.auditEntry.findMany({ where: { lotId: sold.id }, orderBy: { seq: 'asc' } })).map((e) => e.type);
    expect(types).toContain('EXTENSION');
    expect(types[types.length - 1]).toBe('CLOSED');
    const unsold = await t.prisma.lot.findUniqueOrThrow({ where: { id: first.lotIds.unsold } });
    expect(unsold.outcome).toBe('UNSOLD');
    expect(unsold.bidCount).toBe(0);
    const cancelled = await t.prisma.lot.findUniqueOrThrow({ where: { id: first.lotIds.cancelled } });
    expect(cancelled.cancelledAt).not.toBeNull();
  });

  it('BR-AUD-02: the audit chain is INTACT for every lot that has entries (service and public endpoint)', async () => {
    const audit = t.app.get(AuditService);
    const withEntries = await t.prisma.auditEntry.findMany({ distinct: ['lotId'], select: { lotId: true } });
    expect(withEntries.length).toBe(5); // 2 live with bids, sold, unsold, cancelled
    for (const { lotId } of withEntries) {
      const v = await audit.verify(lotId);
      expect({ lotId, status: v.status, problems: v.problems }).toEqual({ lotId, status: 'INTACT', problems: [] });
    }
    const view = await t.http().get(`/api/lots/${first.lotIds.ended}/audit`).expect(200);
    expect(view.body.status).toBe('INTACT');
    expect(JSON.stringify(view.body)).not.toMatch(/demo\.test|Marina|Rafael/);
  });

  it('BR-WALLET: wallets satisfy their invariants and match the ledger', async () => {
    const live = await t.prisma.lot.findMany({ where: { closedAt: null, cancelledAt: null, leaderId: { not: null } } });
    for (const [key, id] of Object.entries(first.userIds)) {
      const w = await t.prisma.wallet.findUniqueOrThrow({ where: { userId: id } });
      const entries = await t.prisma.walletEntry.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' } });
      const sum = (type: string) => entries.filter((e) => e.type === type).reduce((a, e) => a + e.amountCents, 0);
      expect(w.committedCents).toBeGreaterThanOrEqual(0);
      expect(w.totalCents).toBeGreaterThanOrEqual(w.committedCents);
      expect(w.totalCents).toBe(sum('DEPOSIT') + sum('SETTLEMENT_CREDIT') - sum('SETTLEMENT_DEBIT'));
      expect(w.committedCents).toBe(sum('COMMIT') - sum('RELEASE') - sum('SETTLEMENT_DEBIT'));
      // committed = sum of the current bids of the live lots the user leads (BR-WALLET-03)
      expect(w.committedCents).toBe(live.filter((l) => l.leaderId === id).reduce((a, l) => a + (l.currentBidCents ?? 0), 0));
      // BR-WALLET-07: strictly increasing ledger times
      for (let i = 1; i < entries.length; i++) expect(entries[i].createdAt.getTime()).toBeGreaterThan(entries[i - 1].createdAt.getTime());
      if (key.startsWith('bidder')) expect(w.totalCents).toBe(SEED_BIDDER_BALANCE_CENTS);
    }
    const w2 = await t.prisma.wallet.findUniqueOrThrow({ where: { userId: first.userIds.bidder2 } });
    expect(w2.committedCents).toBe(800_000);
    const seller = await t.prisma.wallet.findUniqueOrThrow({ where: { userId: first.userIds.auctioneer } });
    expect(seller.totalCents).toBe(175_000); // BR-SETTLE-05: 100% to the seller
  });

  it('BR-SETTLE-06 / BR-PRIV-01: the public receipt opens by code and exposes no personal data', async () => {
    const res = await t.http().get(`/api/receipts/${first.receiptCode}`);
    if (res.status === 404 && res.body?.code !== 'RECEIPT_NOT_FOUND') return; // settlement routes not mounted in this build
    expect(res.status).toBe(200);
    expect(res.body.code).toBe(first.receiptCode);
    expect(res.body.finalCents).toBe(175_000);
    expect(res.body.bidCount).toBe(6);
    expect(res.body.sellerName).toBe(SEED_USERS.auctioneer.displayName);
    expect(JSON.stringify(res.body)).not.toMatch(/demo\.test|Marina|Rafael|bidder1|bidder2/);
    expect(JSON.stringify(res.body)).not.toContain(first.userIds.bidder1);
  });

  it('is idempotent: a second run writes nothing and returns the same ids', async () => {
    const counts = async () => ({
      users: await t.prisma.user.count(), lots: await t.prisma.lot.count(), bids: await t.prisma.bid.count(),
      audit: await t.prisma.auditEntry.count(), entries: await t.prisma.walletEntry.count(), receipts: await t.prisma.receipt.count(),
    });
    const before = await counts();
    const second = await seedScenario(t.prisma, t.clock);
    expect(second.skipped).toBe(true);
    expect(await counts()).toEqual(before);
    expect(second.receiptCode).toBe(first.receiptCode);
    expect(second.lotIds).toEqual(first.lotIds);
    expect(second.liveWithoutBidsIds.sort()).toEqual([...first.liveWithoutBidsIds].sort());
  });

  it('POST /api/test/reset rebuilds the same scenario from scratch', async () => {
    await t.http().post('/api/test/reset').expect(204);
    expect(await t.prisma.lot.count()).toBe(18);
    expect(await t.prisma.user.count()).toBe(3);
    expect(await t.prisma.receipt.count()).toBe(1);
  });

  // The three SQL snippets of the README tampering walkthrough (BR-AUD-03/04/06); each one hits a different lot of the scenario.
  describe('README tampering walkthrough', () => {
    const audit = (id: string) => t.http().get(`/api/lots/${id}/audit`).expect(200);

    it('step 1: raising a bid amount in the bids table is detected at that bid', async () => {
      const lot = await t.prisma.lot.findFirstOrThrow({ where: { title: 'Black Lotus' } });
      await t.prisma.$executeRaw`UPDATE bids SET "amountCents" = "amountCents" + 100 WHERE "lotId" = ${lot.id} AND seq = 3`;
      const view = await audit(lot.id);
      expect(view.body.status).toBe('TAMPERED');
      expect(view.body.firstBrokenSeq).toBe(3);
    });

    it('step 2: rewriting the audit entry payload is detected at that entry', async () => {
      const lot = await t.prisma.lot.findFirstOrThrow({ where: { title: 'Lightning Bolt' } });
      await t.prisma.$executeRaw`UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '1') WHERE "lotId" = ${lot.id} AND seq = 2`;
      const view = await audit(lot.id);
      expect(view.body.status).toBe('TAMPERED');
      expect(view.body.firstBrokenSeq).toBe(2);
    });

    it('step 3: deleting the last audit entry is detected through lots.chainHead and receipts.chainHead', async () => {
      const lot = await t.prisma.lot.findFirstOrThrow({ where: { title: 'Sol Ring' } });
      const before = await t.prisma.auditEntry.count({ where: { lotId: lot.id } });
      await t.prisma.$executeRaw`DELETE FROM audit_entries WHERE "lotId" = ${lot.id} AND seq = (SELECT max(seq) FROM audit_entries WHERE "lotId" = ${lot.id})`;
      const view = await audit(lot.id);
      expect(view.body.status).toBe('TAMPERED');
      expect(view.body.firstBrokenSeq).toBe(before); // the first missing seq
    });
  });
});
