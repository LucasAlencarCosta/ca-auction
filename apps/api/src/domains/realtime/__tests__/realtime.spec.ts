import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';
import { EVT, LotRoom, SESSION_COOKIE, TURNSTILE_PASS_COOKIE, lotRoom, userRoom } from '@leiloes/shared';
import { createTestApp } from '../../../../test/app';
import { RealtimeService } from '../application/realtime.service';
import { parseLotId, readCookie } from '../domain/handshake';

type T = Awaited<ReturnType<typeof createTestApp>>;
type Err = Error & { data?: { code: string; message: string; data?: Record<string, unknown> } };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Realtime gateway (BR-PERF-03, BR-SEC-05, UC21)', () => {
  let t: T;
  let port: number;
  let realtime: RealtimeService;
  const sockets: Socket[] = [];
  const realFetch = global.fetch;
  let n = 0;

  beforeAll(async () => {
    t = await createTestApp({ TURNSTILE_ENFORCE: '0', TEST_MODE: '1' });
    await t.app.listen(0);
    port = (t.app.getHttpServer().address() as AddressInfo).port;
    realtime = t.app.get(RealtimeService);
  });
  afterAll(async () => { await t.close(); });
  beforeEach(() => { process.env.TURNSTILE_ENFORCE = '0'; });
  afterEach(() => {
    while (sockets.length) sockets.pop()!.disconnect();
    global.fetch = realFetch;
  });

  /** Registers a user over HTTP and returns the raw `session=...` cookie pair. */
  async function signup(role: 'bidder' | 'auctioneer' = 'bidder') {
    const res = await t.http().post('/api/auth/register')
      .send({ displayName: `RT User ${++n}`, email: `rt${n}_${Date.now()}@test.com`, password: 'secure-pass-1', role }).expect(201);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(';')[0];
    return { id: res.body.id as string, cookie };
  }

  async function createLot(sellerId: string) {
    const now = t.clock.now();
    return t.prisma.lot.create({
      data: {
        sellerId, source: 'scryfall', sourceItemId: `src-${++n}`, title: 'Realtime lot', subtitle: 'Sub', attributes: [], sourceUrl: 'https://example.com/x',
        startingBidCents: 1000, minIncrementCents: 100,
        startsAt: new Date(now.getTime() - 60_000), originalEndsAt: new Date(now.getTime() + 3_600_000), endsAt: new Date(now.getTime() + 3_600_000),
      },
    });
  }

  function connect(cookie?: string) {
    const s = io(`http://localhost:${port}`, {
      transports: ['websocket'], reconnection: false, forceNew: true, extraHeaders: cookie ? { cookie } : {},
    });
    sockets.push(s);
    return s;
  }
  const connected = (s: Socket) => new Promise<void>((res, rej) => { s.once('connect', () => res()); s.once('connect_error', rej); });
  const refused = (s: Socket) => new Promise<Err>((res, rej) => { s.once('connect_error', (e) => res(e as Err)); s.once('connect', () => rej(new Error('connected but should be refused'))); });
  const next = <P = any>(s: Socket, event: string, ms = 2000) => new Promise<P>((res, rej) => {
    const timer = setTimeout(() => rej(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (p: P) => { clearTimeout(timer); res(p); });
  });
  /** Resolves true when the event arrives within `ms`, false otherwise. */
  const arrives = (s: Socket, event: string, ms = 300) => new Promise<boolean>((res) => {
    const timer = setTimeout(() => { s.off(event, h); res(false); }, ms);
    const h = () => { clearTimeout(timer); res(true); };
    s.once(event, h);
  });
  async function join(s: Socket, lotId: string) {
    const snap = next<LotRoom>(s, EVT.SNAPSHOT);
    s.emit(EVT.JOIN, { lotId });
    return snap;
  }
  async function openSocket(cookie: string) {
    const s = connect(cookie);
    await connected(s);
    return s;
  }

  describe('handshake', () => {
    it('signed-in user connects and joins a lot, receiving the snapshot with viewer (BR-PERF-03)', async () => {
      const seller = await signup('auctioneer');
      const bidder = await signup();
      const lot = await createLot(seller.id);
      await t.prisma.bid.create({ data: { lotId: lot.id, seq: 1, bidderId: bidder.id, amountCents: 1000, createdAt: t.clock.now() } });
      await t.prisma.lot.update({ where: { id: lot.id }, data: { currentBidCents: 1000, leaderId: bidder.id, bidCount: 1 } });

      const s = await openSocket(bidder.cookie);
      const snap = await join(s, lot.id);
      expect(snap.id).toBe(lot.id);
      expect(snap.state).toBe('LIVE');
      expect(snap.history).toHaveLength(1);
      expect(snap.viewer).toMatchObject({ status: 'LEADING', rank: 1, myHighestCents: 1000 });
      expect(snap.serverNow).toEqual(expect.any(String));

      const other = await signup();
      const s2 = await openSocket(other.cookie);
      expect((await join(s2, lot.id)).viewer).toMatchObject({ status: 'NONE', rank: null, myHighestCents: null });
    });

    it('a visitor (no cookie) is refused with AUTH_REQUIRED (BR-PERF-03)', async () => {
      const e = await refused(connect());
      expect(e.data).toMatchObject({ code: 'AUTH_REQUIRED', message: expect.any(String) });
    });

    it('an invalid or tampered session is refused', async () => {
      const u = await signup();
      expect((await refused(connect(`${SESSION_COOKIE}=garbage`))).data?.code).toBe('AUTH_REQUIRED');
      expect((await refused(connect(`${u.cookie}x`))).data?.code).toBe('AUTH_REQUIRED');
    });

    it('with Turnstile enforced, a missing read pass is refused with TURNSTILE_FAILED (BR-SEC-05)', async () => {
      const u = await signup();
      process.env.TURNSTILE_ENFORCE = '1';
      const e = await refused(connect(u.cookie));
      expect(e.data).toMatchObject({ code: 'TURNSTILE_FAILED', data: { reason: expect.any(String) } });
      expect((await refused(connect(`${u.cookie}; ${TURNSTILE_PASS_COOKIE}=1.forged`))).data?.code).toBe('TURNSTILE_FAILED');
    });

    it('with Turnstile enforced, a valid read pass (issued by the real SecurityService) is accepted', async () => {
      const u = await signup();
      process.env.TURNSTILE_ENFORCE = '1';
      global.fetch = (async (url: any, init: any) => {
        if (String(url).includes('siteverify')) return Response.json({ success: true, 'error-codes': [] });
        return realFetch(url, init);
      }) as typeof fetch;
      const r = await t.http().post('/api/turnstile/verify').send({ token: 'ok-token' }).expect(204);
      const pass = (r.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(`${TURNSTILE_PASS_COOKIE}=`))!.split(';')[0];

      const s = connect(`${u.cookie}; ${pass}`);
      await connected(s);
      expect(s.connected).toBe(true);
    });

    it('a pass alone is not enough: the session is still required', async () => {
      process.env.TURNSTILE_ENFORCE = '1';
      global.fetch = (async (url: any, init: any) => (String(url).includes('siteverify') ? Response.json({ success: true, 'error-codes': [] }) : realFetch(url, init))) as typeof fetch;
      const r = await t.http().post('/api/turnstile/verify').send({ token: 'ok-token' }).expect(204);
      const pass = (r.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(`${TURNSTILE_PASS_COOKIE}=`))!.split(';')[0];
      expect((await refused(connect(pass))).data?.code).toBe('AUTH_REQUIRED');
    });
  });

  describe('lot:join / lot:leave', () => {
    it('joining an unknown lot emits an error event with LOT_NOT_FOUND and does not join the room', async () => {
      const u = await signup();
      const s = await openSocket(u.cookie);
      const err = next(s, 'error');
      s.emit(EVT.JOIN, { lotId: 'does-not-exist' });
      expect(await err).toMatchObject({ code: 'LOT_NOT_FOUND', message: 'Lot not found.' });
      const sockIds = await t.app.get(RealtimeService).server!.in(lotRoom('does-not-exist')).fetchSockets();
      expect(sockIds).toHaveLength(0);
    });

    it('a malformed join payload emits VALIDATION_FAILED', async () => {
      const u = await signup();
      const s = await openSocket(u.cookie);
      const err = next(s, 'error');
      s.emit(EVT.JOIN, { nope: 1 });
      expect((await err).code).toBe('VALIDATION_FAILED');
      const err2 = next(s, 'error');
      s.emit(EVT.JOIN);
      expect((await err2).code).toBe('VALIDATION_FAILED');
      expect(s.connected).toBe(true);
    });

    it('lot events reach only the members of that lot room', async () => {
      const seller = await signup('auctioneer');
      const a = await signup();
      const b = await signup();
      const lot = await createLot(seller.id);
      const otherLot = await createLot(seller.id);
      const sa = await openSocket(a.cookie);
      const sb = await openSocket(b.cookie);
      const sOutside = await openSocket(await signup().then((u) => u.cookie));
      await join(sa, lot.id);
      await join(sb, otherLot.id);

      const gotA = next(sa, EVT.BID);
      const noB = arrives(sb, EVT.BID);
      const noOutside = arrives(sOutside, EVT.BID);
      realtime.emitToLot(lot.id, EVT.BID, { lotId: lot.id, seq: 1 });
      expect(await gotA).toEqual({ lotId: lot.id, seq: 1 });
      expect(await noB).toBe(false);
      expect(await noOutside).toBe(false);
    });

    it('two users in the same lot both receive a broadcast (UC21)', async () => {
      const seller = await signup('auctioneer');
      const a = await signup();
      const b = await signup();
      const lot = await createLot(seller.id);
      const sa = await openSocket(a.cookie);
      const sb = await openSocket(b.cookie);
      await join(sa, lot.id);
      await join(sb, lot.id);

      const ra = next(sa, EVT.EXTENDED);
      const rb = next(sb, EVT.EXTENDED);
      realtime.emitToLot(lot.id, EVT.EXTENDED, { lotId: lot.id, extendedMs: 30_000 });
      expect(await ra).toMatchObject({ extendedMs: 30_000 });
      expect(await rb).toMatchObject({ extendedMs: 30_000 });
    });

    it('leaving stops lot events but keeps user events', async () => {
      const seller = await signup('auctioneer');
      const u = await signup();
      const lot = await createLot(seller.id);
      const s = await openSocket(u.cookie);
      await join(s, lot.id);
      s.emit(EVT.LEAVE, { lotId: lot.id });
      await wait(100);

      const none = arrives(s, EVT.BID);
      realtime.emitToLot(lot.id, EVT.BID, { lotId: lot.id });
      expect(await none).toBe(false);

      const wallet = next(s, EVT.WALLET);
      realtime.emitToUser(u.id, EVT.WALLET, { totalCents: 1 });
      expect(await wallet).toEqual({ totalCents: 1 });
    });
  });

  describe('user room', () => {
    it('emitToUser reaches only that user\'s sockets (all of their tabs)', async () => {
      const a = await signup();
      const b = await signup();
      const a1 = await openSocket(a.cookie);
      const a2 = await openSocket(a.cookie);
      const sb = await openSocket(b.cookie);

      const g1 = next(a1, EVT.OUTBID);
      const g2 = next(a2, EVT.OUTBID);
      const noB = arrives(sb, EVT.OUTBID);
      realtime.emitToUser(a.id, EVT.OUTBID, { lotId: 'x', title: 'T', currentBidCents: 2000 });
      expect(await g1).toMatchObject({ currentBidCents: 2000 });
      expect(await g2).toMatchObject({ currentBidCents: 2000 });
      expect(await noB).toBe(false);
    });

    it('sockets auto-join their user room and nothing else', async () => {
      const u = await signup();
      const s = await openSocket(u.cookie);
      const rooms = await realtime.server!.in(userRoom(u.id)).fetchSockets();
      expect(rooms.map((r) => r.id)).toContain(s.id);
      expect([...rooms.find((r) => r.id === s.id)!.rooms].sort()).toEqual([s.id, userRoom(u.id)].sort());
    });
  });

  describe('reconnection (UC21)', () => {
    it('after a drop, a new connection + lot:join returns a fresh snapshot with what was missed', async () => {
      const seller = await signup('auctioneer');
      const u = await signup();
      const lot = await createLot(seller.id);
      const s1 = await openSocket(u.cookie);
      expect((await join(s1, lot.id)).bidCount).toBe(0);
      s1.disconnect();
      await wait(100);

      // a bid happens while the client is offline
      await t.prisma.bid.create({ data: { lotId: lot.id, seq: 1, bidderId: u.id, amountCents: 1500, createdAt: t.clock.now() } });
      await t.prisma.lot.update({ where: { id: lot.id }, data: { currentBidCents: 1500, leaderId: u.id, bidCount: 1 } });

      const s2 = await openSocket(u.cookie);
      const snap = await join(s2, lot.id);
      expect(snap.bidCount).toBe(1);
      expect(snap.currentBidCents).toBe(1500);
      expect(snap.viewer?.status).toBe('LEADING');
    });

    it('a disconnected socket leaves every room and stops receiving events', async () => {
      const seller = await signup('auctioneer');
      const u = await signup();
      const lot = await createLot(seller.id);
      const s = await openSocket(u.cookie);
      await join(s, lot.id);
      s.disconnect();
      await wait(150);
      expect(await realtime.server!.in(lotRoom(lot.id)).fetchSockets()).toHaveLength(0);
      expect(await realtime.server!.in(userRoom(u.id)).fetchSockets()).toHaveLength(0);
      expect(() => realtime.emitToLot(lot.id, EVT.BID, {})).not.toThrow();
    });
  });

  describe('RealtimeService', () => {
    it('is a no-op without an attached server', () => {
      const bare = new RealtimeService();
      expect(() => { bare.emitToLot('x', EVT.BID, {}); bare.emitToUser('y', EVT.WALLET, {}); }).not.toThrow();
    });
    it('the gateway attaches the Socket.IO server on init', () => {
      expect(realtime.server).toBeDefined();
    });
  });

  describe('handshake helpers', () => {
    it('readCookie picks one cookie from a raw header', () => {
      expect(readCookie('a=1; session=abc%20d; b=2', 'session')).toBe('abc d');
      expect(readCookie('a=1', 'session')).toBeUndefined();
      expect(readCookie(undefined, 'session')).toBeUndefined();
    });
    it('parseLotId accepts only a non-empty string lotId', () => {
      expect(parseLotId({ lotId: 'abc' })).toBe('abc');
      for (const bad of [undefined, null, 'abc', {}, { lotId: 1 }, { lotId: '' }, { lotId: 'x'.repeat(65) }]) expect(parseLotId(bad)).toBeNull();
    });
  });
});
