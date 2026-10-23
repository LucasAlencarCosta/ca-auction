import { EVT, ERRORS, PlaceBidResult } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { pseudonymFor } from '../../../shared/pseudonym';
import { AuditService } from '../../audit/application/audit.service';
import { RealtimeService } from '../../realtime/application/realtime.service';
import { BiddingService } from '../application/bidding/bidding.service';
import { MIN, T0, bidHttp, createBidder, createLot, freezeClock, wallet } from './bidding.test-kit';

/** F06 acceptance scenario + refusals (BR-BID-01..11, BR-WALLET-03..06, BR-AUD-07; UC12, UC13). Starting bid 100, increment 10. */
describe('bidding engine: bids and refusals', () => {
  let t: TestApp;
  let clock: ReturnType<typeof freezeClock>;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });
  beforeEach(() => { clock = freezeClock(t); });
  afterEach(() => { clock.restore(); jest.restoreAllMocks(); });

  const refused = (res: { status: number; body: any }, code: keyof typeof ERRORS) => {
    expect(res.body.code).toBe(code);
    expect(res.status).toBe(ERRORS[code].status);
  };
  const bidCount = (lotId: string) => t.prisma.bid.count({ where: { lotId } });

  it('F06 acceptance scenario, step by step (BR-BID-02/03/04/07, BR-WALLET-03/04/05)', async () => {
    const lot = await createLot(t);
    const a = await createBidder(t, 100); // exactly 100 in total
    const b = await createBidder(t, 1000);

    // A 90 -> below the starting bid
    let res = await bidHttp(a, lot.id, 90);
    refused(res, 'BID_BELOW_MINIMUM');
    expect(res.body.data).toEqual({ minNextBidCents: 100, currentBidCents: null });
    expect(await bidCount(lot.id)).toBe(0);
    expect(await wallet(t, a.user.id)).toEqual({ total: 100, committed: 0, available: 100 });

    // A 100 -> accepted and committed (BR-WALLET-03)
    res = await bidHttp(a, lot.id, 100);
    expect(res.status).toBe(201);
    const ok = res.body as PlaceBidResult;
    expect(ok.bid).toEqual({ seq: 1, pseudonym: pseudonymFor(lot.id, a.user.id), amountCents: 100, at: T0.toISOString() });
    expect(ok.lot.currentBidCents).toBe(100);
    expect(ok.lot.minNextBidCents).toBe(110);
    expect(ok.lot.viewer?.status).toBe('LEADING');
    expect(ok.wallet).toEqual({ totalCents: 100, committedCents: 100, availableCents: 0 });

    // A 150 -> already leading (BR-BID-04: not even to raise)
    res = await bidHttp(a, lot.id, 150);
    refused(res, 'BID_ALREADY_LEADING');
    expect(res.body.data).toEqual({ currentBidCents: 100 });

    // B 105 -> below the minimum 110
    res = await bidHttp(b, lot.id, 105);
    refused(res, 'BID_BELOW_MINIMUM');
    expect(res.body.data).toEqual({ minNextBidCents: 110, currentBidCents: 100 });

    // B 110 -> accepted; A's committed amount goes back to available (BR-WALLET-04)
    res = await bidHttp(b, lot.id, 110);
    expect(res.status).toBe(201);
    expect(res.body.bid.seq).toBe(2);
    expect(res.body.wallet).toEqual({ totalCents: 1000, committedCents: 110, availableCents: 890 });
    expect(await wallet(t, a.user.id)).toEqual({ total: 100, committed: 0, available: 100 });

    // A (100 available) 120 -> insufficient balance (BR-WALLET-05)
    res = await bidHttp(a, lot.id, 120);
    refused(res, 'BID_INSUFFICIENT_BALANCE');
    expect(res.body.data).toEqual({ availableCents: 100, missingCents: 20 });

    // refusals never enter the history nor move balances (BR-BID-06)
    expect(await bidCount(lot.id)).toBe(2);
    expect(await wallet(t, a.user.id)).toEqual({ total: 100, committed: 0, available: 100 });
    expect(await wallet(t, b.user.id)).toEqual({ total: 1000, committed: 110, available: 890 });
    const lotRow = await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } });
    expect([lotRow.currentBidCents, lotRow.leaderId, lotRow.bidCount]).toEqual([110, b.user.id, 2]);
  });

  it('an amount released after being outbid in the same lot counts as available (BR-WALLET-05)', async () => {
    const lot = await createLot(t);
    const a = await createBidder(t, 130);
    const b = await createBidder(t, 1000);
    expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
    expect(await wallet(t, a.user.id)).toEqual({ total: 130, committed: 100, available: 30 });
    expect((await bidHttp(b, lot.id, 110)).status).toBe(201);
    // A would have only 30 available if the 100 were still committed; the FULL 120 fits once it is released
    const res = await bidHttp(a, lot.id, 120);
    expect(res.status).toBe(201);
    expect(res.body.wallet).toEqual({ totalCents: 130, committedCents: 120, availableCents: 10 });
    expect(await wallet(t, b.user.id)).toEqual({ total: 1000, committed: 0, available: 1000 });
  });

  it('a leader change releases exactly the previous leader amount, ledger included (BR-WALLET-04/07)', async () => {
    const lot = await createLot(t, { title: 'Ledger lot' });
    const [a, b, c] = [await createBidder(t, 500), await createBidder(t, 500), await createBidder(t, 500)];
    for (const [who, amount] of [[a, 100], [b, 110], [c, 130], [a, 200]] as const) {
      expect((await bidHttp(who, lot.id, amount)).status).toBe(201);
    }
    expect(await wallet(t, a.user.id)).toEqual({ total: 500, committed: 200, available: 300 });
    expect(await wallet(t, b.user.id)).toEqual({ total: 500, committed: 0, available: 500 });
    expect(await wallet(t, c.user.id)).toEqual({ total: 500, committed: 0, available: 500 });
    const entries = await t.prisma.walletEntry.findMany({ where: { userId: { in: [a.user.id, b.user.id, c.user.id] } }, orderBy: { createdAt: 'asc' } });
    const amounts = (userId: string, type: string) => entries.filter((e) => e.userId === userId && e.type === type).map((e) => e.amountCents);
    expect(amounts(a.user.id, 'COMMIT')).toEqual([100, 200]);
    expect(amounts(a.user.id, 'RELEASE')).toEqual([100]);
    expect(amounts(b.user.id, 'COMMIT')).toEqual([110]);
    expect(amounts(b.user.id, 'RELEASE')).toEqual([110]);
    expect(amounts(c.user.id, 'RELEASE')).toEqual([130]);
    expect(entries.every((e) => e.lotTitle === 'Ledger lot')).toBe(true);
  });

  it('a bidder cannot exceed the available balance across two lots (BR-WALLET-05/06)', async () => {
    const [lot1, lot2] = [await createLot(t), await createLot(t)];
    const a = await createBidder(t, 150);
    expect((await bidHttp(a, lot1.id, 100)).status).toBe(201);
    const res = await bidHttp(a, lot2.id, 100);
    refused(res, 'BID_INSUFFICIENT_BALANCE');
    expect(res.body.data).toEqual({ availableCents: 50, missingCents: 50 });
    expect(await wallet(t, a.user.id)).toEqual({ total: 150, committed: 100, available: 50 });
  });

  describe('decision order (BR-BID-07)', () => {
    it('lot state comes before "already leading", minimum and balance', async () => {
      const cancelled = await createLot(t, { cancelledAt: new Date(T0.getTime() - MIN) });
      const broke = await createBidder(t, 0);
      // below the minimum AND without balance, but the lot is cancelled: cancelled wins
      refused(await bidHttp(broke, cancelled.id, 1), 'BID_LOT_CANCELLED');
    });

    it('"already leading" comes before the minimum, and the minimum before the balance', async () => {
      const lot = await createLot(t);
      const a = await createBidder(t, 100);
      const broke = await createBidder(t, 0);
      expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
      refused(await bidHttp(a, lot.id, 90), 'BID_ALREADY_LEADING'); // also below the minimum
      refused(await bidHttp(broke, lot.id, 105), 'BID_BELOW_MINIMUM'); // also without balance
      refused(await bidHttp(broke, lot.id, 110), 'BID_INSUFFICIENT_BALANCE');
    });

    it('the amount shape is validated before everything, even on an unknown/cancelled lot (BID_INVALID_AMOUNT)', async () => {
      const cancelled = await createLot(t, { cancelledAt: new Date(T0.getTime() - MIN) });
      const a = await createBidder(t, 1000);
      for (const bad of [0, -10, 10.5, 2_147_483_648]) refused(await bidHttp(a, cancelled.id, bad), 'BID_INVALID_AMOUNT');
      refused(await bidHttp(a, '00000000-0000-0000-0000-000000000000', 0), 'BID_INVALID_AMOUNT');
    });
  });

  describe('lot state (BR-BID-01, BR-LOT-05)', () => {
    it('not started: BID_LOT_NOT_STARTED with startsAt; the start is inclusive', async () => {
      const startsAt = new Date(T0.getTime() + 10 * MIN);
      const lot = await createLot(t, { startsAt });
      const a = await createBidder(t, 1000);
      const res = await bidHttp(a, lot.id, 100);
      refused(res, 'BID_LOT_NOT_STARTED');
      expect(res.body.data).toEqual({ startsAt: startsAt.toISOString() });
      clock.setNow(startsAt); // exactly at the start: LIVE
      expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
    });

    it('ended: past the end, or closed even before the end', async () => {
      const a = await createBidder(t, 1000);
      const past = await createLot(t, { startsAt: new Date(T0.getTime() - 2 * MIN * 60), endsAt: new Date(T0.getTime() - MIN) });
      refused(await bidHttp(a, past.id, 100), 'BID_LOT_ENDED');
      const closed = await createLot(t, { closedAt: new Date(T0.getTime() - MIN) });
      refused(await bidHttp(a, closed.id, 100), 'BID_LOT_ENDED');
    });

    it('the end is EXCLUSIVE: a bid at exactly endsAt is refused, 1 ms earlier is accepted', async () => {
      const endsAt = new Date(T0.getTime() + 10 * MIN);
      const a = await createBidder(t, 1000);
      const lot = await createLot(t, { endsAt });
      clock.setNow(endsAt);
      refused(await bidHttp(a, lot.id, 100), 'BID_LOT_ENDED');
      clock.setNow(new Date(endsAt.getTime() - 1));
      expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
    });

    it('cancelled: BID_LOT_CANCELLED', async () => {
      const lot = await createLot(t, { cancelledAt: new Date(T0.getTime() - MIN) });
      refused(await bidHttp(await createBidder(t, 1000), lot.id, 100), 'BID_LOT_CANCELLED');
    });

    it('unknown lot: LOT_NOT_FOUND', async () => {
      refused(await bidHttp(await createBidder(t, 1000), '00000000-0000-0000-0000-000000000000', 100), 'LOT_NOT_FOUND');
    });
  });

  describe('who may bid (BR-BID-05, BR-RBAC)', () => {
    it('a visitor gets AUTH_REQUIRED', async () => {
      const lot = await createLot(t);
      refused(await t.http().post(`/api/lots/${lot.id}/bids`).send({ amountCents: 100 }), 'AUTH_REQUIRED');
    });

    it('an auctioneer gets BID_AUCTIONEER_NOT_ALLOWED and nothing changes', async () => {
      const lot = await createLot(t);
      const auctioneer = await signup(t, 'auctioneer');
      refused(await auctioneer.agent.post(`/api/lots/${lot.id}/bids`).send({ amountCents: 100 }), 'BID_AUCTIONEER_NOT_ALLOWED');
      expect(await bidCount(lot.id)).toBe(0);
    });

    it('a signed-in user of another role without bid.place gets FORBIDDEN', async () => {
      const lot = await createLot(t);
      const role = await t.prisma.role.create({ data: { name: 'observer' } });
      const user = await t.prisma.user.create({ data: { email: 'observer@test.com', passwordHash: 'x', displayName: 'Observer', roleId: role.id } });
      await expect(t.app.get(BiddingService).placeBid(user.id, lot.id, 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('BR-RBAC-01: the auctioneer message is chosen by permission (lot.create without bid.place), never by role name', async () => {
      const lot = await createLot(t);
      const permission = await t.prisma.permission.findUniqueOrThrow({ where: { key: 'lot.create' } });
      const role = await t.prisma.role.create({ data: { name: 'consignor' } }); // not named "auctioneer"
      await t.prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
      const user = await t.prisma.user.create({ data: { email: 'consignor@test.com', passwordHash: 'x', displayName: 'Consignor', roleId: role.id } });
      await expect(t.app.get(BiddingService).placeBid(user.id, lot.id, 100)).rejects.toMatchObject({ code: 'BID_AUCTIONEER_NOT_ALLOWED' });
    });

    it('a user id that does not exist is treated as not signed in', async () => {
      const lot = await createLot(t);
      await expect(t.app.get(BiddingService).placeBid('ghost', lot.id, 100)).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    });
  });

  describe('input', () => {
    it('invalid amounts: BID_INVALID_AMOUNT (zero, negative, fractional); non-numbers: VALIDATION_FAILED', async () => {
      const lot = await createLot(t);
      const a = await createBidder(t, 1000);
      for (const bad of [0, -1, 100.5]) refused(await bidHttp(a, lot.id, bad), 'BID_INVALID_AMOUNT');
      refused(await bidHttp(a, lot.id, '100'), 'VALIDATION_FAILED');
      refused(await a.agent.post(`/api/lots/${lot.id}/bids`).send({}), 'VALIDATION_FAILED');
      await expect(t.app.get(BiddingService).placeBid(a.user.id, lot.id, Number.NaN)).rejects.toMatchObject({ code: 'BID_INVALID_AMOUNT' });
      expect(await bidCount(lot.id)).toBe(0);
    });
  });

  describe('idempotency (BR-BID-09)', () => {
    it('repeating the same key returns the same bid, commits once and emits once', async () => {
      const lot = await createLot(t);
      const a = await createBidder(t, 1000);
      const spy = jest.spyOn(t.app.get(RealtimeService), 'emitToLot');
      const first = await bidHttp(a, lot.id, 100, 'key-double-click');
      const second = await bidHttp(a, lot.id, 100, 'key-double-click');
      expect([first.status, second.status]).toEqual([201, 201]);
      expect(second.body.bid).toEqual(first.body.bid);
      expect(await bidCount(lot.id)).toBe(1);
      expect(await wallet(t, a.user.id)).toEqual({ total: 1000, committed: 100, available: 900 });
      expect(await t.prisma.walletEntry.count({ where: { userId: a.user.id, type: 'COMMIT' } })).toBe(1);
      expect((await t.prisma.lot.findUniqueOrThrow({ where: { id: lot.id } })).bidCount).toBe(1);
      expect(spy.mock.calls.filter(([, evt]) => evt === EVT.BID)).toHaveLength(1);
    });

    it('a double click fired in parallel creates one bid', async () => {
      const lot = await createLot(t);
      const a = await createBidder(t, 1000);
      const bidding = t.app.get(BiddingService);
      const results = await Promise.all([1, 2, 3].map(() => bidding.placeBid(a.user.id, lot.id, 100, 'parallel-key-1')));
      expect(new Set(results.map((r) => r.bid.seq))).toEqual(new Set([1]));
      expect(await bidCount(lot.id)).toBe(1);
      expect(await wallet(t, a.user.id)).toEqual({ total: 1000, committed: 100, available: 900 });
    });

    it('a retry after being outbid still returns the ORIGINAL bid, without side effects', async () => {
      const lot = await createLot(t);
      const a = await createBidder(t, 1000);
      const b = await createBidder(t, 1000);
      const first = await bidHttp(a, lot.id, 100, 'key-retry-late');
      expect((await bidHttp(b, lot.id, 110)).status).toBe(201);
      const retry = await bidHttp(a, lot.id, 100, 'key-retry-late');
      expect(retry.status).toBe(201);
      expect(retry.body.bid).toEqual(first.body.bid);
      expect(retry.body.lot.currentBidCents).toBe(110); // the room is current, the bid is the original
      expect(await bidCount(lot.id)).toBe(2);
      expect(await wallet(t, a.user.id)).toEqual({ total: 1000, committed: 0, available: 1000 });
    });

    it('the same key on another lot is a different bid', async () => {
      const [l1, l2] = [await createLot(t), await createLot(t)];
      const a = await createBidder(t, 1000);
      expect((await bidHttp(a, l1.id, 100, 'shared-key-xx')).status).toBe(201);
      expect((await bidHttp(a, l2.id, 100, 'shared-key-xx')).status).toBe(201);
      expect(await wallet(t, a.user.id)).toEqual({ total: 1000, committed: 200, available: 800 });
    });
  });

  describe('events after commit (BR-TIME-03, realtime)', () => {
    it('emits lot:bid, lot:outbid and wallet:updated with the right payloads; nothing on refusal', async () => {
      const lot = await createLot(t, { title: 'Events lot' });
      const a = await createBidder(t, 1000);
      const b = await createBidder(t, 1000);
      const rt = t.app.get(RealtimeService);
      const toLot = jest.spyOn(rt, 'emitToLot');
      const toUser = jest.spyOn(rt, 'emitToUser');
      const seenInDb: Promise<number>[] = [];
      toLot.mockImplementation(() => { seenInDb.push(t.prisma.bid.count({ where: { lotId: lot.id } })); }); // runs after the transaction commit

      expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
      expect(toLot).toHaveBeenCalledTimes(1);
      const [lotId, evt, payload] = toLot.mock.calls[0];
      expect(lotId).toBe(lot.id);
      expect(evt).toBe(EVT.BID);
      expect(payload).toEqual({
        lotId: lot.id,
        bid: { seq: 1, pseudonym: pseudonymFor(lot.id, a.user.id), amountCents: 100, at: T0.toISOString() },
        currentBidCents: 100,
        minNextBidCents: 110,
        bidCount: 1,
        leaderPseudonym: pseudonymFor(lot.id, a.user.id),
        endsAt: lot.endsAt.toISOString(),
        serverNow: T0.toISOString(),
      });
      expect(toUser.mock.calls).toEqual([[a.user.id, EVT.WALLET, { totalCents: 1000, committedCents: 100, availableCents: 900 }]]);
      expect(await Promise.all(seenInDb)).toEqual([1]); // the bid was already committed when the event went out

      toLot.mockClear();
      toUser.mockClear();
      expect((await bidHttp(b, lot.id, 110)).status).toBe(201);
      expect(toUser.mock.calls).toEqual(
        expect.arrayContaining([
          [a.user.id, EVT.OUTBID, { lotId: lot.id, title: 'Events lot', currentBidCents: 110 }],
          [b.user.id, EVT.WALLET, { totalCents: 1000, committedCents: 110, availableCents: 890 }],
          [a.user.id, EVT.WALLET, { totalCents: 1000, committedCents: 0, availableCents: 1000 }],
        ]),
      );
      expect(toUser.mock.calls).toHaveLength(3);
      expect(toLot.mock.calls.map((c) => c[1])).toEqual([EVT.BID]); // no extension: far from the end

      toLot.mockClear();
      toUser.mockClear();
      refused(await bidHttp(a, lot.id, 111), 'BID_BELOW_MINIMUM');
      expect(toLot).not.toHaveBeenCalled();
      expect(toUser).not.toHaveBeenCalled();
    });

    it('a failure while emitting does not undo or fail an accepted bid', async () => {
      const lot = await createLot(t);
      const a = await createBidder(t, 1000);
      jest.spyOn(t.app.get(RealtimeService), 'emitToLot').mockImplementation(() => { throw new Error('socket down'); });
      expect((await bidHttp(a, lot.id, 100)).status).toBe(201);
      expect(await bidCount(lot.id)).toBe(1);
    });
  });

  describe('history and audit (BR-BID-10/11, BR-AUD-04)', () => {
    it('bids get consecutive seq and the server time; the audit chain stays INTACT', async () => {
      const lot = await createLot(t);
      const [a, b] = [await createBidder(t, 5000), await createBidder(t, 5000)];
      for (const [who, amount] of [[a, 100], [b, 110], [a, 120], [b, 200]] as const) {
        clock.advance(1000);
        expect((await bidHttp(who, lot.id, amount)).status).toBe(201);
      }
      const bids = await t.prisma.bid.findMany({ where: { lotId: lot.id }, orderBy: { seq: 'asc' } });
      expect(bids.map((x) => x.seq)).toEqual([1, 2, 3, 4]);
      expect(bids.map((x) => x.createdAt.toISOString())).toEqual([1, 2, 3, 4].map((i) => new Date(T0.getTime() + i * 1000).toISOString()));
      const audit = t.app.get(AuditService);
      expect((await audit.verify(lot.id)).status).toBe('INTACT');
      const view = await audit.getAuditView(lot.id);
      expect(view.entries.map((e) => [e.type, e.amountCents])).toEqual([['BID', 100], ['BID', 110], ['BID', 120], ['BID', 200]]);
      // BR-BID-11: the ranking uses each bidder's highest bid; the response shows the viewer position
      const room = (await a.agent.get(`/api/lots/${lot.id}`).expect(200)).body;
      expect(room.viewer).toMatchObject({ status: 'OUTBID', rank: 2, myHighestCents: 120 });
    });
  });
});
