import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { liveLot, passEnd, people, wallet } from '../../auctions/__tests__/settlement-support';

describe('F12 testing domain (/api/test)', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { process.env.TEST_MODE = '1'; await t.close(); });
  afterEach(async () => { process.env.TEST_MODE = '1'; await t.http().post('/api/test/clock').send({ reset: true }); });

  describe('with TEST_MODE=1', () => {
    it('reset wipes the data, recreates roles/permissions and answers 204', async () => {
      const { user } = await signup(t, 'bidder');
      expect(await t.prisma.user.count()).toBeGreaterThan(0);
      await t.http().post('/api/test/reset').expect(204);
      expect(await t.prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
      const roles = await t.http().get('/api/auth/roles').expect(200);
      expect(roles.body.roles.map((r: { name: string }) => r.name).sort()).toEqual(['auctioneer', 'bidder']);
      expect(await t.prisma.permission.count()).toBeGreaterThan(0);
    });

    it('reset puts the clock back to real time', async () => {
      await t.http().post('/api/test/clock').send({ advanceMs: 3_600_000 }).expect(200);
      await t.http().post('/api/test/reset').expect(204);
      const { body } = await t.http().get('/api/time').expect(200);
      expect(Math.abs(new Date(body.serverNow).getTime() - Date.now())).toBeLessThan(5_000);
    });

    it('clock: advanceMs moves the clock and GET /api/time reflects it (BR-QA-06)', async () => {
      const a = await t.http().post('/api/test/clock').send({ reset: true }).expect(200);
      const b = await t.http().post('/api/test/clock').send({ advanceMs: 10 * 60_000 }).expect(200);
      const diff = new Date(b.body.serverNow).getTime() - new Date(a.body.serverNow).getTime();
      expect(diff).toBeGreaterThanOrEqual(10 * 60_000);
      expect(diff).toBeLessThan(10 * 60_000 + 5_000);
      const time = await t.http().get('/api/time').expect(200);
      expect(new Date(time.body.serverNow).getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    });

    it('clock: now pins the clock and reset returns to real time', async () => {
      const target = '2030-01-01T12:00:00.000Z';
      const r = await t.http().post('/api/test/clock').send({ now: target }).expect(200);
      expect(Math.abs(new Date(r.body.serverNow).getTime() - new Date(target).getTime())).toBeLessThan(2_000);
      const time = await t.http().get('/api/time').expect(200);
      expect(time.body.serverNow.startsWith('2030-01-01T12:00:')).toBe(true);
      const back = await t.http().post('/api/test/clock').send({ reset: true }).expect(200);
      expect(Math.abs(new Date(back.body.serverNow).getTime() - Date.now())).toBeLessThan(2_000);
    });

    it('clock: rejects invalid input with VALIDATION_FAILED', async () => {
      const r = await t.http().post('/api/test/clock').send({ now: 'yesterday' }).expect(400);
      expect(r.body.code).toBe('VALIDATION_FAILED');
    });

    it('run-closer answers {closed:number} (0 when nothing is due or settlement is absent)', async () => {
      const r = await t.http().post('/api/test/run-closer').expect(200);
      expect(typeof r.body.closed).toBe('number');
    });

    it('run-closer really closes due lots: BR-TIME-05 / BR-SETTLE-01 settle the lot and move the money', async () => {
      await t.prisma.lot.deleteMany();
      const p = await people(t);
      const fx = await liveLot(t, p, { bids: [2000, 3500] }); // bidder 1 leads with 3500
      const winner = p.bidders[1].user.id;
      const open = await t.http().post('/api/test/run-closer').expect(200);
      expect(open.body.closed).toBe(0); // not due yet: the lot is still live
      expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).closedAt).toBeNull();

      passEnd(t); // the (test) server clock moves past the end
      const r = await t.http().post('/api/test/run-closer').expect(200);
      expect(r.body.closed).toBe(1);

      const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
      expect(lot).toMatchObject({ outcome: 'SOLD', winnerId: winner, finalCents: 3500 });
      expect(await wallet(t, winner)).toMatchObject({ totalCents: 100_000 - 3500, committedCents: 0 });
      expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(1);
      expect((await t.http().post('/api/test/run-closer').expect(200)).body.closed).toBe(0); // idempotent: nothing left to close
    });
  });

  describe('without TEST_MODE', () => {
    it('every endpoint answers 404 and nothing changes', async () => {
      process.env.TEST_MODE = '0';
      const { user } = await signup(t, 'bidder');
      await t.http().post('/api/test/reset').expect(404);
      await t.http().post('/api/test/clock').send({ advanceMs: 60_000 }).expect(404);
      await t.http().post('/api/test/run-closer').expect(404);
      expect(await t.prisma.user.findUnique({ where: { id: user.id } })).not.toBeNull();
      const time = await t.http().get('/api/time').expect(200);
      expect(Math.abs(new Date(time.body.serverNow).getTime() - Date.now())).toBeLessThan(5_000);
    });
  });
});
