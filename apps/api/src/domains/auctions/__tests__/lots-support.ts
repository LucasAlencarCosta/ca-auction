import { CatalogItem, CreateLotInput } from '@leiloes/shared';
import { CatalogService } from '../../catalog/application/catalog.service';
import { AppError } from '../../../shared/app-error';
import type { TestApp } from '../../../../test/app';

export const MIN = 60_000;
export const HOUR = 60 * MIN;

/** Replaces CatalogService.snapshotFor so lot tests do not depend on Scryfall. Ids starting with "gone" are unavailable. */
export function stubCatalog(t: TestApp) {
  const catalog = t.app.get(CatalogService);
  return jest.spyOn(catalog, 'snapshotFor').mockImplementation(async (source: string, id: string): Promise<CatalogItem> => {
    if (id.startsWith('gone')) throw new AppError('ITEM_UNAVAILABLE');
    return {
      source,
      sourceId: id,
      title: `Card ${id}`,
      subtitle: `Set of ${id} · 2014`,
      imageUrl: `https://img.example.test/${id}.png`,
      attributes: [{ key: 'set', value: 'Vintage Masters' }, { key: 'rarity', value: 'rare' }],
      sourceUrl: `https://example.test/cards/${id}`,
      inActiveLot: false,
      fromCache: false,
    };
  });
}

/** Valid POST /lots body that starts now and lasts 1 hour; `over` replaces fields. */
export function lotBody(t: TestApp, over: Partial<CreateLotInput> = {}): CreateLotInput {
  const now = t.clock.now().getTime();
  return {
    source: 'scryfall',
    sourceItemId: `item-${Math.random().toString(36).slice(2, 10)}`,
    startingBidCents: 10_000,
    minIncrementCents: 500,
    startMode: 'NOW',
    endsAt: new Date(now + HOUR).toISOString(),
    ...over,
  };
}

/** Inserts a lot straight into the database with times relative to the (test) clock. */
export async function seedLot(
  t: TestApp,
  sellerId: string,
  o: { title?: string; subtitle?: string; startsInMs?: number; endsInMs?: number; startingBidCents?: number; currentBidCents?: number | null; cancelled?: boolean; closed?: boolean; outcome?: 'SOLD' | 'UNSOLD'; finalCents?: number } = {},
) {
  const now = t.clock.now().getTime();
  const endsAt = new Date(now + (o.endsInMs ?? HOUR));
  return t.prisma.lot.create({
    data: {
      sellerId,
      source: 'seed',
      sourceItemId: `seed-${Math.random().toString(36).slice(2, 12)}`,
      title: o.title ?? 'Seeded lot',
      subtitle: o.subtitle ?? 'Seeded subtitle',
      attributes: [],
      sourceUrl: 'https://example.test/x',
      startingBidCents: o.startingBidCents ?? 1000,
      minIncrementCents: 100,
      startsAt: new Date(now + (o.startsInMs ?? -HOUR)),
      originalEndsAt: endsAt,
      endsAt,
      currentBidCents: o.currentBidCents ?? null,
      cancelledAt: o.cancelled ? new Date(now) : null,
      closedAt: o.closed ? new Date(now) : null,
      outcome: o.outcome ?? null,
      finalCents: o.finalCents ?? null,
    },
  });
}
