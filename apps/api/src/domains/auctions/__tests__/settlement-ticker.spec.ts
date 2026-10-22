import { EVT } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { RealtimeService } from '../../realtime/application/realtime.service';
import { SettlementTicker } from '../application/settlement/settlement.ticker';
import { HOUR, MIN, seedLot } from './lots-support';
import { liveLot, people, wallet } from './settlement-support';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => Promise<boolean>, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await cond()) return;
    await sleep(100);
  }
  throw new Error('condition not met in time');
}

describe('settlement: automatic ticker (BR-TIME-05, F08)', () => {
  const previous = process.env.SETTLEMENT_TICKER;
  let t: TestApp;
  afterEach(async () => {
    await t.close();
    if (previous === undefined) delete process.env.SETTLEMENT_TICKER;
    else process.env.SETTLEMENT_TICKER = previous;
  });

  it('is disabled when SETTLEMENT_TICKER=0 (default in tests)', async () => {
    t = await createTestApp({ SETTLEMENT_TICKER: '0' });
    const p = await people(t);
    const fx = await liveLot(t, p, { bids: [2000] });
    t.clock.advance(HOUR + 1000);
    await sleep(1500);
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).closedAt).toBeNull();
  });

  it('BR-TIME-05: closes a due lot on its own with nobody connected, and opens a scheduled lot exactly once', async () => {
    t = await createTestApp({ SETTLEMENT_TICKER: '1' });
    const emitLot = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');
    const p = await people(t);
    const fx = await liveLot(t, p, { bids: [2000, 3000] });
    const scheduled = await seedLot(t, p.seller.user.id, { startsInMs: 10 * MIN, endsInMs: 3 * HOUR });
    await sleep(1200); // at least one tick before the clock moves, so "last tick" is known

    t.clock.advance(HOUR + 20 * MIN); // lot ended; the scheduled lot has started and is still live

    await waitFor(async () => (await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).closedAt != null);
    expect(await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).toMatchObject({ outcome: 'SOLD', finalCents: 3000 });
    expect(await wallet(t, p.seller.user.id)).toMatchObject({ totalCents: 3000 });
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(1);

    await sleep(2500); // several more ticks: nothing is repeated
    const opened = emitLot.mock.calls.filter(([id, evt]) => id === scheduled.id && evt === EVT.OPENED);
    expect(opened).toHaveLength(1);
    expect(opened[0][2]).toMatchObject({ lotId: scheduled.id, serverNow: expect.any(String) });
    expect(emitLot.mock.calls.filter(([id, evt]) => id === fx.lotId && evt === EVT.CLOSED)).toHaveLength(1);
    expect(await t.prisma.walletEntry.count({ where: { lotId: fx.lotId, type: 'SETTLEMENT_DEBIT' } })).toBe(1);
  });

  it('BR-TIME-05: catches up at boot - a lot that ended while the server was down is closed when the app starts', async () => {
    // First "run": no ticker, so the lot ends unattended.
    t = await createTestApp({ SETTLEMENT_TICKER: '0' });
    const p = await people(t);
    const fx = await liveLot(t, p, { bids: [2500] });
    t.clock.advance(6 * HOUR);
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).closedAt).toBeNull();

    // "Restart": the bootstrap hook runs the catch-up pass.
    process.env.SETTLEMENT_TICKER = '1';
    await t.app.get(SettlementTicker).onApplicationBootstrap();
    t.app.get(SettlementTicker).onModuleDestroy();
    process.env.SETTLEMENT_TICKER = '0';

    expect(await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).toMatchObject({ outcome: 'SOLD', finalCents: 2500 });
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(1);
  });

  it('skips overlapping passes', async () => {
    t = await createTestApp({ SETTLEMENT_TICKER: '0' });
    const ticker = t.app.get(SettlementTicker);
    const settlement = (ticker as any).settlement;
    let calls = 0;
    jest.spyOn(settlement, 'closeDueLots').mockImplementation(async () => { calls++; await sleep(300); return 0; });
    await Promise.all([ticker.tick(), ticker.tick(), ticker.tick()]);
    expect(calls).toBe(1);
    await ticker.tick();
    expect(calls).toBe(2);
  });
});
