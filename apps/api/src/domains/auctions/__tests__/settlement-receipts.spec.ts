import { MyBidItem, Page, ReceiptView } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { SettlementService } from '../application/settlement/settlement.service';
import { HOUR, MIN, seedLot } from './lots-support';
import { LOSER_NAME, People, SELLER_NAME, WINNER_NAME, liveLot, passEnd, people } from './settlement-support';

describe('settlement: receipts and my bids (F09, BR-SETTLE-06, BR-PRIV-01, UC16, UC17)', () => {
  let t: TestApp;
  let p: People;
  let settlement: SettlementService;
  beforeAll(async () => {
    t = await createTestApp();
    settlement = t.app.get(SettlementService);
  });
  afterAll(async () => { await t.close(); });
  beforeEach(async () => {
    t.clock.reset();
    await t.prisma.lot.deleteMany();
    p = await people(t);
  });

  const asWinner = () => p.bidders[1];
  const asLoser = () => p.bidders[0];
  const myBids = async (who: { agent: { get: (u: string) => any } }, tab?: string, page?: number) =>
    (await who.agent.get(`/api/me/bids?${tab ? `tab=${tab}&` : ''}${page ? `page=${page}` : ''}`).expect(200)).body as Page<MyBidItem>;

  describe('GET /receipts/:code', () => {
    async function soldReceipt() {
      const fx = await liveLot(t, p, { bids: [2000, 3500] });
      passEnd(t);
      await settlement.closeLot(fx.lotId);
      const receipt = await t.prisma.receipt.findUniqueOrThrow({ where: { lotId: fx.lotId } });
      return { fx, receipt };
    }

    it('BR-SETTLE-06: is public (no session) and returns the item, amount, date, seller, pseudonymous winner, bid count and fingerprint', async () => {
      const { fx, receipt } = await soldReceipt();
      const res = await t.http().get(`/api/receipts/${receipt.code}`).expect(200);
      const body = res.body as ReceiptView;
      expect(body).toEqual({
        code: receipt.code,
        lotId: fx.lotId,
        title: 'Test lot',
        subtitle: 'Test subtitle',
        imageUrl: null,
        finalCents: 3500,
        issuedAt: receipt.issuedAt.toISOString(),
        sellerName: SELLER_NAME,
        winnerPseudonym: expect.stringMatching(/^[0-9A-F]{4}$/),
        bidCount: 2,
        source: 'test',
        chainHead: receipt.chainHead,
      });
      const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: fx.lotId } });
      expect(body.chainHead).toBe(lot.chainHead);
    });

    it('BR-PRIV-01: never exposes the bidders names, e-mails or ids', async () => {
      const { receipt } = await soldReceipt();
      const raw = JSON.stringify((await t.http().get(`/api/receipts/${receipt.code}`).expect(200)).body);
      for (const b of p.bidders) {
        expect(raw).not.toContain(b.user.id);
        expect(raw).not.toContain(b.email);
      }
      expect(raw).not.toContain(WINNER_NAME);
      expect(raw).not.toContain(LOSER_NAME);
      expect(raw).not.toContain(p.seller.email);
      expect(raw).not.toContain(p.seller.user.id);
      expect(raw).not.toMatch(/winnerId|bidderId|sellerId|email/i);
    });

    it('answers RECEIPT_NOT_FOUND (404) for an unknown code', async () => {
      const res = await t.http().get('/api/receipts/DOESNOTEXIST').expect(404);
      expect(res.body.code ?? res.body.error?.code).toBe('RECEIPT_NOT_FOUND');
    });
  });

  describe('GET /me/bids', () => {
    it('access control: visitor 401, auctioneer 403', async () => {
      await t.http().get('/api/me/bids').expect(401);
      await p.seller.agent.get('/api/me/bids').expect(403);
    });

    it('rejects an unknown tab with a validation error', async () => {
      await asLoser().agent.get('/api/me/bids?tab=whatever').expect(400);
    });

    it('participating: open lots the user bid on, with LEADING / OUTBID, rank and own highest bid', async () => {
      const fx = await liveLot(t, p, { bids: [2000, 3000, 4000] }); // loser(0): 2000, 4000 | winner(1): 3000 -> loser leads
      const other = await signup(t, 'bidder');
      const leading = await myBids(asLoser());
      expect(leading.total).toBe(1);
      expect(leading.items[0]).toMatchObject({ id: fx.lotId, state: 'LIVE', viewerStatus: 'LEADING', rank: 1, myHighestCents: 4000, receiptCode: null, currentBidCents: 4000, bidCount: 3 });
      const outbid = await myBids(asWinner());
      expect(outbid.items[0]).toMatchObject({ id: fx.lotId, viewerStatus: 'OUTBID', rank: 2, myHighestCents: 3000, receiptCode: null });
      expect((await myBids(other, 'participating')).items).toEqual([]);
      expect(await myBids(asLoser(), 'history')).toMatchObject({ items: [], total: 0 });
    });

    it('history: ended lots - WON with the receipt code for the winner, LOST without it for the others', async () => {
      const fx = await liveLot(t, p, { bids: [2000, 3500] });
      passEnd(t);
      await settlement.closeLot(fx.lotId);
      const receipt = await t.prisma.receipt.findUniqueOrThrow({ where: { lotId: fx.lotId } });

      const won = await myBids(asWinner(), 'history');
      expect(won.items).toHaveLength(1);
      expect(won.items[0]).toMatchObject({ id: fx.lotId, state: 'ENDED', outcome: 'SOLD', finalCents: 3500, viewerStatus: 'WON', rank: 1, myHighestCents: 3500, receiptCode: receipt.code });
      expect(won.items[0].winnerPseudonym).toMatch(/^[0-9A-F]{4}$/);
      const lost = await myBids(asLoser(), 'history');
      expect(lost.items[0]).toMatchObject({ id: fx.lotId, viewerStatus: 'LOST', rank: 2, myHighestCents: 2000, receiptCode: null });
      expect((await myBids(asWinner(), 'participating')).items).toEqual([]);
      expect((await myBids(asLoser(), 'participating')).items).toEqual([]);
    });

    it('defaults to the participating tab and keeps cancelled lots out of both tabs', async () => {
      const live = await liveLot(t, p, { bids: [2000] });
      await liveLot(t, p, { steps: [{ kind: 'bid', bidder: 0, amountCents: 2000 }, { kind: 'cancel' }] });
      const res = await myBids(asLoser());
      expect(res.items.map((i) => i.id)).toEqual([live.lotId]);
      expect((await myBids(asLoser(), 'history')).items).toEqual([]);
    });

    it('a lot that passed its end but is not closed yet is already in history (derived state, BR-LOT-05)', async () => {
      const fx = await liveLot(t, p, { bids: [2000, 3000] });
      passEnd(t); // no closeLot: the ticker has not run yet
      expect((await myBids(asLoser(), 'participating')).items).toEqual([]);
      const history = await myBids(asLoser(), 'history');
      expect(history.items[0]).toMatchObject({ id: fx.lotId, state: 'ENDED', viewerStatus: 'LOST' });
    });

    it('lists newest first (by the user latest bid) and paginates', async () => {
      const bidder = p.bidders[0].user.id;
      const base = t.clock.now().getTime();
      for (let i = 1; i <= 13; i++) {
        const lot = await seedLot(t, p.seller.user.id, { title: `Lot ${i}`, currentBidCents: 1000 + i, endsInMs: HOUR });
        await t.prisma.lot.update({ where: { id: lot.id }, data: { leaderId: bidder, bidCount: 1 } });
        await t.prisma.bid.create({ data: { lotId: lot.id, seq: 1, bidderId: bidder, amountCents: 1000 + i, createdAt: new Date(base - (20 - i) * MIN) } });
      }
      const first = await myBids(asLoser(), 'participating', 1);
      expect(first).toMatchObject({ page: 1, pageSize: 12, total: 13 });
      expect(first.items).toHaveLength(12);
      expect(first.items[0].title).toBe('Lot 13');
      expect(first.items[11].title).toBe('Lot 2');
      const second = await myBids(asLoser(), 'participating', 2);
      expect(second.items.map((i) => i.title)).toEqual(['Lot 1']);
      expect(second.items[0]).toMatchObject({ viewerStatus: 'LEADING', rank: 1, myHighestCents: 1001 });
      const beyond = await myBids(asLoser(), 'participating', 3);
      expect(beyond).toMatchObject({ items: [], total: 13, page: 3 });
    });
  });
});
