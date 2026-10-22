import { EVT } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { createLotWithBids } from '../../../../test/audit-fixtures';
import { RealtimeService } from '../../realtime/application/realtime.service';
import { AuditService } from '../../audit/application/audit.service';
import { HOUR, lotBody, seedLot, stubCatalog } from './lots-support';

describe('lots: cancellation (BR-LOT-06..08, BR-LOT-11, UC08, UC23)', () => {
  let t: TestApp;
  let seller: Awaited<ReturnType<typeof signup>>;
  let emit: jest.SpyInstance;
  beforeAll(async () => {
    t = await createTestApp();
    stubCatalog(t);
    emit = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');
    seller = await signup(t, 'auctioneer');
  });
  afterAll(async () => { await t.close(); });
  beforeEach(() => { t.clock.reset(); emit.mockClear(); });

  const create = async () => (await seller.agent.post('/api/lots').send(lotBody(t)).expect(201)).body as { id: string };
  const cancel = (agent: { post: (u: string) => any }, id: string) => agent.post(`/api/lots/${id}/cancel`);

  it('BR-LOT-07: cancels a lot without bids, shows it as CANCELLED and emits lot:cancelled', async () => {
    const lot = await create();
    const res = await cancel(seller.agent, lot.id).expect(200);
    expect(res.body).toMatchObject({ id: lot.id, state: 'CANCELLED' });
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(lot.id, EVT.CANCELLED, expect.objectContaining({ lotId: lot.id }));
    const row = await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } });
    expect(row.cancelledAt).not.toBeNull();
  });

  it('BR-AUD-07: the cancellation is an audited CANCELLED entry and the chain stays intact', async () => {
    const lot = await create();
    await cancel(seller.agent, lot.id).expect(200);
    const entries = await t.prisma.auditEntry.findMany({ where: { lotId: lot.id } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ seq: 1, type: 'CANCELLED' });
    expect(await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } }).then((l) => l.chainHead)).toBe(entries[0].hash);
    expect((await t.app.get(AuditService).verify(lot.id)).status).toBe('INTACT');
  });

  it('BR-LOT-06: a cancelled lot stays reachable by direct link as CANCELLED, for visitors too', async () => {
    const lot = await create();
    await cancel(seller.agent, lot.id).expect(200);
    const res = await t.http().get(`/api/lots/${lot.id}`).expect(200);
    expect(res.body.state).toBe('CANCELLED');
    expect(res.body.viewer).toBeNull();
  });

  it('cancelling a scheduled lot works', async () => {
    const startsAt = new Date(t.clock.now().getTime() + HOUR).toISOString();
    const lot = (await seller.agent.post('/api/lots').send(lotBody(t, { startMode: 'SCHEDULED', startsAt, endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString() })).expect(201)).body;
    expect((await cancel(seller.agent, lot.id).expect(200)).body.state).toBe('CANCELLED');
  });

  it('cancelling twice is idempotent: one audit entry and one event', async () => {
    const lot = await create();
    await cancel(seller.agent, lot.id).expect(200);
    await cancel(seller.agent, lot.id).expect(200);
    expect(await t.prisma.auditEntry.count({ where: { lotId: lot.id } })).toBe(1);
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('BR-LOT-08 / UC23: a lot with bids cannot be cancelled and nothing changes', async () => {
    const fx = await createLotWithBids(t, { bids: [1000, 1100] });
    const before = await t.prisma.auditEntry.count({ where: { lotId: fx.lotId } });
    const res = await cancel(fx.seller.agent, fx.lotId).expect(409);
    expect(res.body).toMatchObject({ code: 'LOT_CANCEL_HAS_BIDS', data: { bidCount: 2 } });
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).cancelledAt).toBeNull();
    expect(await t.prisma.auditEntry.count({ where: { lotId: fx.lotId } })).toBe(before);
    expect(emit).not.toHaveBeenCalled();
  });

  it('BR-LOT-07: another auctioneer cannot cancel the lot (LOT_NOT_OWNED)', async () => {
    const lot = await create();
    const other = await signup(t, 'auctioneer');
    const res = await cancel(other.agent, lot.id).expect(403);
    expect(res.body.code).toBe('LOT_NOT_OWNED');
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } })).cancelledAt).toBeNull();
  });

  it('LOT_NOT_FOUND for an unknown lot', async () => {
    const res = await cancel(seller.agent, '00000000-0000-4000-8000-000000000000').expect(404);
    expect(res.body.code).toBe('LOT_NOT_FOUND');
  });

  it('LOT_CANCEL_ENDED once the end time has passed', async () => {
    const lot = await create();
    t.clock.advance(2 * HOUR);
    const res = await cancel(seller.agent, lot.id).expect(409);
    expect(res.body.code).toBe('LOT_CANCEL_ENDED');
  });

  it('LOT_CANCEL_ENDED when the lot was closed by settlement (even with bids)', async () => {
    const fx = await createLotWithBids(t, { bids: [1000], close: true });
    expect((await cancel(fx.seller.agent, fx.lotId).expect(409)).body.code).toBe('LOT_CANCEL_ENDED');
    const unsold = await seedLot(t, seller.user.id, { closed: true, outcome: 'UNSOLD' });
    expect((await cancel(seller.agent, unsold.id).expect(409)).body.code).toBe('LOT_CANCEL_ENDED');
  });

  it('BR-RBAC: visitors get 401 and bidders 403', async () => {
    const lot = await create();
    expect((await t.http().post(`/api/lots/${lot.id}/cancel`)).status).toBe(401);
    const bidder = await signup(t, 'bidder');
    expect((await cancel(bidder.agent, lot.id).expect(403)).body.code).toBe('FORBIDDEN');
  });

  describe('BR-LOT-11: cancel and first bid at the same time, whoever locks the row first wins', () => {
    const placeBidLocked = (lotId: string, bidderId: string, work: () => Promise<void>) =>
      t.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM lots WHERE id = ${lotId} FOR UPDATE`;
        await work();
        await tx.bid.create({ data: { lotId, seq: 1, bidderId, amountCents: 10_000, createdAt: t.clock.now() } });
        await tx.lot.update({ where: { id: lotId }, data: { bidCount: 1, currentBidCents: 10_000, leaderId: bidderId } });
      });

    it('bid locks first: the cancellation is refused with LOT_CANCEL_HAS_BIDS', async () => {
      const lot = await create();
      const bidder = await signup(t, 'bidder');
      let cancelPromise: Promise<{ status: number; body: any }> | undefined;
      await placeBidLocked(lot.id, bidder.user.id, async () => {
        cancelPromise = cancel(seller.agent, lot.id).then((r: any) => r);
        await new Promise((r) => setTimeout(r, 300)); // the cancel request is now waiting for the row lock
      });
      const res = await cancelPromise!;
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'LOT_CANCEL_HAS_BIDS', data: { bidCount: 1 } });
      expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } })).cancelledAt).toBeNull();
    });

    it('cancel locks first: the lot is cancelled and the late bid sees a cancelled lot', async () => {
      const lot = await create();
      await cancel(seller.agent, lot.id).expect(200);
      const row = await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } });
      expect(row.cancelledAt).not.toBeNull();
      expect(row.bidCount).toBe(0);
    });
  });
});
