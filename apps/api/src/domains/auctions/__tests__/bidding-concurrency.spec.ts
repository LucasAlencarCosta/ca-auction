import { createTestApp, TestApp } from '../../../../test/app';
import { AuditService } from '../../audit/application/audit.service';
import { BiddingService } from '../application/bidding/bidding.service';
import { bidHttp, createBidder, createLot, freezeClock, wallet } from './bidding.test-kit';

/** Simultaneous bids and wallet invariants (BR-BID-08, BR-WALLET-05/06). Clock frozen at T0: lots end in an hour. */
describe('bidding engine: concurrency, parallel real transactions (BR-QA-09)', () => {
  let t: TestApp;
  let bidding: BiddingService;
  beforeAll(async () => {
    t = await createTestApp();
    bidding = t.app.get(BiddingService);
  });
  afterAll(async () => { await t.close(); });
  let clock: ReturnType<typeof freezeClock>;
  beforeEach(() => { clock = freezeClock(t); });
  afterEach(() => { clock.restore(); });

  const attempt = (userId: string, lotId: string, amount: number) =>
    bidding.placeBid(userId, lotId, amount).then(
      (r) => ({ ok: true as const, r }),
      (e) => ({ ok: false as const, code: e.code as string, data: e.getResponse?.().data as Record<string, unknown> | undefined }),
    );

  it('two bidders at 120 at the same time: exactly one is accepted, the other is re-evaluated with the new minimum 130 (F06, BR-BID-08)', async () => {
    const lot = await createLot(t);
    const [a, b, c, d] = [await createBidder(t, 1000), await createBidder(t, 1000), await createBidder(t, 1000), await createBidder(t, 1000)];
    expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
    expect((await bidHttp(b, lot.id, 110)).status).toBe(201);

    const results = await Promise.all([bidHttp(c, lot.id, 120), bidHttp(d, lot.id, 120)]);
    const accepted = results.filter((r) => r.status === 201);
    const refused = results.filter((r) => r.status !== 201);
    expect(accepted).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0].body.code).toBe('BID_BELOW_MINIMUM');
    expect(refused[0].body.data).toEqual({ minNextBidCents: 130, currentBidCents: 120 });

    const winner = accepted[0].body.bid.seq;
    expect(winner).toBe(3);
    const row = await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } });
    expect([row.currentBidCents, row.bidCount]).toEqual([120, 3]);
    const winnerWallet = [c, d].filter((u) => u.user.id === row.leaderId);
    expect(winnerWallet).toHaveLength(1);
    const loser = [c, d].find((u) => u.user.id !== row.leaderId)!;
    expect(await wallet(t, winnerWallet[0].user.id)).toEqual({ total: 1000, committed: 120, available: 880 });
    expect(await wallet(t, loser.user.id)).toEqual({ total: 1000, committed: 0, available: 1000 });
    expect(await wallet(t, b.user.id)).toEqual({ total: 1000, committed: 0, available: 1000 });
    expect((await t.app.get(AuditService).verify(lot.id)).status).toBe('INTACT');
  });

  it('the same bidder bidding on two lots at once cannot exceed the available balance (BR-WALLET-05/06)', async () => {
    const [l1, l2] = [await createLot(t), await createLot(t)];
    const a = await createBidder(t, 150);
    const [r1, r2] = await Promise.all([attempt(a.user.id, l1.id, 100), attempt(a.user.id, l2.id, 100)]);
    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
    const failed = r1.ok ? r2 : r1;
    expect(failed).toMatchObject({ ok: false, code: 'BID_INSUFFICIENT_BALANCE', data: { availableCents: 50, missingCents: 50 } });
    expect(await wallet(t, a.user.id)).toEqual({ total: 150, committed: 100, available: 50 });
  });

  it('crossed bids on two lots (A leads lot 1, B leads lot 2, each outbids the other) never deadlock', async () => {
    const [l1, l2] = [await createLot(t), await createLot(t)];
    const [a, b] = [await createBidder(t, 10_000), await createBidder(t, 10_000)];
    expect((await attempt(a.user.id, l1.id, 100)).ok).toBe(true);
    expect((await attempt(b.user.id, l2.id, 100)).ok).toBe(true);
    for (let round = 0; round < 5; round++) {
      const base = 110 + round * 20;
      const rs = await Promise.all([attempt(b.user.id, l1.id, base), attempt(a.user.id, l2.id, base)]);
      expect(rs.every((r) => r.ok)).toBe(true);
      const rs2 = await Promise.all([attempt(a.user.id, l1.id, base + 10), attempt(b.user.id, l2.id, base + 10)]);
      expect(rs2.every((r) => r.ok)).toBe(true);
    }
    for (const u of [a, b]) {
      const w = await wallet(t, u.user.id);
      expect(w.committed).toBeLessThanOrEqual(w.total);
    }
  });

  it('wallet invariants after many random concurrent bids across two lots (BR-WALLET-06)', async () => {
    const lots = [await createLot(t), await createLot(t)];
    const bidders = [];
    for (let i = 0; i < 5; i++) bidders.push(await createBidder(t, 700)); // less than two high leading bids, so the balance rule is exercised too
    const totalFunds = 700;

    const attempts: Promise<{ ok: boolean; code?: string }>[] = [];
    for (let round = 0; round < 6; round++) {
      const batch: Promise<{ ok: boolean; code?: string }>[] = [];
      for (let i = 0; i < 14; i++) {
        const who = bidders[Math.floor(Math.random() * bidders.length)];
        const lot = lots[Math.floor(Math.random() * lots.length)];
        const amount = 100 + 10 * Math.floor(Math.random() * 41);
        batch.push(attempt(who.user.id, lot.id, amount));
      }
      attempts.push(...batch);
      await Promise.all(batch);
    }
    const results = await Promise.all(attempts);
    const accepted = results.filter((r) => r.ok).length;
    expect(accepted).toBeGreaterThanOrEqual(3);
    // every refusal is a business refusal (no deadlocks or unique violations leaked as 500s)
    const allowed = ['BID_BELOW_MINIMUM', 'BID_ALREADY_LEADING', 'BID_INSUFFICIENT_BALANCE'];
    expect(results.filter((r) => !r.ok && !allowed.includes(r.code!))).toEqual([]);

    const walletRows = await Promise.all(bidders.map((b) => wallet(t, b.user.id)));
    for (const w of walletRows) {
      expect(w.committed).toBeGreaterThanOrEqual(0);
      expect(w.committed).toBeLessThanOrEqual(w.total);
      expect(w.total).toBe(totalFunds);
      expect(w.available).toBeGreaterThanOrEqual(0);
    }
    // sum of committed == sum of the current leading bids, per bidder too
    const lotRows = await Promise.all(lots.map((l) => t.prisma.lot.findUniqueOrThrow({ where: { id: l.id } })));
    const leading = lotRows.reduce((s, l) => s + (l.currentBidCents ?? 0), 0);
    expect(walletRows.reduce((s, w) => s + w.committed, 0)).toBe(leading);
    for (const b of bidders) {
      const mine = lotRows.filter((l) => l.leaderId === b.user.id).reduce((s, l) => s + (l.currentBidCents ?? 0), 0);
      expect((await wallet(t, b.user.id)).committed).toBe(mine);
    }
    // each lot: consecutive seq, strictly increasing amounts, bidCount agrees, chain intact
    for (const l of lotRows) {
      const bids = await t.prisma.bid.findMany({ where: { lotId: l.id }, orderBy: { seq: 'asc' } });
      expect(bids.map((x) => x.seq)).toEqual(bids.map((_, i) => i + 1));
      expect(l.bidCount).toBe(bids.length);
      for (let i = 1; i < bids.length; i++) expect(bids[i].amountCents).toBeGreaterThanOrEqual(bids[i - 1].amountCents + 10);
      expect(bids.at(-1)?.amountCents ?? null).toBe(l.currentBidCents);
      expect((await t.app.get(AuditService).verify(l.id)).status).toBe('INTACT');
    }
    // ledger agrees with the wallet
    for (const b of bidders) {
      const entries = await t.prisma.walletEntry.findMany({ where: { userId: b.user.id } });
      const net = entries.reduce((s, e) => s + (e.type === 'COMMIT' ? e.amountCents : e.type === 'RELEASE' ? -e.amountCents : 0), 0);
      expect(net).toBe((await wallet(t, b.user.id)).committed);
    }
  });
  it('BR-PERF-01 / BR-PERF-06: public reads (room and audit) are served while a bid holds the lot row lock', async () => {
    const lot = await createLot(t);
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => { locked = resolve; });
    // a transaction that behaves like a bid in flight: it keeps the lot row locked (FOR UPDATE) until we let it go
    const bidInFlight = t.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM lots WHERE id = ${lot.id} FOR UPDATE`;
      locked();
      await held;
    }, { timeout: 20_000 });
    await lockTaken;
    try {
      const started = Date.now();
      const room = await t.http().get(`/api/lots/${lot.id}`).expect(200);
      const audit = await t.http().get(`/api/lots/${lot.id}/audit`).expect(200);
      expect(room.body.id).toBe(lot.id);
      expect(audit.body.lot.id).toBe(lot.id);
      expect(Date.now() - started).toBeLessThan(5_000); // no waiting for the lock
    } finally {
      release();
      await bidInFlight;
    }
  });
});
