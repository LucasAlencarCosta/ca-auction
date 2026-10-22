import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { createLotWithBids } from '../../../../test/audit-fixtures';
import { RULES } from '@leiloes/shared';
import { HOUR, seedLot } from './lots-support';

describe('lots: seller panel (F04, UC09)', () => {
  let t: TestApp;
  let seller: Awaited<ReturnType<typeof signup>>;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });
  beforeEach(async () => {
    t.clock.reset();
    await t.prisma.lot.deleteMany();
    seller = await signup(t, 'auctioneer');
  });

  const mine = async (qs = '') => (await seller.agent.get(`/api/lots/mine${qs}`).expect(200)).body;

  it('counts per state, total received from SOLD lots only, and canCancel', async () => {
    const id = seller.user.id;
    const live = await seedLot(t, id, { title: 'live' });
    const sched = await seedLot(t, id, { title: 'scheduled', startsInMs: HOUR, endsInMs: 2 * HOUR });
    await seedLot(t, id, { title: 'cancelled', cancelled: true });
    await seedLot(t, id, { title: 'sold', startsInMs: -3 * HOUR, endsInMs: -2 * HOUR, closed: true, outcome: 'SOLD', finalCents: 12_345 });
    await seedLot(t, id, { title: 'sold2', startsInMs: -3 * HOUR, endsInMs: -2 * HOUR, closed: true, outcome: 'SOLD', finalCents: 1_000 });
    await seedLot(t, id, { title: 'unsold', startsInMs: -3 * HOUR, endsInMs: -2 * HOUR, closed: true, outcome: 'UNSOLD' });
    const other = await signup(t, 'auctioneer');
    await seedLot(t, other.user.id, { title: 'not mine', closed: true, outcome: 'SOLD', finalCents: 999_999 });

    const b = await mine();
    expect(b.totalReceivedCents).toBe(13_345);
    expect(b.counts).toEqual({ live: 1, scheduled: 1, ended: 3, cancelled: 1 });
    expect(b.lots).toMatchObject({ page: 1, pageSize: RULES.PAGE_SIZE, total: 6 });
    const byTitle = Object.fromEntries(b.lots.items.map((l: { title: string; canCancel: boolean }) => [l.title, l.canCancel]));
    expect(byTitle).toEqual({ live: true, scheduled: true, cancelled: false, sold: false, sold2: false, unsold: false });
    expect(b.lots.items.find((l: { id: string }) => l.id === live.id).state).toBe('LIVE');
    expect(b.lots.items.find((l: { id: string }) => l.id === sched.id).state).toBe('SCHEDULED');
    const sold = b.lots.items.find((l: { title: string }) => l.title === 'sold');
    expect(sold).toMatchObject({ outcome: 'SOLD', finalCents: 12_345, state: 'ENDED' });
  });

  it('canCancel is false once a lot received bids (BR-LOT-08) and the real data comes from bids', async () => {
    const fx = await createLotWithBids(t, { bids: [1000, 1200] });
    const panel = (await fx.seller.agent.get('/api/lots/mine').expect(200)).body;
    expect(panel.lots.items).toEqual([expect.objectContaining({ id: fx.lotId, bidCount: 2, currentBidCents: 1200, canCancel: false })]);
  });

  it('state filter narrows the list but not the counts or the total received', async () => {
    const id = seller.user.id;
    await seedLot(t, id, { title: 'live' });
    await seedLot(t, id, { title: 'cancelled', cancelled: true });
    await seedLot(t, id, { title: 'sold', closed: true, outcome: 'SOLD', finalCents: 700, startsInMs: -2 * HOUR, endsInMs: -HOUR });
    const b = await mine('?state=cancelled');
    expect(b.lots.items.map((l: { title: string }) => l.title)).toEqual(['cancelled']);
    expect(b.lots.total).toBe(1);
    expect(b.counts).toEqual({ live: 1, scheduled: 0, ended: 1, cancelled: 1 });
    expect(b.totalReceivedCents).toBe(700);
  });

  it('follows the clock: a live lot becomes ended and loses canCancel', async () => {
    await seedLot(t, seller.user.id, { title: 'soon', endsInMs: HOUR });
    expect((await mine()).lots.items[0]).toMatchObject({ state: 'LIVE', canCancel: true });
    t.clock.advance(2 * HOUR);
    const b = await mine();
    expect(b.lots.items[0]).toMatchObject({ state: 'ENDED', canCancel: false });
    expect(b.counts).toMatchObject({ live: 0, ended: 1 });
  });

  it('paginates', async () => {
    for (let i = 0; i < RULES.PAGE_SIZE + 2; i++) await seedLot(t, seller.user.id);
    expect((await mine()).lots.items).toHaveLength(RULES.PAGE_SIZE);
    const p2 = (await mine('?page=2')).lots;
    expect(p2.items).toHaveLength(2);
    expect(p2.total).toBe(RULES.PAGE_SIZE + 2);
  });

  it('an auctioneer with no lots gets an empty panel', async () => {
    expect(await mine()).toEqual({ totalReceivedCents: 0, counts: { live: 0, scheduled: 0, ended: 0, cancelled: 0 }, lots: { items: [], page: 1, pageSize: RULES.PAGE_SIZE, total: 0 } });
  });

  it('BR-RBAC: visitors get 401, bidders 403; /lots/mine is not read as a lot id', async () => {
    expect((await t.http().get('/api/lots/mine')).status).toBe(401);
    const bidder = await signup(t, 'bidder');
    expect((await bidder.agent.get('/api/lots/mine').expect(403)).body.code).toBe('FORBIDDEN');
  });

  describe('lot room (GET /lots/:id)', () => {
    it('is public; the viewer block only appears when signed in; unknown id is LOT_NOT_FOUND', async () => {
      const lot = await seedLot(t, seller.user.id);
      const anon = (await t.http().get(`/api/lots/${lot.id}`).expect(200)).body;
      expect(anon.viewer).toBeNull();
      expect(anon.serverNow).toEqual(expect.any(String));
      const signed = (await seller.agent.get(`/api/lots/${lot.id}`).expect(200)).body;
      expect(signed.viewer).toMatchObject({ status: 'NONE' });
      expect((await t.http().get('/api/lots/00000000-0000-4000-8000-000000000000').expect(404)).body.code).toBe('LOT_NOT_FOUND');
    });
  });
});
