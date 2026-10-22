import { RULES } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { fund, signup } from '../../../../test/helpers';
import { PaymentsService } from '../application/payments.service';
import { RealtimeService } from '../../realtime/application/realtime.service';

describe('payments domain: wallet and ledger (F02)', () => {
  let t: TestApp;
  let payments: PaymentsService;
  const tx = <R>(fn: (tx: any) => Promise<R>) => t.prisma.$transaction(fn);
  const get = (userId: string) => payments.getWallet(userId);
  const lot = (n: number | string) => ({ id: `lot-${n}`, title: `Lot ${n}` });

  beforeAll(async () => { t = await createTestApp(); payments = t.app.get(PaymentsService); });
  afterAll(async () => { await t.close(); });

  describe('deposit', () => {
    it('BR-WALLET-02: deposits 500 and returns 500/0/500', async () => {
      const { agent } = await signup(t);
      const r = await agent.post('/api/wallet/deposit').send({ amountCents: 500 }).expect(200);
      expect(r.body).toEqual({ totalCents: 500, committedCents: 0, availableCents: 500 });
      const g = await agent.get('/api/wallet').expect(200);
      expect(g.body).toEqual({ totalCents: 500, committedCents: 0, availableCents: 500 });
    });

    it('creates a zeroed wallet on first read', async () => {
      const { agent, user } = await signup(t);
      await t.prisma.wallet.deleteMany({ where: { userId: user.id } });
      const g = await agent.get('/api/wallet').expect(200);
      expect(g.body).toEqual({ totalCents: 0, committedCents: 0, availableCents: 0 });
    });

    it.each([[0], [-100], [10.5], [100.123], ['12'], [RULES.MAX_DEPOSIT_CENTS + 1]])('rejects invalid amount %p at the route', async (amountCents) => {
      const { agent, user } = await signup(t);
      const r = await agent.post('/api/wallet/deposit').send({ amountCents });
      expect(r.status).toBe(400);
      expect(r.body.code).toBe('VALIDATION_FAILED');
      expect(await get(user.id)).toEqual({ totalCents: 0, committedCents: 0, availableCents: 0 });
    });

    it('accepts the exact cap', async () => {
      const { agent } = await signup(t);
      const r = await agent.post('/api/wallet/deposit').send({ amountCents: RULES.MAX_DEPOSIT_CENTS }).expect(200);
      expect(r.body.totalCents).toBe(RULES.MAX_DEPOSIT_CENTS);
    });

    it('service rejects out-of-rule amounts with DEPOSIT_INVALID_AMOUNT', async () => {
      const { user } = await signup(t);
      for (const v of [0, -1, 1.5, RULES.MAX_DEPOSIT_CENTS + 1]) {
        await expect(payments.deposit(user.id, v)).rejects.toMatchObject({ response: { code: 'DEPOSIT_INVALID_AMOUNT' } });
      }
    });

    it('idempotency: repeating the key does not credit again', async () => {
      const { agent, user } = await signup(t);
      const key = 'deposit-key-1';
      const a = await agent.post('/api/wallet/deposit').send({ amountCents: 300, idempotencyKey: key }).expect(200);
      const b = await agent.post('/api/wallet/deposit').send({ amountCents: 300, idempotencyKey: key }).expect(200);
      expect(a.body.totalCents).toBe(300);
      expect(b.body).toEqual(a.body);
      expect((await get(user.id)).totalCents).toBe(300);
      expect(await t.prisma.walletEntry.count({ where: { userId: user.id, type: 'DEPOSIT' } })).toBe(1);
      await agent.post('/api/wallet/deposit').send({ amountCents: 100, idempotencyKey: 'deposit-key-2' }).expect(200);
      expect((await get(user.id)).totalCents).toBe(400);
    });

    it('idempotency: simultaneous requests with the same key credit once and emit once', async () => {
      const { user } = await signup(t);
      const spy = jest.spyOn(t.app.get(RealtimeService), 'emitToUser');
      const results = await Promise.all(Array.from({ length: 5 }, () => payments.deposit(user.id, 200, 'simultaneous-key')));
      expect((await get(user.id)).totalCents).toBe(200);
      for (const r of results) expect(r.totalCents).toBe(200);
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    });

    it('the same key for different users is independent', async () => {
      const a = await signup(t);
      const b = await signup(t);
      await payments.deposit(a.user.id, 100, 'shared-key-1');
      await payments.deposit(b.user.id, 100, 'shared-key-1');
      expect((await get(b.user.id)).totalCents).toBe(100);
    });

    it('emits wallet:updated to the user room', async () => {
      const { user } = await signup(t);
      const spy = jest.spyOn(t.app.get(RealtimeService), 'emitToUser');
      await payments.deposit(user.id, 700);
      expect(spy).toHaveBeenCalledWith(user.id, 'wallet:updated', { totalCents: 700, committedCents: 0, availableCents: 700 });
      spy.mockRestore();
    });

    it('a repeated key does not emit', async () => {
      const { user } = await signup(t);
      await payments.deposit(user.id, 100, 'emit-key-0001');
      const spy = jest.spyOn(t.app.get(RealtimeService), 'emitToUser');
      await payments.deposit(user.id, 100, 'emit-key-0001');
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  describe('atomic operations', () => {
    it('acceptance flow: deposit 500, commit 200, release, commit, settle 200', async () => {
      const { user: bidder } = await signup(t);
      const { user: seller } = await signup(t, 'auctioneer');
      await payments.deposit(bidder.id, 500);
      expect(await get(bidder.id)).toEqual({ totalCents: 500, committedCents: 0, availableCents: 500 });

      await tx((x) => payments.commit(x, bidder.id, 200, lot(1)));
      expect(await get(bidder.id)).toEqual({ totalCents: 500, committedCents: 200, availableCents: 300 });

      await tx((x) => payments.release(x, bidder.id, 200, lot(1)));
      expect(await get(bidder.id)).toEqual({ totalCents: 500, committedCents: 0, availableCents: 500 });

      await tx((x) => payments.commit(x, bidder.id, 200, lot(1)));
      await tx((x) => payments.settle(x, { winnerId: bidder.id, sellerId: seller.id, cents: 200, lot: lot(1) }));
      expect(await get(bidder.id)).toEqual({ totalCents: 300, committedCents: 0, availableCents: 300 });
      expect(await get(seller.id)).toEqual({ totalCents: 200, committedCents: 0, availableCents: 200 });
    });

    it('BR-WALLET-05: commit above available throws BID_INSUFFICIENT_BALANCE with data and no effect', async () => {
      const { user } = await signup(t);
      await payments.deposit(user.id, 500);
      await tx((x) => payments.commit(x, user.id, 200, lot('a')));
      const err = await tx((x) => payments.commit(x, user.id, 301, lot('b'))).catch((e) => e);
      expect(err.getStatus()).toBe(409);
      expect(err.getResponse()).toMatchObject({ code: 'BID_INSUFFICIENT_BALANCE', data: { availableCents: 300, missingCents: 1 } });
      expect(await get(user.id)).toEqual({ totalCents: 500, committedCents: 200, availableCents: 300 });
      await tx((x) => payments.commit(x, user.id, 300, lot('b'))); // exactly the available amount fits
      expect((await get(user.id)).availableCents).toBe(0);
    });

    it('commit without an existing wallet fails for balance and leaves no ledger entry', async () => {
      const { user } = await signup(t);
      await t.prisma.wallet.deleteMany({ where: { userId: user.id } });
      const err = await tx((x) => payments.commit(x, user.id, 10, lot('x'))).catch((e) => e);
      expect(err.getResponse()).toMatchObject({ code: 'BID_INSUFFICIENT_BALANCE', data: { availableCents: 0, missingCents: 10 } });
      expect(await t.prisma.walletEntry.count({ where: { userId: user.id } })).toBe(0);
    });

    it('commit, release and settle do not emit (callers emit after their transaction)', async () => {
      const { user: bidder } = await signup(t);
      const { user: seller } = await signup(t, 'auctioneer');
      await fund(t, bidder.id, 500);
      const spy = jest.spyOn(t.app.get(RealtimeService), 'emitToUser');
      await tx((x) => payments.commit(x, bidder.id, 100, lot('e')));
      await tx((x) => payments.release(x, bidder.id, 100, lot('e')));
      await tx((x) => payments.commit(x, bidder.id, 100, lot('e')));
      await tx((x) => payments.settle(x, { winnerId: bidder.id, sellerId: seller.id, cents: 100, lot: lot('e') }));
      expect(spy).not.toHaveBeenCalled();
      await payments.emitWallet(bidder.id);
      expect(spy).toHaveBeenCalledWith(bidder.id, 'wallet:updated', { totalCents: 400, committedCents: 0, availableCents: 400 });
      spy.mockRestore();
    });

    it('rollback of the transaction undoes balances and ledger', async () => {
      const { user } = await signup(t);
      await payments.deposit(user.id, 500);
      await tx(async (x) => { await payments.commit(x, user.id, 100, lot('r')); throw new Error('boom'); }).catch(() => undefined);
      expect(await get(user.id)).toEqual({ totalCents: 500, committedCents: 0, availableCents: 500 });
      expect(await t.prisma.walletEntry.count({ where: { userId: user.id, type: 'COMMIT' } })).toBe(0);
    });

    it('settle creates the seller wallet when missing', async () => {
      const { user: bidder } = await signup(t);
      const { user: seller } = await signup(t, 'auctioneer');
      await t.prisma.wallet.deleteMany({ where: { userId: seller.id } });
      await payments.deposit(bidder.id, 100);
      await tx((x) => payments.commit(x, bidder.id, 100, lot('s')));
      await tx((x) => payments.settle(x, { winnerId: bidder.id, sellerId: seller.id, cents: 100, lot: lot('s') }));
      expect((await get(seller.id)).totalCents).toBe(100);
    });

    it('the database constraint is the last barrier (wallet_non_negative)', async () => {
      const { user } = await signup(t);
      await fund(t, user.id, 100);
      await expect(tx((x) => payments.release(x, user.id, 50, lot('c')))).rejects.toThrow(/wallet_non_negative/);
      expect(await get(user.id)).toEqual({ totalCents: 100, committedCents: 0, availableCents: 100 });
    });

    it('BR-WALLET-06: 10 simultaneous commits never make available negative', async () => {
      const { user } = await signup(t);
      await fund(t, user.id, 450);
      const res = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => tx((x) => payments.commit(x, user.id, 100, lot(`c${i}`)))));
      const bad = res.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(4);
      expect(bad).toHaveLength(6);
      for (const b of bad) expect(b.reason.getResponse()).toMatchObject({ code: 'BID_INSUFFICIENT_BALANCE' });
      const w = await get(user.id);
      expect(w).toEqual({ totalCents: 450, committedCents: 400, availableCents: 50 });
      expect(w.committedCents).toBeLessThanOrEqual(w.totalCents);
      expect(await t.prisma.walletEntry.count({ where: { userId: user.id, type: 'COMMIT' } })).toBe(4);
    });

    it('crossed simultaneous settles (lock order) do not deadlock and conserve the total', async () => {
      const { user: a } = await signup(t);
      const { user: b } = await signup(t);
      await fund(t, a.id, 1000); await fund(t, b.id, 1000);
      await tx((x) => payments.commit(x, a.id, 100, lot('l1')));
      await tx((x) => payments.commit(x, b.id, 100, lot('l2')));
      await Promise.all([
        tx((x) => payments.settle(x, { winnerId: a.id, sellerId: b.id, cents: 100, lot: lot('l1') })),
        tx((x) => payments.settle(x, { winnerId: b.id, sellerId: a.id, cents: 100, lot: lot('l2') })),
      ]);
      const [wa, wb] = [await get(a.id), await get(b.id)];
      expect(wa.totalCents + wb.totalCents).toBe(2000);
      expect(wa.committedCents).toBe(0);
      expect(wb.committedCents).toBe(0);
    });
  });

  describe('ledger', () => {
    it('BR-WALLET-07: lists entries newest first with type, amount and lot title', async () => {
      const { agent, user: bidder } = await signup(t);
      const { user: seller } = await signup(t, 'auctioneer');
      await payments.deposit(bidder.id, 500);
      await tx((x) => payments.commit(x, bidder.id, 200, lot(9)));
      await tx((x) => payments.release(x, bidder.id, 200, lot(9)));
      await tx((x) => payments.commit(x, bidder.id, 250, lot(9)));
      await tx((x) => payments.settle(x, { winnerId: bidder.id, sellerId: seller.id, cents: 250, lot: lot(9) }));
      const r = await agent.get('/api/wallet/entries').expect(200);
      expect(r.body).toMatchObject({ page: 1, pageSize: RULES.PAGE_SIZE, total: 5 });
      expect(r.body.items.map((e: any) => [e.type, e.amountCents, e.lotId, e.lotTitle])).toEqual([
        ['SETTLEMENT_DEBIT', 250, 'lot-9', 'Lot 9'],
        ['COMMIT', 250, 'lot-9', 'Lot 9'],
        ['RELEASE', 200, 'lot-9', 'Lot 9'],
        ['COMMIT', 200, 'lot-9', 'Lot 9'],
        ['DEPOSIT', 500, null, null],
      ]);
      expect(r.body.items[0]).toEqual(expect.objectContaining({ id: expect.any(String), createdAt: expect.stringMatching(/Z$/) }));
      const credit = await payments.entries(seller.id, 1);
      expect(credit.items.map((e) => [e.type, e.amountCents, e.lotTitle])).toEqual([['SETTLEMENT_CREDIT', 250, 'Lot 9']]);
    });

    it('keeps a strictly increasing createdAt per user even with a frozen clock', async () => {
      const { user } = await signup(t);
      const frozen = new Date('2030-01-01T00:00:00.000Z');
      const spy = jest.spyOn(t.clock, 'now').mockReturnValue(frozen);
      for (let i = 0; i < 4; i++) await payments.deposit(user.id, 100);
      spy.mockRestore();
      const rows = await t.prisma.walletEntry.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
      const times = rows.map((r) => r.createdAt.getTime());
      expect(new Set(times).size).toBe(4);
      expect([...times].sort((x, y) => x - y)).toEqual(times);
    });

    it('paginates by RULES.PAGE_SIZE and treats an invalid page as 1', async () => {
      const { agent, user } = await signup(t);
      for (let i = 0; i < RULES.PAGE_SIZE + 3; i++) await payments.deposit(user.id, 100);
      const p1 = await agent.get('/api/wallet/entries?page=1').expect(200);
      const p2 = await agent.get('/api/wallet/entries?page=2').expect(200);
      expect(p1.body.items).toHaveLength(RULES.PAGE_SIZE);
      expect(p2.body.items).toHaveLength(3);
      expect(p2.body.total).toBe(RULES.PAGE_SIZE + 3);
      const bad = await agent.get('/api/wallet/entries?page=abc').expect(200);
      expect(bad.body.page).toBe(1);
    });

    it('a user never sees another user\'s entries', async () => {
      const { agent } = await signup(t);
      const { user: other } = await signup(t);
      await payments.deposit(other.id, 100);
      const r = await agent.get('/api/wallet/entries').expect(200);
      expect(r.body.total).toBe(0);
    });
  });

  describe('access control (BR-RBAC)', () => {
    it('visitor gets 401', async () => {
      for (const [m, p] of [['get', '/api/wallet'], ['get', '/api/wallet/entries'], ['post', '/api/wallet/deposit']] as const) {
        const r = await t.http()[m](p).send({ amountCents: 100 });
        expect(r.status).toBe(401);
        expect(r.body.code).toBe('AUTH_REQUIRED');
      }
    });

    it('auctioneer gets 403', async () => {
      const { agent } = await signup(t, 'auctioneer');
      for (const r of [await agent.get('/api/wallet'), await agent.get('/api/wallet/entries'), await agent.post('/api/wallet/deposit').send({ amountCents: 100 })]) {
        expect(r.status).toBe(403);
        expect(r.body.code).toBe('FORBIDDEN');
      }
    });
  });
});
