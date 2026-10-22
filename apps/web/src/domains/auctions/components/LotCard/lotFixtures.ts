import { vi } from 'vitest';
import type { LotSummary, ReceiptView, ShowcasePage } from '@leiloes/shared';

/** Test data and a URL-aware fetch stub for the showcase/receipt screens (tests only). */
let seq = 0;
export const inMinutes = (min: number, now = Date.now()) => new Date(now + min * 60_000).toISOString();

export function makeLot(overrides: Partial<LotSummary> = {}): LotSummary {
  seq += 1;
  return {
    id: `lot-${seq}`,
    title: `Black Lotus ${seq}`,
    subtitle: 'Vintage Masters · 2014',
    imageUrl: `https://img.example/lot-${seq}.jpg`,
    state: 'LIVE',
    startsAt: inMinutes(-30),
    endsAt: inMinutes(30),
    startingBidCents: 10_000,
    currentBidCents: 480_000,
    minNextBidCents: 481_000,
    bidCount: 23,
    sellerName: 'Galeria Vintage',
    outcome: null,
    finalCents: null,
    winnerPseudonym: null,
    ...overrides,
  };
}

export const makeScheduledLot = (overrides: Partial<LotSummary> = {}) =>
  makeLot({ state: 'SCHEDULED', startsAt: inMinutes(120), endsAt: inMinutes(240), currentBidCents: null, bidCount: 0, startingBidCents: 60_000, minNextBidCents: 60_000, ...overrides });

export const makeSoldLot = (overrides: Partial<LotSummary> = {}) =>
  makeLot({ state: 'ENDED', startsAt: inMinutes(-90), endsAt: inMinutes(-5), outcome: 'SOLD', finalCents: 9_500, currentBidCents: 9_500, bidCount: 7, winnerPseudonym: '7F3A', ...overrides });

export const makeUnsoldLot = (overrides: Partial<LotSummary> = {}) =>
  makeLot({ state: 'ENDED', startsAt: inMinutes(-90), endsAt: inMinutes(-5), outcome: 'UNSOLD', currentBidCents: null, bidCount: 0, ...overrides });

export function makeShowcase(items: LotSummary[], counts?: Partial<ShowcasePage['counts']>, extra: Partial<ShowcasePage> = {}): ShowcasePage {
  return {
    items,
    page: 1,
    pageSize: 12,
    total: items.length,
    counts: { live: items.length, scheduled: 0, ended: 0, ...counts },
    ...extra,
  };
}

export const makeReceipt = (overrides: Partial<ReceiptView> = {}): ReceiptView => ({
  code: 'a7F3k9Qx2LmP',
  lotId: 'lot-sol-ring',
  title: 'Sol Ring',
  subtitle: 'Reality Fracture Commander · 2026',
  imageUrl: 'https://img.example/sol-ring.jpg',
  finalCents: 9_500,
  issuedAt: '2026-10-22T21:12:44.000Z',
  sellerName: 'Galeria Vintage',
  winnerPseudonym: '7F3A',
  bidCount: 7,
  source: 'scryfall',
  chainHead: '9f2c1ab7e04d3b6a8c1d5e7f90a2b4c6d8e0f1a3b5c7d9e1f2a4b6c85c88a0e19b3f',
  ...overrides,
});

export interface ApiStub {
  /** Requests received as `"GET /api/lots?area=live"` (path + query). */
  requests: string[];
  /** Query strings of /api/lots requests. */
  lotQueries: () => URLSearchParams[];
}

/** Stubs fetch for /api/lots, /api/time and /api/receipts/:code. Handlers see the parsed URL. */
export function stubApi(handlers: {
  lots?: (query: URLSearchParams) => ShowcasePage | { status: number; body: unknown };
  receipt?: (code: string) => { status?: number; body: unknown };
}): ApiStub {
  const requests: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      requests.push(`${url.pathname}${url.search}`);
      if (url.pathname === '/api/time') return json(200, { serverNow: new Date().toISOString() });
      if (url.pathname === '/api/lots' && handlers.lots) {
        const out = handlers.lots(url.searchParams);
        return 'items' in out ? json(200, out) : json(out.status, out.body);
      }
      const receipt = /^\/api\/receipts\/(.+)$/.exec(url.pathname);
      if (receipt && handlers.receipt) {
        const out = handlers.receipt(decodeURIComponent(receipt[1]!));
        return json(out.status ?? 200, out.body);
      }
      throw new Error(`Unexpected request: ${url.pathname}${url.search}`);
    }),
  );
  return { requests, lotQueries: () => requests.filter((r) => r.startsWith('/api/lots')).map((r) => new URL(r, 'http://localhost').searchParams) };
}
