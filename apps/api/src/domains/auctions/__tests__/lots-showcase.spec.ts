import { RULES } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { HOUR, MIN, seedLot } from './lots-support';

describe('lots: showcase (F05, UC10, UC24)', () => {
  let t: TestApp;
  let sellerId: string;
  beforeAll(async () => {
    t = await createTestApp();
    sellerId = (await signup(t, 'auctioneer')).user.id;
  });
  afterAll(async () => { await t.close(); });
  beforeEach(async () => {
    t.clock.reset();
    await t.prisma.lot.deleteMany();
  });

  const get = async (qs: string) => (await t.http().get(`/api/lots?${qs}`).expect(200)).body;
  const titles = (b: { items: { title: string }[] }) => b.items.map((i) => i.title);

  it('is public and lists live lots, nearest end first (BR-LOT-05)', async () => {
    await seedLot(t, sellerId, { title: 'ends in 3h', endsInMs: 3 * HOUR });
    await seedLot(t, sellerId, { title: 'ends in 1h', endsInMs: HOUR });
    await seedLot(t, sellerId, { title: 'ends in 2h', endsInMs: 2 * HOUR });
    const b = await get('area=live');
    expect(titles(b)).toEqual(['ends in 1h', 'ends in 2h', 'ends in 3h']);
    expect(b.items.every((i: { state: string }) => i.state === 'LIVE')).toBe(true);
    expect(b).toMatchObject({ page: 1, pageSize: RULES.PAGE_SIZE, total: 3 });
  });

  it('defaults to the live area', async () => {
    await seedLot(t, sellerId, { title: 'live one' });
    expect(titles(await get(''))).toEqual(['live one']);
  });

  it('scheduled: nearest start first', async () => {
    await seedLot(t, sellerId, { title: 'starts in 5h', startsInMs: 5 * HOUR, endsInMs: 6 * HOUR });
    await seedLot(t, sellerId, { title: 'starts in 2h', startsInMs: 2 * HOUR, endsInMs: 6 * HOUR });
    const b = await get('area=scheduled');
    expect(titles(b)).toEqual(['starts in 2h', 'starts in 5h']);
    expect(b.items.every((i: { state: string }) => i.state === 'SCHEDULED')).toBe(true);
  });

  it('ended: most recent first, includes closed lots and lots past their end', async () => {
    await seedLot(t, sellerId, { title: 'old', startsInMs: -5 * HOUR, endsInMs: -4 * HOUR, closed: true, outcome: 'UNSOLD' });
    await seedLot(t, sellerId, { title: 'recent', startsInMs: -3 * HOUR, endsInMs: -MIN }); // past end, not yet closed by settlement
    await seedLot(t, sellerId, { title: 'middle', startsInMs: -4 * HOUR, endsInMs: -2 * HOUR, closed: true, outcome: 'SOLD', finalCents: 5000 });
    const b = await get('area=ended');
    expect(titles(b)).toEqual(['recent', 'middle', 'old']);
    expect(b.items.every((i: { state: string }) => i.state === 'ENDED')).toBe(true);
  });

  it('BR-LOT-06: cancelled lots never appear in any area nor in the counts', async () => {
    await seedLot(t, sellerId, { title: 'c-live', cancelled: true });
    await seedLot(t, sellerId, { title: 'c-scheduled', startsInMs: HOUR, endsInMs: 2 * HOUR, cancelled: true });
    await seedLot(t, sellerId, { title: 'c-ended', startsInMs: -2 * HOUR, endsInMs: -HOUR, cancelled: true });
    for (const area of ['live', 'scheduled', 'ended']) expect((await get(`area=${area}`)).items).toEqual([]);
    expect((await get('area=live')).counts).toEqual({ live: 0, scheduled: 0, ended: 0 });
  });

  it('returns counts for the three areas on every response', async () => {
    await seedLot(t, sellerId);
    await seedLot(t, sellerId);
    await seedLot(t, sellerId, { startsInMs: HOUR, endsInMs: 2 * HOUR });
    await seedLot(t, sellerId, { startsInMs: -2 * HOUR, endsInMs: -HOUR });
    for (const area of ['live', 'scheduled', 'ended']) expect((await get(`area=${area}`)).counts).toEqual({ live: 2, scheduled: 1, ended: 1 });
  });

  it('paginates with RULES.PAGE_SIZE and keeps order across pages', async () => {
    const n = RULES.PAGE_SIZE + 3;
    for (let i = 0; i < n; i++) await seedLot(t, sellerId, { title: `lot ${String(i).padStart(2, '0')}`, endsInMs: HOUR + i * MIN });
    const p1 = await get('area=live&page=1');
    const p2 = await get('area=live&page=2');
    const p3 = await get('area=live&page=3');
    expect(p1.items).toHaveLength(RULES.PAGE_SIZE);
    expect(p2.items).toHaveLength(3);
    expect(p3.items).toHaveLength(0);
    expect([...titles(p1), ...titles(p2)]).toEqual(Array.from({ length: n }, (_, i) => `lot ${String(i).padStart(2, '0')}`));
    expect(p2).toMatchObject({ page: 2, total: n });
  });

  it('empty showcase answers an empty page', async () => {
    expect(await get('area=ended')).toEqual({ items: [], page: 1, pageSize: RULES.PAGE_SIZE, total: 0, counts: { live: 0, scheduled: 0, ended: 0 } });
  });

  it('BR-TIME-05: advancing the clock moves lots between areas (scheduled -> live -> ended)', async () => {
    await seedLot(t, sellerId, { title: 'mover', startsInMs: HOUR, endsInMs: 2 * HOUR });
    expect(titles(await get('area=scheduled'))).toEqual(['mover']);
    t.clock.advance(HOUR + MIN);
    expect(titles(await get('area=scheduled'))).toEqual([]);
    expect(titles(await get('area=live'))).toEqual(['mover']);
    t.clock.advance(HOUR);
    expect(titles(await get('area=live'))).toEqual([]);
    const ended = await get('area=ended');
    expect(titles(ended)).toEqual(['mover']);
    expect(ended.counts).toEqual({ live: 0, scheduled: 0, ended: 1 });
  });

  it('BR-PERF-04: shows the current bid values on the cards', async () => {
    await seedLot(t, sellerId, { startingBidCents: 1000, currentBidCents: 2500 });
    const [card] = (await get('area=live')).items;
    expect(card).toMatchObject({ startingBidCents: 1000, currentBidCents: 2500 });
  });

  describe('O1 filters (UC24)', () => {
    beforeEach(async () => {
      await seedLot(t, sellerId, { title: 'Black Lotus', subtitle: 'Alpha · 1993', startingBidCents: 100_000, endsInMs: 30 * MIN });
      await seedLot(t, sellerId, { title: 'Lightning Bolt', subtitle: 'Beta · 1993', startingBidCents: 1000, currentBidCents: 20_000, endsInMs: 5 * HOUR });
      await seedLot(t, sellerId, { title: 'Sol Ring', subtitle: 'Commander lotus legends', startingBidCents: 5000, endsInMs: 2 * HOUR });
    });

    it('q: case-insensitive contains on title or subtitle', async () => {
      expect(titles(await get('area=live&q=LOTUS')).sort()).toEqual(['Black Lotus', 'Sol Ring']);
      expect(titles(await get('area=live&q=bolt'))).toEqual(['Lightning Bolt']);
      expect(await get('area=live&q=zzz')).toMatchObject({ items: [], total: 0 });
    });

    it('minCents/maxCents compare with the current bid, or the starting bid without bids', async () => {
      expect(titles(await get('area=live&minCents=10000')).sort()).toEqual(['Black Lotus', 'Lightning Bolt']);
      expect(titles(await get('area=live&maxCents=6000'))).toEqual(['Sol Ring']); // Bolt: current bid 20000 > 6000 even though it started at 1000
      expect(titles(await get('area=live&minCents=4000&maxCents=30000')).sort()).toEqual(['Lightning Bolt', 'Sol Ring']);
    });

    it('endsWithinMin keeps lots ending within the window', async () => {
      expect(titles(await get('area=live&endsWithinMin=60'))).toEqual(['Black Lotus']);
      expect(titles(await get('area=live&endsWithinMin=180'))).toEqual(['Black Lotus', 'Sol Ring']);
    });

    it('filters combine and also narrow total and counts', async () => {
      const b = await get('area=live&q=lotus&maxCents=50000');
      expect(titles(b)).toEqual(['Sol Ring']);
      expect(b.total).toBe(1);
      expect(b.counts.live).toBe(1);
    });

    it('rejects invalid query parameters with VALIDATION_FAILED', async () => {
      const res = await t.http().get('/api/lots?area=nope&page=0').expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(res.body.data.fields.map((f: { field: string }) => f.field).sort()).toEqual(['area', 'page']);
    });
  });
});
