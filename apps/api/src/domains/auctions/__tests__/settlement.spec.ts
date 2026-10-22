import { EVT } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { AuditService } from '../../audit/application/audit.service';
import { PaymentsService } from '../../payments/application/payments.service';
import { RealtimeService } from '../../realtime/application/realtime.service';
import { SettlementService } from '../application/settlement/settlement.service';
import { MIN } from './lots-support';
import { People, liveLot, passEnd, people, wallet } from './settlement-support';

describe('settlement: closing a lot (F08, BR-SETTLE-01..05, BR-TIME-05, UC15)', () => {
  let t: TestApp;
  let p: People;
  let settlement: SettlementService;
  let emitLot: jest.SpyInstance;
  let emitUser: jest.SpyInstance;

  beforeAll(async () => {
    t = await createTestApp();
    settlement = t.app.get(SettlementService);
    const rt = t.app.get(RealtimeService);
    emitLot = jest.spyOn(rt, 'emitToLot');
    emitUser = jest.spyOn(rt, 'emitToUser');
  });
  afterAll(async () => { await t.close(); });
  beforeEach(async () => {
    jest.restoreAllMocks();
    emitLot = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');
    emitUser = jest.spyOn(t.app.get(RealtimeService), 'emitToUser');
    t.clock.reset();
    await t.prisma.lot.deleteMany(); // cascades bids, audit and receipts: closeDueLots counts must be exact
    p = await people(t);
  });

  it('BR-SETTLE-01/05: the winner pays the final amount, committed is released and the seller receives 100%', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3500] }); // bidder 0 outbid, bidder 1 leads with 3500
    const [loser, winner] = p.bidders.map((b) => b.user.id);
    const before = { w: await wallet(t, winner), l: await wallet(t, loser), s: await wallet(t, p.seller.user.id) };
    expect(before.w).toMatchObject({ totalCents: 100_000, committedCents: 3500 });
    passEnd(t);

    expect(await settlement.closeLot(fx.lotId)).toBe(true);

    expect(await wallet(t, winner)).toMatchObject({ totalCents: 100_000 - 3500, committedCents: 0 });
    expect(await wallet(t, p.seller.user.id)).toMatchObject({ totalCents: before.s!.totalCents + 3500 }); // no commission
    expect(await wallet(t, loser)).toMatchObject({ totalCents: 100_000, committedCents: 0 });
    const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
    expect(lot).toMatchObject({ outcome: 'SOLD', winnerId: winner, finalCents: 3500 });
    expect(lot.closedAt).not.toBeNull();
    const entries = await t.prisma.walletEntry.findMany({ where: { lotId: fx.lotId }, orderBy: { createdAt: 'asc' } });
    expect(entries.map((e) => `${e.userId === winner ? 'W' : 'S'}:${e.type}:${e.amountCents}`).sort()).toEqual(['S:SETTLEMENT_CREDIT:3500', 'W:SETTLEMENT_DEBIT:3500']);
  });

  it('BR-SETTLE-01 / BR-AUD-04: issues the receipt with an unguessable code and the chain head after CLOSED; the audit stays INTACT', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3500, 4000] }); // bidders alternate 0,1,0: bidder 0 wins
    passEnd(t);
    await settlement.closeLot(fx.lotId);

    const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
    const receipt = await t.prisma.receipt.findUniqueOrThrow({ where: { lotId: fx.lotId } });
    expect(receipt.code).toMatch(/^[A-Z2-9]{12}$/);
    expect(receipt).toMatchObject({ winnerId: p.bidders[0].user.id, sellerId: p.seller.user.id, amountCents: 4000, bidCount: 3 });
    expect(receipt.chainHead).toBe(lot.chainHead);
    const last = await t.prisma.auditEntry.findFirstOrThrow({ where: { lotId: fx.lotId }, orderBy: { seq: 'desc' } });
    expect(last).toMatchObject({ type: 'CLOSED', hash: lot.chainHead });
    expect(last.payload).toMatchObject({ outcome: 'SOLD', winnerId: p.bidders[0].user.id, finalCents: 4000 });
    expect((await t.app.get(AuditService).verify(fx.lotId)).status).toBe('INTACT');
  });

  it('BR-SETTLE-02: a lot without bids closes UNSOLD, moves no money and issues no receipt', async () => {
    const fx = await liveLot(t, p, { bids: [] });
    const before = await t.prisma.wallet.findMany({ orderBy: { userId: 'asc' } });
    passEnd(t);
    expect(await settlement.closeLot(fx.lotId)).toBe(true);

    const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
    expect(lot).toMatchObject({ outcome: 'UNSOLD', winnerId: null, finalCents: null });
    expect(lot.closedAt).not.toBeNull();
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(0);
    expect(await t.prisma.walletEntry.count({ where: { lotId: fx.lotId } })).toBe(0);
    expect(await t.prisma.wallet.findMany({ orderBy: { userId: 'asc' } })).toEqual(before);
    const last = await t.prisma.auditEntry.findFirstOrThrow({ where: { lotId: fx.lotId }, orderBy: { seq: 'desc' } });
    expect(last).toMatchObject({ type: 'CLOSED', hash: lot.chainHead });
    expect(last.payload).toMatchObject({ outcome: 'UNSOLD', winnerId: null, finalCents: null });
    expect((await t.app.get(AuditService).verify(fx.lotId)).status).toBe('INTACT');
    expect(emitUser).not.toHaveBeenCalled();
    expect(emitLot).toHaveBeenCalledWith(fx.lotId, EVT.CLOSED, expect.objectContaining({ lotId: fx.lotId, outcome: 'UNSOLD', finalCents: null, winnerPseudonym: null }));
  });

  it('does nothing before the end, for a cancelled lot and for an unknown id', async () => {
    const live = await liveLot(t, p, { bids: [2000] });
    const cancelled = await liveLot(t, p, { steps: [{ kind: 'bid', bidder: 0, amountCents: 2000 }, { kind: 'cancel' }] });
    expect(await settlement.closeLot(live.lotId)).toBe(false); // still live
    passEnd(t);
    expect(await settlement.closeLot(cancelled.lotId)).toBe(false);
    expect(await settlement.closeLot('00000000-0000-0000-0000-000000000000')).toBe(false);
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: cancelled.lotId } })).closedAt).toBeNull();
    expect(await t.prisma.lot.findUniqueOrThrow({ where: { id: live.lotId } })).toMatchObject({ closedAt: null, outcome: null });
  });

  it('BR-TIME-01: an extended lot only closes at its NEW end', async () => {
    const fx = await liveLot(t, p, { steps: [{ kind: 'bid', bidder: 1, amountCents: 2000 }, { kind: 'extend', addedMs: 2 * MIN }] });
    passEnd(t); // past the original end, 1 s
    expect(await settlement.closeLot(fx.lotId)).toBe(false);
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).closedAt).toBeNull();
    t.clock.advance(2 * MIN); // past the new end
    expect(await settlement.closeLot(fx.lotId)).toBe(true);
    expect(await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).toMatchObject({ outcome: 'SOLD', finalCents: 2000 });
  });

  it('BR-SETTLE-03: closing twice (sequential) settles once', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3000] });
    passEnd(t);
    expect(await settlement.closeLot(fx.lotId)).toBe(true);
    expect(await settlement.closeLot(fx.lotId)).toBe(false);
    expect(await settlement.closeDueLots()).toBe(0);
    expect(await wallet(t, p.seller.user.id)).toMatchObject({ totalCents: 3000 });
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(1);
    expect(await t.prisma.auditEntry.count({ where: { lotId: fx.lotId, type: 'CLOSED' } })).toBe(1);
    expect(await t.prisma.walletEntry.count({ where: { lotId: fx.lotId, type: 'SETTLEMENT_DEBIT' } })).toBe(1);
  });

  it('BR-SETTLE-03: concurrent closes settle exactly once', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3000] });
    passEnd(t);
    const results = await Promise.all([1, 2, 3, 4, 5].map((i) => (i % 2 ? settlement.closeLot(fx.lotId) : settlement.closeDueLots().then((n) => n > 0))));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await wallet(t, p.seller.user.id)).toMatchObject({ totalCents: 3000 });
    expect(await wallet(t, p.bidders[1].user.id)).toMatchObject({ totalCents: 97_000, committedCents: 0 });
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(1);
    expect(await t.prisma.auditEntry.count({ where: { lotId: fx.lotId, type: 'CLOSED' } })).toBe(1);
    expect(emitLot.mock.calls.filter(([, evt]) => evt === EVT.CLOSED)).toHaveLength(1);
  });

  it('closeDueLots returns how many lots it closed and ignores lots that are not due', async () => {
    const sold = await liveLot(t, p, { bids: [2000] });
    const unsold = await liveLot(t, p, { bids: [] });
    passEnd(t);
    const notDue = await liveLot(t, p, { bids: [2500] }); // created after the jump: ends in 1 h
    expect(await settlement.closeDueLots()).toBe(2);
    expect(await settlement.closeDueLots()).toBe(0);
    for (const id of [sold.lotId, unsold.lotId]) expect((await t.prisma.lot.findUniqueOrThrow({ where: { id } })).closedAt).not.toBeNull();
    expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: notDue.lotId } })).closedAt).toBeNull();
  });

  it('BR-TIME-05: a lot closed long after its end (downtime) closes correctly with the data it has', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3000] });
    t.clock.advance(48 * 60 * MIN); // the server was "down" for two days
    expect(await settlement.closeDueLots()).toBe(1);
    const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
    expect(lot).toMatchObject({ outcome: 'SOLD', finalCents: 3000, winnerId: p.bidders[1].user.id });
    expect(lot.closedAt!.getTime()).toBeGreaterThan(lot.endsAt.getTime());
    expect(await wallet(t, p.seller.user.id)).toMatchObject({ totalCents: 3000 });
    expect((await t.app.get(AuditService).verify(fx.lotId)).status).toBe('INTACT');
  });

  it('events: lot:closed and wallet updates are emitted after the commit, to the lot room and to winner and seller', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3000] });
    passEnd(t);
    await settlement.closeLot(fx.lotId);
    const closed = emitLot.mock.calls.filter(([, evt]) => evt === EVT.CLOSED);
    expect(closed).toHaveLength(1);
    expect(closed[0][0]).toBe(fx.lotId);
    expect(closed[0][2]).toMatchObject({ lotId: fx.lotId, outcome: 'SOLD', finalCents: 3000, winnerPseudonym: expect.stringMatching(/^[0-9A-F]{4}$/), serverNow: expect.any(String) });
    const walletTargets = emitUser.mock.calls.filter(([, evt]) => evt === EVT.WALLET).map(([uid]) => uid).sort();
    expect(walletTargets).toEqual([p.bidders[1].user.id, p.seller.user.id].sort());
    const toSeller = emitUser.mock.calls.find(([uid]) => uid === p.seller.user.id);
    expect(toSeller![2]).toMatchObject({ totalCents: 3000 });
  });

  it('BR-SETTLE-03: all-or-nothing - if the payment fails nothing is persisted and no event is emitted; the retry succeeds', async () => {
    const fx = await liveLot(t, p, { bids: [2000, 3000] });
    passEnd(t);
    jest.spyOn(t.app.get(PaymentsService), 'settle').mockRejectedValueOnce(new Error('boom'));

    await expect(settlement.closeLot(fx.lotId)).rejects.toThrow('boom');
    expect(await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } })).toMatchObject({ closedAt: null, outcome: null });
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(0);
    expect(await t.prisma.auditEntry.count({ where: { lotId: fx.lotId, type: 'CLOSED' } })).toBe(0);
    expect(emitLot).not.toHaveBeenCalledWith(fx.lotId, EVT.CLOSED, expect.anything());
    expect(emitUser).not.toHaveBeenCalled();

    expect(await settlement.closeLot(fx.lotId)).toBe(true);
    expect(await t.prisma.receipt.count({ where: { lotId: fx.lotId } })).toBe(1);
  });

  it('closeDueLots keeps going when one lot fails', async () => {
    const a = await liveLot(t, p, { bids: [2000] });
    const b = await liveLot(t, p, { bids: [] });
    passEnd(t);
    jest.spyOn(t.app.get(PaymentsService), 'settle').mockRejectedValueOnce(new Error('boom'));
    expect(await settlement.closeDueLots()).toBe(1); // the unsold one closes, the failed one is retried later
    expect(await settlement.closeDueLots()).toBe(1);
    for (const id of [a.lotId, b.lotId]) expect((await t.prisma.lot.findUniqueOrThrow({ where: { id } })).closedAt).not.toBeNull();
  });
});
