import type { CatalogItem } from '@leiloes/shared';

/** Test fixture: a normalized catalog item (BR-EXT) with sensible defaults. */
export const makeItem = (over: Partial<CatalogItem> = {}): CatalogItem => ({
  source: 'scryfall',
  sourceId: 'lotus-1',
  title: 'Black Lotus',
  subtitle: 'Vintage Masters · 2014',
  imageUrl: 'https://img.test/black-lotus.jpg',
  attributes: [
    { key: 'set', value: 'Vintage Masters' },
    { key: 'rarity', value: 'bonus' },
    { key: 'type', value: 'Artifact' },
  ],
  sourceUrl: 'https://scryfall.com/card/lotus-1',
  inActiveLot: false,
  fromCache: false,
  ...over,
});
