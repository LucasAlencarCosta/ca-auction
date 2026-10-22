import { Injectable } from '@nestjs/common';
import { cfg } from '../../../config';
import type { CatalogMode, ScryfallCard } from '../domain/catalog.types';

export type ScryfallFailure = 'unavailable' | 'rate_limited' | 'not_found';

/** Failure talking to Scryfall (network, timeout, 5xx, 429, 404/400). */
export class ScryfallError extends Error {
  constructor(public readonly kind: ScryfallFailure, public readonly retryAfterSec = 5) {
    super(`Scryfall: ${kind}`);
  }
}

export interface ScryfallSearchResult { cards: ScryfallCard[]; total: number }

const BASE = 'https://api.scryfall.com';
/** Scryfall asks for 50-100 ms between requests (about 10 req/s at most). */
export const MIN_INTERVAL_MS = 100;
const TIMEOUT_MS = 5000;
const DEFAULT_RETRY_AFTER_SEC = 5;

/** Scryfall HTTP client: required headers, serialized queue with a minimum interval, timeout and test-mode simulation (BR-QA-07). */
@Injectable()
export class ScryfallClient {
  private mode: CatalogMode = 'normal';
  private missingIds = new Set<string>();
  private chain: Promise<unknown> = Promise.resolve();
  private lastCallAt = 0;

  /** Only effective with TEST_MODE=1. */
  setMode(mode: CatalogMode, missingIds: string[] = []) {
    if (!cfg().testMode) return;
    this.mode = mode;
    this.missingIds = new Set(missingIds);
  }

  isMissing(id: string) { return cfg().testMode && this.missingIds.has(id); }

  /** A 404 / 400 from Scryfall means "no results" (or an unusable query): empty list. */
  async search(q: string, page: number): Promise<ScryfallSearchResult> {
    const url = `${BASE}/cards/search?q=${encodeURIComponent(q)}&page=${page}&unique=cards`;
    try {
      const body = (await this.get(url)) as { data?: ScryfallCard[]; total_cards?: number };
      const cards = Array.isArray(body.data) ? body.data : [];
      return { cards: cards.map((c) => this.simulate(c)), total: body.total_cards ?? cards.length };
    } catch (e) {
      if (e instanceof ScryfallError && e.kind === 'not_found') return { cards: [], total: 0 };
      throw e;
    }
  }

  /** Throws ScryfallError('not_found') when the card does not exist. */
  async getCard(id: string): Promise<ScryfallCard> {
    if (this.isMissing(id)) {
      this.guardMode();
      throw new ScryfallError('not_found');
    }
    return this.simulate((await this.get(`${BASE}/cards/${encodeURIComponent(id)}`)) as ScryfallCard);
  }

  private guardMode() {
    if (!cfg().testMode) return;
    if (this.mode === 'down') throw new ScryfallError('unavailable');
    if (this.mode === 'rate_limited') throw new ScryfallError('rate_limited', DEFAULT_RETRY_AFTER_SEC);
  }

  private simulate(card: ScryfallCard): ScryfallCard {
    if (!cfg().testMode) return card;
    if (this.mode === 'no_image') {
      return { ...card, image_uris: undefined, card_faces: card.card_faces?.map((f) => ({ ...f, image_uris: undefined })) };
    }
    if (this.mode === 'no_title') return { ...card, name: '' };
    return card;
  }

  private async get(url: string): Promise<unknown> {
    this.guardMode();
    // Queue: each call waits for the previous one and respects the minimum interval.
    const run = this.chain.then(async () => {
      const wait = this.lastCallAt + MIN_INTERVAL_MS - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastCallAt = Date.now();
      return this.request(url);
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async request(url: string): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { 'User-Agent': 'CasaAureaLeiloes/1.0', Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new ScryfallError('unavailable');
    }
    if (res.status === 429) {
      const retryAfter = Number(res.headers?.get?.('Retry-After'));
      throw new ScryfallError('rate_limited', Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : DEFAULT_RETRY_AFTER_SEC);
    }
    if (res.status === 404 || res.status === 400) throw new ScryfallError('not_found');
    if (!res.ok) throw new ScryfallError('unavailable');
    try {
      return await res.json();
    } catch {
      throw new ScryfallError('unavailable');
    }
  }
}
