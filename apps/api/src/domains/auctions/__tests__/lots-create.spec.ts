import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { HOUR, MIN, lotBody, stubCatalog } from './lots-support';

describe('lots: creation (F04, UC07)', () => {
  let t: TestApp;
  let seller: Awaited<ReturnType<typeof signup>>;
  beforeAll(async () => {
    t = await createTestApp();
    stubCatalog(t);
    seller = await signup(t, 'auctioneer');
  });
  afterAll(async () => { await t.close(); });
  beforeEach(() => { t.clock.reset(); });

  const post = (body: unknown) => seller.agent.post('/api/lots').send(body as object);
  const fieldsOf = (res: { body: { data?: { fields?: { field: string }[] } } }) => (res.body.data?.fields ?? []).map((f) => f.field).sort();

  it('BR-LOT-01/04: starts now and copies the whole item into the lot', async () => {
    const body = lotBody(t, { description: '  Mint condition  ' });
    const res = await post(body).expect(201);
    expect(res.body).toMatchObject({
      state: 'LIVE',
      title: `Card ${body.sourceItemId}`,
      subtitle: expect.stringContaining('Set of'),
      imageUrl: expect.stringContaining('https://img.example.test/'),
      source: 'scryfall',
      sourceUrl: expect.stringContaining('https://example.test/cards/'),
      description: 'Mint condition',
      attributes: [{ key: 'set', value: 'Vintage Masters' }, { key: 'rarity', value: 'rare' }],
      startingBidCents: 10_000,
      minIncrementCents: 500,
      minNextBidCents: 10_000,
      bidCount: 0,
      currentBidCents: null,
      extendedMs: 0,
      sellerName: seller.user.displayName,
    });
    expect(res.body.originalEndsAt).toBe(body.endsAt);
    expect(res.body.endsAt).toBe(body.endsAt);
    const row = await t.prisma.lot.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.startsAt.getTime()).toBeLessThanOrEqual(t.clock.now().getTime());
    expect(row.sellerId).toBe(seller.user.id);
  });

  it('BR-LOT-04: a scheduled lot is created as SCHEDULED and becomes LIVE when the clock reaches the start', async () => {
    const startsAt = new Date(t.clock.now().getTime() + HOUR).toISOString();
    const res = await post(lotBody(t, { startMode: 'SCHEDULED', startsAt, endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString() })).expect(201);
    expect(res.body.state).toBe('SCHEDULED');
    expect(res.body.startsAt).toBe(startsAt);
    t.clock.advance(HOUR + MIN);
    expect((await t.http().get(`/api/lots/${res.body.id}`).expect(200)).body.state).toBe('LIVE');
  });

  it('BR-LOT-03: a scheduled start exactly at "now" is accepted', async () => {
    const now = t.clock.now();
    const startsAt = new Date(now.getTime() + 1_000).toISOString();
    await post(lotBody(t, { startMode: 'SCHEDULED', startsAt, endsAt: new Date(now.getTime() + HOUR).toISOString() })).expect(201);
  });

  it('BR-LOT-03: SCHEDULED without startsAt reports the startsAt field', async () => {
    const res = await post(lotBody(t, { startMode: 'SCHEDULED' })).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.data.fields).toEqual([expect.objectContaining({ field: 'startsAt', message: expect.any(String) })]);
  });

  it('BR-LOT-03: a start in the past is refused on the startsAt field', async () => {
    const startsAt = new Date(t.clock.now().getTime() - MIN).toISOString();
    const res = await post(lotBody(t, { startMode: 'SCHEDULED', startsAt })).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(fieldsOf(res)).toEqual(['startsAt']);
  });

  it('BR-LOT-03: an end before the start is refused on the endsAt field', async () => {
    const startsAt = new Date(t.clock.now().getTime() + 2 * HOUR).toISOString();
    const res = await post(lotBody(t, { startMode: 'SCHEDULED', startsAt, endsAt: new Date(t.clock.now().getTime() + HOUR).toISOString() })).expect(400);
    expect(fieldsOf(res)).toEqual(['endsAt']);
  });

  it('BR-LOT-03: an end equal to the start is refused; "now" mode with an end in the past too', async () => {
    const startsAt = new Date(t.clock.now().getTime() + HOUR).toISOString();
    expect(fieldsOf(await post(lotBody(t, { startMode: 'SCHEDULED', startsAt, endsAt: startsAt })).expect(400))).toEqual(['endsAt']);
    expect(fieldsOf(await post(lotBody(t, { endsAt: new Date(t.clock.now().getTime() - HOUR).toISOString() })).expect(400))).toEqual(['endsAt']);
  });

  it('BR-LOT-03: a duration shorter than 5 minutes is refused, exactly 5 minutes is accepted', async () => {
    const short = await post(lotBody(t, { endsAt: new Date(t.clock.now().getTime() + 4 * MIN + 59_000).toISOString() })).expect(400);
    expect(short.body.data.fields).toEqual([expect.objectContaining({ field: 'endsAt' })]);
    const startsAt = new Date(t.clock.now().getTime() + HOUR);
    await post(lotBody(t, { startMode: 'SCHEDULED', startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 5 * MIN).toISOString() })).expect(201);
  });

  it('BR-LOT-03: zero starting bid and zero increment are refused, each on its own field', async () => {
    const res = await post(lotBody(t, { startingBidCents: 0, minIncrementCents: 0 })).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(fieldsOf(res)).toEqual(['minIncrementCents', 'startingBidCents']);
  });

  it('BR-LOT-03: several problems are reported together, per field', async () => {
    const startsAt = new Date(t.clock.now().getTime() - HOUR).toISOString();
    const res = await post(lotBody(t, { startMode: 'SCHEDULED', startsAt, startingBidCents: -5, minIncrementCents: 0, endsAt: 'not-a-date' })).expect(400);
    expect(fieldsOf(res)).toEqual(expect.arrayContaining(['endsAt', 'minIncrementCents', 'startingBidCents']));
  });

  it('BR-EXT-02: ITEM_UNAVAILABLE when the source no longer has the item', async () => {
    const res = await post(lotBody(t, { sourceItemId: 'gone-123' })).expect(404);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
    expect(await t.prisma.lot.count({ where: { sourceItemId: 'gone-123' } })).toBe(0);
  });

  it('BR-LOT-10: an item in an active lot cannot be auctioned again, even by another auctioneer', async () => {
    const body = lotBody(t);
    await post(body).expect(201);
    const second = await signup(t, 'auctioneer');
    const res = await second.agent.post('/api/lots').send(body).expect(409);
    expect(res.body.code).toBe('LOT_ITEM_ALREADY_AUCTIONED');
  });

  it('BR-LOT-10: simultaneous creations of the same item produce exactly one lot (unique index)', async () => {
    const other = await signup(t, 'auctioneer');
    const body = lotBody(t);
    const results = await Promise.all([seller.agent, other.agent, seller.agent, other.agent, seller.agent].map((a) => a.post('/api/lots').send(body)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const losers = results.filter((r) => r.status !== 201);
    expect(losers).toHaveLength(4);
    for (const r of losers) {
      expect(r.status).toBe(409);
      expect(r.body.code).toBe('LOT_ITEM_ALREADY_AUCTIONED');
    }
    expect(await t.prisma.lot.count({ where: { sourceItemId: body.sourceItemId } })).toBe(1);
  });

  it('BR-LOT-10: the item is free again after the lot is cancelled', async () => {
    const body = lotBody(t);
    const first = await post(body).expect(201);
    await post(body).expect(409);
    await seller.agent.post(`/api/lots/${first.body.id}/cancel`).expect(200);
    await post(body).expect(201);
  });

  it('BR-LOT-10: the item is free again after the lot is closed by settlement', async () => {
    const body = lotBody(t);
    const first = await post(body).expect(201);
    await post(body).expect(409);
    await t.prisma.lot.update({ where: { id: first.body.id }, data: { closedAt: t.clock.now(), outcome: 'UNSOLD' } });
    await post(body).expect(201);
  });

  it('BR-RBAC: visitors get 401 and bidders 403 when creating', async () => {
    expect((await t.http().post('/api/lots').send(lotBody(t))).status).toBe(401);
    const bidder = await signup(t, 'bidder');
    const res = await bidder.agent.post('/api/lots').send(lotBody(t)).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('rejects a malformed body with VALIDATION_FAILED', async () => {
    const res = await post({ source: 'scryfall' }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.data.fields.length).toBeGreaterThan(0);
  });
});
