import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { CatalogItem } from '@leiloes/shared';
import { AppError } from '../../../shared/app-error';
import { ClockService } from '../../../shared/clock.service';
import { PrismaService } from '../../../shared/prisma.service';
import type { CatalogMode, CatalogSnapshot } from '../domain/catalog.types';
import { ScryfallClient, ScryfallError } from '../infrastructure/scryfall.client';
import { SCRYFALL_SOURCE, toCatalogItem } from '../infrastructure/scryfall.normalizer';

/** BR-EXT-05: repeated searches reuse a recent result. */
export const SEARCH_TTL_MS = 60_000;
const ITEM_TTL_MS = 24 * 3_600_000;
const RECENT_LIMIT = 12;
const SEARCH_CACHE_MAX_ENTRIES = 200;

interface SearchEntry { at: number; items: CatalogSnapshot[]; total: number }
export interface SearchResult { items: CatalogItem[]; page: number; total: number; fromCache: boolean }

/** Public API of the catalog domain (F03): normalized Scryfall search, cache of viewed items, lot snapshots, test simulation. */
@Injectable()
export class CatalogService {
  private searchCache = new Map<string, SearchEntry>();

  constructor(private prisma: PrismaService, private clock: ClockService, private scryfall: ScryfallClient) {}

  /** Test-mode simulation (BR-QA-07); no effect unless TEST_MODE=1. */
  setMode(mode: CatalogMode, missingIds: string[] = []) {
    this.scryfall.setMode(mode, missingIds);
    this.searchCache.clear();
  }

  async search(q: string, page = 1): Promise<SearchResult> {
    const query = q.trim();
    const key = `${query.toLowerCase()}|${page}`;
    const now = this.clock.now().getTime();
    const hit = this.searchCache.get(key);
    if (hit && now >= hit.at && now - hit.at < SEARCH_TTL_MS) {
      return { items: await this.decorate(hit.items, true), page, total: hit.total, fromCache: true };
    }
    try {
      const res = await this.scryfall.search(query, page);
      const items = res.cards.map(toCatalogItem).filter((i): i is CatalogSnapshot => i !== null);
      await this.store(items);
      this.remember(key, { at: now, items, total: res.total }, now);
      return { items: await this.decorate(items, false), page, total: res.total, fromCache: false };
    } catch (e) {
      if (!(e instanceof ScryfallError)) throw e;
      if (e.kind === 'rate_limited') throw new AppError('SEARCH_RATE_LIMITED', { retryAfterSec: e.retryAfterSec });
      throw new AppError('SEARCH_UNAVAILABLE', { recent: await this.recent() });
    }
  }

  async getItem(source: string, id: string): Promise<CatalogItem> {
    if (source !== SCRYFALL_SOURCE) throw new AppError('ITEM_UNAVAILABLE');
    const cached = await this.findCached(id);
    const fresh = cached && !this.scryfall.isMissing(id) && this.clock.now().getTime() - cached.fetchedAt.getTime() < ITEM_TTL_MS;
    if (cached && fresh) return (await this.decorate([asSnapshot(cached.snapshot)], true))[0];
    const r = await this.fetchSnapshot(id, cached ? asSnapshot(cached.snapshot) : null);
    return (await this.decorate([r.snapshot], r.fromCache))[0];
  }

  /** Last 12 viewed items (ordered by when they were fetched). */
  async recent(): Promise<CatalogItem[]> {
    const rows = await this.prisma.catalogItemCache.findMany({ orderBy: { fetchedAt: 'desc' }, take: RECENT_LIMIT });
    return this.decorate(rows.map((r) => asSnapshot(r.snapshot)), true);
  }

  /**
   * Normalized copy of the item for a new lot (BR-LOT-01, BR-EXT-02). Asks the API to confirm the item still exists;
   * if the API is down it uses the cached copy; a vanished or never-seen item is ITEM_UNAVAILABLE.
   */
  async snapshotFor(source: string, id: string): Promise<CatalogItem> {
    if (source !== SCRYFALL_SOURCE) throw new AppError('ITEM_UNAVAILABLE');
    const cached = await this.findCached(id);
    const r = await this.fetchSnapshot(id, cached ? asSnapshot(cached.snapshot) : null);
    return (await this.decorate([r.snapshot], r.fromCache))[0];
  }

  // ---------- internals ----------

  private findCached(id: string) {
    return this.prisma.catalogItemCache.findUnique({ where: { source_sourceId: { source: SCRYFALL_SOURCE, sourceId: id } } });
  }

  /** API first; falls back to the cached copy only when the API fails (not when the item no longer exists). */
  private async fetchSnapshot(id: string, fallback: CatalogSnapshot | null): Promise<{ snapshot: CatalogSnapshot; fromCache: boolean }> {
    try {
      const snapshot = toCatalogItem(await this.scryfall.getCard(id));
      if (!snapshot) throw new AppError('ITEM_UNAVAILABLE'); // invalid payload (e.g. no title)
      await this.store([snapshot]);
      return { snapshot, fromCache: false };
    } catch (e) {
      if (e instanceof AppError) throw e;
      if (!(e instanceof ScryfallError)) throw e;
      if (e.kind === 'not_found') {
        await this.prisma.catalogItemCache.deleteMany({ where: { source: SCRYFALL_SOURCE, sourceId: id } });
        throw new AppError('ITEM_UNAVAILABLE');
      }
      if (fallback) return { snapshot: fallback, fromCache: true };
      throw new AppError('ITEM_UNAVAILABLE');
    }
  }

  private remember(key: string, entry: SearchEntry, now: number) {
    if (this.searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
      for (const [k, v] of this.searchCache) if (now - v.at >= SEARCH_TTL_MS) this.searchCache.delete(k);
      if (this.searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) this.searchCache.delete(this.searchCache.keys().next().value as string);
    }
    this.searchCache.set(key, entry);
  }

  private async store(items: CatalogSnapshot[]) {
    if (!items.length) return;
    const at = this.clock.now();
    await this.prisma.$transaction(
      items.map((i) =>
        this.prisma.catalogItemCache.upsert({
          where: { source_sourceId: { source: i.source, sourceId: i.sourceId } },
          create: { source: i.source, sourceId: i.sourceId, snapshot: i as unknown as Prisma.InputJsonValue, fetchedAt: at },
          update: { snapshot: i as unknown as Prisma.InputJsonValue, fetchedAt: at },
        }),
      ),
    );
  }

  /** Adds `inActiveLot` (BR-LOT-10: a Scheduled/Live lot exists for the item) and `fromCache`. */
  private async decorate(items: CatalogSnapshot[], fromCache: boolean): Promise<CatalogItem[]> {
    if (!items.length) return [];
    const lots = await this.prisma.lot.findMany({
      where: {
        cancelledAt: null,
        closedAt: null,
        OR: items.map((i) => ({ source: i.source, sourceItemId: i.sourceId })),
      },
      select: { source: true, sourceItemId: true },
    });
    const active = new Set(lots.map((l) => `${l.source}:${l.sourceItemId}`));
    return items.map((i) => ({ ...i, inActiveLot: active.has(`${i.source}:${i.sourceId}`), fromCache }));
  }
}

const asSnapshot = (json: unknown) => json as CatalogSnapshot;
