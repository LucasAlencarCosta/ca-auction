import type { CatalogItem } from '@leiloes/shared';

/** Test-mode simulation of the external API (BR-QA-07). */
export const CATALOG_MODES = ['normal', 'down', 'rate_limited', 'no_image', 'no_title'] as const;
export type CatalogMode = (typeof CATALOG_MODES)[number];

/** Normalized item as stored in the cache and copied into a lot (without the per-request flags). */
export type CatalogSnapshot = Omit<CatalogItem, 'inActiveLot' | 'fromCache'>;

/** Subset of the Scryfall card JSON that the system reads. */
export interface ScryfallCard {
  id?: string;
  name?: string;
  set_name?: string;
  released_at?: string;
  rarity?: string;
  type_line?: string;
  artist?: string;
  scryfall_uri?: string;
  image_uris?: { normal?: string; large?: string; small?: string };
  card_faces?: { name?: string; type_line?: string; artist?: string; image_uris?: { normal?: string } }[];
}
