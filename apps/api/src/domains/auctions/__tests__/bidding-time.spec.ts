import { EVT, RULES } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { AuditService } from '../../audit/application/audit.service';
import { RealtimeService } from '../../realtime/application/realtime.service';
import { MIN, T0, bidHttp, createBidder, createLot, freezeClock } from './bidding.test-kit';

/** Anti-sniping (BR-TIME-01..04, BR-AUD-07; UC14). Time is frozen and moved by hand, so every instant is exact. */
describe('bidding engine: extension', () => {
  let t: TestApp;
  let clock: ReturnType<typeof freezeClock>;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });
  beforeEach(() => { clock = freezeClock(t); });
  afterEach(() => { clock.restore(); jest.restoreAllMocks(); });

  const lotRow = (id: string) => t.prisma.lot.findUniqueOrThrow({ where: { id } });

  it('a bid with 1:30 left moves the end +2 min: 3:30 remain (BR-TIME-01)', async () => {
    const lot = await createLot(t, { endsAt: new Date(T0.getTime() + 90_000) });
    const a = await createBidder(t, 1000);
    const toLot = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');
    const res = await bidHttp(a, lot.id, 100);
    expect(res.status).toBe(201);
    const expectedEnd = new Date(T0.getTime() + 210_000);
    expect(res.body.lot.endsAt).toBe(expectedEnd.toISOString());
    expect(res.body.lot.extendedMs).toBe(2 * MIN);
    const row = await lotRow(lot.id);
    expect([row.endsAt.toISOString(), row.extendedMs]).toEqual([expectedEnd.toISOString(), 2 * MIN]);
    expect(row.originalEndsAt.toISOString()).toBe(new Date(T0.getTime() + 90_000).toISOString());
    // the room is told (BR-TIME-03), after the bid event
    expect(toLot.mock.calls.map((c) => c[1])).toEqual([EVT.BID, EVT.EXTENDED]);
    expect(toLot.mock.calls[0][2]).toMatchObject({ endsAt: expectedEnd.toISOString() });
    expect(toLot.mock.calls[1][2]).toEqual({ lotId: lot.id, endsAt: expectedEnd.toISOString(), extendedMs: 2 * MIN, addedMs: 2 * MIN, serverNow: T0.toISOString() });
    // BR-AUD-07: the extension is part of the audited history, and the chain is intact
    const view = await t.app.get(AuditService).getAuditView(lot.id);
    expect(view.status).toBe('INTACT');
    expect(view.entries.map((e) => e.type)).toEqual(['BID', 'EXTENSION']);
    expect(view.entries[1].meta).toEqual({ addedMs: 2 * MIN, extendedMs: 2 * MIN, endsAt: expectedEnd.toISOString() });
  });

  it('a bid with 5:00 left leaves the end unchanged and emits no extension', async () => {
    const endsAt = new Date(T0.getTime() + 5 * MIN);
    const lot = await createLot(t, { endsAt });
    const a = await createBidder(t, 1000);
    const toLot = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');
    const res = await bidHttp(a, lot.id, 100);
    expect(res.status).toBe(201);
    expect(res.body.lot.endsAt).toBe(endsAt.toISOString());
    expect((await lotRow(lot.id)).extendedMs).toBe(0);
    expect(toLot.mock.calls.map((c) => c[1])).toEqual([EVT.BID]);
    expect((await t.app.get(AuditService).getAuditView(lot.id)).entries.map((e) => e.type)).toEqual(['BID']);
  });

  it('the window is inclusive at exactly 2:00 left and exclusive at 2:00.001', async () => {
    const [inside, outside] = [await createLot(t, { endsAt: new Date(T0.getTime() + RULES.EXTENSION_WINDOW_MS) }), await createLot(t, { endsAt: new Date(T0.getTime() + RULES.EXTENSION_WINDOW_MS + 1) })];
    const a = await createBidder(t, 1000);
    expect((await bidHttp(a, inside.id, 100)).status).toBe(201);
    expect((await bidHttp(a, outside.id, 100)).status).toBe(201);
    expect((await lotRow(inside.id)).extendedMs).toBe(2 * MIN);
    expect((await lotRow(outside.id)).extendedMs).toBe(0);
  });

  it('extensions stack +2 min up to 10 min; after that the end stops moving but bids are still accepted (BR-TIME-02)', async () => {
    const original = new Date(T0.getTime() + MIN);
    const lot = await createLot(t, { endsAt: original });
    const [a, b] = [await createBidder(t, 100_000), await createBidder(t, 100_000)];
    const toLot = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');

    let amount = 100;
    const bid = async (who: typeof a) => {
      const res = await bidHttp(who, lot.id, amount);
      amount += 10;
      return res;
    };
    for (let i = 1; i <= 5; i++) {
      const res = await bid(i % 2 ? a : b);
      expect(res.status).toBe(201);
      expect(res.body.lot.extendedMs).toBe(i * 2 * MIN);
      expect(new Date(res.body.lot.endsAt).getTime()).toBe(original.getTime() + i * 2 * MIN);
      // the end is 3 min away after an extension: move into the window again (1 min left)
      clock.setNow(new Date(new Date(res.body.lot.endsAt).getTime() - MIN));
    }
    const capped = await lotRow(lot.id);
    expect(capped.extendedMs).toBe(RULES.MAX_TOTAL_EXTENSION_MS);
    const finalEnd = capped.endsAt.getTime();
    expect(finalEnd).toBe(original.getTime() + RULES.MAX_TOTAL_EXTENSION_MS);

    // inside the window but past the cap: accepted, end fixed
    const res = await bid(b); // a leads after the 5th bid
    expect(res.status).toBe(201);
    expect(new Date(res.body.lot.endsAt).getTime()).toBe(finalEnd);
    expect((await lotRow(lot.id)).extendedMs).toBe(RULES.MAX_TOTAL_EXTENSION_MS);
    expect(res.body.lot.bidCount).toBe(6);

    expect(toLot.mock.calls.filter((c) => c[1] === EVT.EXTENDED)).toHaveLength(5);
    const view = await t.app.get(AuditService).getAuditView(lot.id);
    expect(view.status).toBe('INTACT');
    expect(view.entries.filter((e) => e.type === 'EXTENSION')).toHaveLength(5);
    expect(view.entries.filter((e) => e.type === 'BID')).toHaveLength(6);

    // the end is still exclusive after the extensions
    clock.setNow(new Date(finalEnd));
    const late = await bid(a);
    expect(late.body.code).toBe('BID_LOT_ENDED');
  });

  it('the last extension is trimmed to the remaining budget (never above 10 min in total)', async () => {
    const lot = await createLot(t, { endsAt: new Date(T0.getTime() + MIN) });
    await t.prisma.lot.update({ where: { id: lot.id }, data: { extendedMs: 9 * MIN } });
    const a = await createBidder(t, 1000);
    const res = await bidHttp(a, lot.id, 100);
    expect(res.status).toBe(201);
    expect(res.body.lot.extendedMs).toBe(10 * MIN);
    expect(new Date(res.body.lot.endsAt).getTime()).toBe(T0.getTime() + MIN + MIN);
  });

  it('refused bids never extend the lot', async () => {
    const endsAt = new Date(T0.getTime() + 30_000);
    const lot = await createLot(t, { endsAt });
    const poor = await createBidder(t, 10);
    expect((await bidHttp(poor, lot.id, 100)).body.code).toBe('BID_INSUFFICIENT_BALANCE');
    expect((await bidHttp(poor, lot.id, 50)).body.code).toBe('BID_BELOW_MINIMUM');
    const row = await lotRow(lot.id);
    expect([row.endsAt.toISOString(), row.extendedMs]).toEqual([endsAt.toISOString(), 0]);
    expect(await t.prisma.auditEntry.count({ where: { lotId: lot.id } })).toBe(0);
  });
});
