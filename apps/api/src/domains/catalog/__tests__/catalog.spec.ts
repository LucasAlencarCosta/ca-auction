import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';
import { CatalogService } from '../application/catalog.service';
import { MIN_INTERVAL_MS } from '../infrastructure/scryfall.client';
import { toCatalogItem } from '../infrastructure/scryfall.normalizer';
import { BLACK_LOTUS, DELVER, NOT_FOUND_BODY, NO_IMAGE_CARD, NO_TITLE_CARD, searchResponse } from './fixtures/cards';

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };

/** Replaces the global fetch with a scripted responder; returns the recorded calls. */
function mockFetch(responder: (url: string) => Reply | Promise<Reply>) {
  const calls: { url: string; init?: RequestInit; at: number }[] = [];
  const fn = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init, at: Date.now() });
    const r = await responder(String(url));
    const status = r.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers(r.headers ?? {}),
      json: async () => r.body,
    } as Response;
  });
  global.fetch = fn as unknown as typeof fetch;
  return { calls, fn };
}

describe('catalog domain: Scryfall provider', () => {
  let t: TestApp;
  const realFetch = global.fetch;
  let catalog: CatalogService;

  beforeAll(async () => {
    t = await createTestApp();
    catalog = t.app.get(CatalogService);
  });
  afterAll(async () => { global.fetch = realFetch; await t.close(); });
  beforeEach(async () => {
    catalog.setMode('normal');
    await t.prisma.catalogItemCache.deleteMany();
    await t.prisma.lot.deleteMany();
    t.clock.reset();
  });

  const auctioneer = () => signup(t, 'auctioneer');

  describe('normalizer (BR-EXT-01)', () => {
    it('maps a card into language-neutral attributes', () => {
      expect(toCatalogItem(BLACK_LOTUS)).toEqual({
        source: 'scryfall',
        sourceId: BLACK_LOTUS.id,
        title: 'Black Lotus',
        subtitle: 'Vintage Masters · 2014',
        imageUrl: BLACK_LOTUS.image_uris.normal,
        attributes: [
          { key: 'set', value: 'Vintage Masters' },
          { key: 'rarity', value: 'bonus' },
          { key: 'releaseDate', value: '2014-06-16' },
          { key: 'type', value: 'Artifact' },
          { key: 'artist', value: 'Chris Rahn' },
        ],
        sourceUrl: BLACK_LOTUS.scryfall_uri,
      });
    });
    it('reads image and artist from the first face of a double-faced card', () => {
      const item = toCatalogItem(DELVER)!;
      expect(item.imageUrl).toBe(DELVER.card_faces[0].image_uris.normal);
      expect(item.attributes).toContainEqual({ key: 'artist', value: 'Nils Hamm' });
    });
    it('returns null imageUrl without images and null for cards without a title', () => {
      expect(toCatalogItem(NO_IMAGE_CARD)!.imageUrl).toBeNull();
      expect(toCatalogItem(NO_TITLE_CARD)).toBeNull();
      expect(toCatalogItem(null)).toBeNull();
    });
  });

  describe('GET /catalog/search (UC06, BR-EXT-01)', () => {
    it('returns normalized results, sends the Scryfall headers and caches the items', async () => {
      const { calls } = mockFetch(() => ({ body: searchResponse([BLACK_LOTUS, DELVER]) }));
      const { agent } = await auctioneer();
      const res = await agent.get('/api/catalog/search').query({ q: 'lotus' }).expect(200);
      expect(res.body).toMatchObject({ page: 1, total: 2, fromCache: false });
      expect(res.body.items.map((i: any) => i.title)).toEqual(['Black Lotus', 'Delver of Secrets // Insectile Aberration']);
      expect(res.body.items[0]).toMatchObject({ source: 'scryfall', subtitle: 'Vintage Masters · 2014', inActiveLot: false, fromCache: false });
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe('https://api.scryfall.com/cards/search?q=lotus&page=1&unique=cards');
      expect(calls[0].init?.headers).toMatchObject({ 'User-Agent': 'CasaAureaLeiloes/1.0', Accept: 'application/json' });
      expect(await t.prisma.catalogItemCache.count()).toBe(2);
    });

    it('answers an empty list when Scryfall says not_found (UC06 empty)', async () => {
      mockFetch(() => ({ status: 404, body: NOT_FOUND_BODY }));
      const { agent } = await auctioneer();
      const res = await agent.get('/api/catalog/search').query({ q: 'zzzzqqq' }).expect(200);
      expect(res.body).toMatchObject({ items: [], total: 0, page: 1 });
    });

    it('rejects an empty query with VALIDATION_FAILED', async () => {
      const { agent } = await auctioneer();
      const res = await agent.get('/api/catalog/search').query({ q: '   ' }).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect((await agent.get('/api/catalog/search').expect(400)).body.code).toBe('VALIDATION_FAILED');
    });

    it('answers SEARCH_UNAVAILABLE with the recently viewed items when the API is down (BR-EXT-03, UC20)', async () => {
      mockFetch(() => ({ body: searchResponse([BLACK_LOTUS]) }));
      const { agent } = await auctioneer();
      await agent.get('/api/catalog/search').query({ q: 'lotus' }).expect(200);
      mockFetch(() => { throw new Error('ECONNREFUSED'); });
      const res = await agent.get('/api/catalog/search').query({ q: 'other' }).expect(503);
      expect(res.body.code).toBe('SEARCH_UNAVAILABLE');
      expect(res.body.data.recent.map((i: any) => i.sourceId)).toEqual([BLACK_LOTUS.id]);
    });

    it('treats a 5xx as unavailable', async () => {
      mockFetch(() => ({ status: 503, body: {} }));
      const { agent } = await auctioneer();
      const res = await agent.get('/api/catalog/search').query({ q: 'x5xx' }).expect(503);
      expect(res.body.code).toBe('SEARCH_UNAVAILABLE');
      expect(res.body.data.recent).toEqual([]);
    });

    it('maps 429 to SEARCH_RATE_LIMITED using Retry-After, defaulting to 5 seconds', async () => {
      const { agent } = await auctioneer();
      mockFetch(() => ({ status: 429, headers: { 'Retry-After': '12' }, body: {} }));
      const a = await agent.get('/api/catalog/search').query({ q: 'limit-a' }).expect(429);
      expect(a.body).toMatchObject({ code: 'SEARCH_RATE_LIMITED', data: { retryAfterSec: 12 } });
      mockFetch(() => ({ status: 429, body: {} }));
      const b = await agent.get('/api/catalog/search').query({ q: 'limit-b' }).expect(429);
      expect(b.body.data.retryAfterSec).toBe(5);
    });

    it('keeps items without image (imageUrl null) and drops items without title', async () => {
      mockFetch(() => ({ body: searchResponse([NO_IMAGE_CARD, NO_TITLE_CARD, BLACK_LOTUS]) }));
      const { agent } = await auctioneer();
      const res = await agent.get('/api/catalog/search').query({ q: 'mixed' }).expect(200);
      expect(res.body.items.map((i: any) => i.title)).toEqual(['Mystery Promo', 'Black Lotus']);
      expect(res.body.items[0].imageUrl).toBeNull();
    });

    it('reuses a recent identical search without calling the API (BR-EXT-05)', async () => {
      const { fn } = mockFetch(() => ({ body: searchResponse([BLACK_LOTUS]) }));
      const { agent } = await auctioneer();
      const first = await agent.get('/api/catalog/search').query({ q: 'Cache Me' }).expect(200);
      const second = await agent.get('/api/catalog/search').query({ q: ' cache me ' }).expect(200);
      expect(first.body.fromCache).toBe(false);
      expect(second.body.fromCache).toBe(true);
      expect(second.body.items[0].fromCache).toBe(true);
      expect(fn).toHaveBeenCalledTimes(1);
      // another page is another cache key
      await agent.get('/api/catalog/search').query({ q: 'cache me', page: 2 }).expect(200);
      expect(fn).toHaveBeenCalledTimes(2);
      // after the TTL the API is called again
      t.clock.advance(61_000);
      await agent.get('/api/catalog/search').query({ q: 'cache me' }).expect(200);
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it('flags items that already have an active lot (BR-LOT-10)', async () => {
      mockFetch(() => ({ body: searchResponse([BLACK_LOTUS, DELVER]) }));
      const { agent } = await auctioneer();
      const seller = await signup(t, 'auctioneer');
      const now = t.clock.now();
      const lotData = {
        sellerId: seller.user.id, source: 'scryfall', sourceItemId: BLACK_LOTUS.id, title: 'Black Lotus', subtitle: 's', attributes: [],
        sourceUrl: 'https://scryfall.com/x', startingBidCents: 1000, minIncrementCents: 100,
        startsAt: now, originalEndsAt: new Date(now.getTime() + 3_600_000), endsAt: new Date(now.getTime() + 3_600_000),
      };
      const lot = await t.prisma.lot.create({ data: lotData });
      const active = await agent.get('/api/catalog/search').query({ q: 'flag' }).expect(200);
      expect(active.body.items.map((i: any) => i.inActiveLot)).toEqual([true, false]);

      await t.prisma.lot.update({ where: { id: lot.id }, data: { cancelledAt: now } });
      const cancelled = await agent.get('/api/catalog/search').query({ q: 'flag' }).expect(200);
      expect(cancelled.body.items.map((i: any) => i.inActiveLot)).toEqual([false, false]);
    });
  });

  describe('GET /catalog/items/:source/:id and /catalog/recent', () => {
    it('fetches an item from the API, caches it and lists it as recent', async () => {
      const { fn } = mockFetch(() => ({ body: BLACK_LOTUS }));
      const { agent } = await auctioneer();
      const res = await agent.get(`/api/catalog/items/scryfall/${BLACK_LOTUS.id}`).expect(200);
      expect(res.body).toMatchObject({ title: 'Black Lotus', fromCache: false, inActiveLot: false });
      expect(fn.mock.calls[0][0]).toBe(`https://api.scryfall.com/cards/${BLACK_LOTUS.id}`);
      // second view: fresh DB copy, no API call
      const again = await agent.get(`/api/catalog/items/scryfall/${BLACK_LOTUS.id}`).expect(200);
      expect(again.body.fromCache).toBe(true);
      expect(fn).toHaveBeenCalledTimes(1);
      const recent = await agent.get('/api/catalog/recent').expect(200);
      expect(recent.body.items.map((i: any) => i.sourceId)).toEqual([BLACK_LOTUS.id]);
    });

    it('lists at most 12 recent items, newest first', async () => {
      const cards = Array.from({ length: 14 }, (_, i) => ({ ...NO_IMAGE_CARD, id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Card ${i}` }));
      for (const [i, c] of cards.entries()) {
        const item = toCatalogItem(c)!;
        await t.prisma.catalogItemCache.create({ data: { source: item.source, sourceId: item.sourceId, snapshot: item as any, fetchedAt: new Date(Date.now() - (20 - i) * 1000) } });
      }
      const { agent } = await auctioneer();
      const res = await agent.get('/api/catalog/recent').expect(200);
      expect(res.body.items).toHaveLength(12);
      expect(res.body.items[0].title).toBe('Card 13');
    });

    it('uses the DB copy when the API is down and the copy is stale (UC20)', async () => {
      const item = toCatalogItem(BLACK_LOTUS)!;
      await t.prisma.catalogItemCache.create({ data: { source: item.source, sourceId: item.sourceId, snapshot: item as any, fetchedAt: new Date(Date.now() - 3 * 86_400_000) } });
      mockFetch(() => { throw new Error('offline'); });
      const { agent } = await auctioneer();
      const res = await agent.get(`/api/catalog/items/scryfall/${BLACK_LOTUS.id}`).expect(200);
      expect(res.body).toMatchObject({ title: 'Black Lotus', fromCache: true });
    });

    it('answers ITEM_UNAVAILABLE for unknown items, other sources and invalid payloads', async () => {
      const { agent } = await auctioneer();
      mockFetch(() => ({ status: 404, body: NOT_FOUND_BODY }));
      expect((await agent.get('/api/catalog/items/scryfall/nope').expect(404)).body.code).toBe('ITEM_UNAVAILABLE');
      expect((await agent.get('/api/catalog/items/other/abc').expect(404)).body.code).toBe('ITEM_UNAVAILABLE');
      mockFetch(() => ({ body: NO_TITLE_CARD }));
      expect((await agent.get(`/api/catalog/items/scryfall/${NO_TITLE_CARD.id}`).expect(404)).body.code).toBe('ITEM_UNAVAILABLE');
      // API down and never seen: nothing to fall back to
      mockFetch(() => ({ status: 500, body: {} }));
      expect((await agent.get('/api/catalog/items/scryfall/never-seen').expect(404)).body.code).toBe('ITEM_UNAVAILABLE');
    });

    it('drops the cached copy when the source no longer has the item', async () => {
      const item = toCatalogItem(BLACK_LOTUS)!;
      await t.prisma.catalogItemCache.create({ data: { source: item.source, sourceId: item.sourceId, snapshot: item as any, fetchedAt: new Date(Date.now() - 3 * 86_400_000) } });
      mockFetch(() => ({ status: 404, body: NOT_FOUND_BODY }));
      const { agent } = await auctioneer();
      await agent.get(`/api/catalog/items/scryfall/${BLACK_LOTUS.id}`).expect(404);
      expect(await t.prisma.catalogItemCache.count()).toBe(0);
    });
  });

  describe('snapshotFor (BR-LOT-01, BR-EXT-02)', () => {
    it('returns the normalized item from the API, falls back to cache when down, else ITEM_UNAVAILABLE', async () => {
      mockFetch(() => ({ body: BLACK_LOTUS }));
      const fresh = await catalog.snapshotFor('scryfall', BLACK_LOTUS.id);
      expect(fresh).toMatchObject({ title: 'Black Lotus', fromCache: false, inActiveLot: false });
      mockFetch(() => ({ status: 503, body: {} }));
      expect(await catalog.snapshotFor('scryfall', BLACK_LOTUS.id)).toMatchObject({ title: 'Black Lotus', fromCache: true });
      await expect(catalog.snapshotFor('scryfall', 'unknown')).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE' });
    });
  });

  describe('access control (BR-RBAC)', () => {
    it('answers 401 to visitors and 403 to bidders on every catalog route', async () => {
      mockFetch(() => ({ body: searchResponse([]) }));
      const bidder = await signup(t, 'bidder');
      for (const path of ['/api/catalog/search?q=a', '/api/catalog/recent', '/api/catalog/items/scryfall/x']) {
        expect((await t.http().get(path).expect(401)).body.code).toBe('AUTH_REQUIRED');
        const forbidden = await bidder.agent.get(path).expect(403);
        expect(forbidden.body).toMatchObject({ code: 'FORBIDDEN', data: { permission: 'catalog.search' } });
      }
    });
  });

  describe('test-mode simulation (BR-QA-07)', () => {
    const setMode = (body: object) => t.http().post('/api/test/catalog').send(body);

    it('down -> SEARCH_UNAVAILABLE without calling the API; normal restores', async () => {
      const { fn } = mockFetch(() => ({ body: searchResponse([BLACK_LOTUS]) }));
      const { agent } = await auctioneer();
      await setMode({ mode: 'down' }).expect(201);
      expect((await agent.get('/api/catalog/search').query({ q: 'sim-down' }).expect(503)).body.code).toBe('SEARCH_UNAVAILABLE');
      expect(fn).not.toHaveBeenCalled();
      await setMode({ mode: 'normal' }).expect(201);
      await agent.get('/api/catalog/search').query({ q: 'sim-down' }).expect(200);
    });

    it('rate_limited -> SEARCH_RATE_LIMITED', async () => {
      mockFetch(() => ({ body: searchResponse([BLACK_LOTUS]) }));
      const { agent } = await auctioneer();
      await setMode({ mode: 'rate_limited' }).expect(201);
      const res = await agent.get('/api/catalog/search').query({ q: 'sim-rl' }).expect(429);
      expect(res.body).toMatchObject({ code: 'SEARCH_RATE_LIMITED', data: { retryAfterSec: 5 } });
    });

    it('no_image strips images and no_title drops items', async () => {
      mockFetch(() => ({ body: searchResponse([BLACK_LOTUS, DELVER]) }));
      const { agent } = await auctioneer();
      await setMode({ mode: 'no_image' }).expect(201);
      const noImage = await agent.get('/api/catalog/search').query({ q: 'sim-img' }).expect(200);
      expect(noImage.body.items.map((i: any) => i.imageUrl)).toEqual([null, null]);
      await setMode({ mode: 'no_title' }).expect(201);
      const noTitle = await agent.get('/api/catalog/search').query({ q: 'sim-title' }).expect(200);
      expect(noTitle.body.items).toEqual([]);
    });

    it('missingIds makes getItem answer ITEM_UNAVAILABLE even with a fresh cached copy', async () => {
      mockFetch(() => ({ body: BLACK_LOTUS }));
      const { agent } = await auctioneer();
      await agent.get(`/api/catalog/items/scryfall/${BLACK_LOTUS.id}`).expect(200);
      await setMode({ mode: 'normal', missingIds: [BLACK_LOTUS.id] }).expect(201);
      expect((await agent.get(`/api/catalog/items/scryfall/${BLACK_LOTUS.id}`).expect(404)).body.code).toBe('ITEM_UNAVAILABLE');
    });

    it('validates the body and answers 404 when TEST_MODE is off', async () => {
      expect((await setMode({ mode: 'bogus' }).expect(400)).body.code).toBe('VALIDATION_FAILED');
      process.env.TEST_MODE = '0';
      try {
        await setMode({ mode: 'down' }).expect(404);
        // the simulation is inert outside test mode
        catalog.setMode('down');
        mockFetch(() => ({ body: searchResponse([BLACK_LOTUS]) }));
        const { agent } = await auctioneer();
        await agent.get('/api/catalog/search').query({ q: 'inert' }).expect(200);
      } finally {
        process.env.TEST_MODE = '1';
      }
    });
  });

  describe('throttle (Scryfall etiquette)', () => {
    it('spaces concurrent calls by at least ~100 ms', async () => {
      const { calls } = mockFetch(() => ({ body: searchResponse([]) }));
      await Promise.all(['t1', 't2', 't3'].map((q) => catalog.search(q)));
      expect(calls).toHaveLength(3);
      for (let i = 1; i < calls.length; i++) expect(calls[i].at - calls[i - 1].at).toBeGreaterThanOrEqual(MIN_INTERVAL_MS - 5);
    });
  });

  // Live contract test against the real Scryfall API: RUN_LIVE=1 npx jest src/domains/catalog
  (process.env.RUN_LIVE === '1' ? describe : describe.skip)('live Scryfall contract', () => {
    it('searches and normalizes real cards', async () => {
      global.fetch = realFetch;
      const res = await catalog.search('black lotus');
      expect(res.items.length).toBeGreaterThan(0);
      for (const item of res.items) {
        expect(item.title).toBeTruthy();
        expect(item.sourceUrl).toMatch(/^https:\/\/scryfall\.com\//);
        expect(item.attributes.map((a) => a.key)).toEqual(expect.arrayContaining(['set', 'rarity']));
      }
      const one = await catalog.getItem('scryfall', res.items[0].sourceId);
      expect(one.sourceId).toBe(res.items[0].sourceId);
    });
  });
});
