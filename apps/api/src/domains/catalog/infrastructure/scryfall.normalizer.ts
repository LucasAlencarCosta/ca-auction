import type { ItemAttribute } from '@leiloes/shared';
import type { CatalogSnapshot, ScryfallCard } from '../domain/catalog.types';

export const SCRYFALL_SOURCE = 'scryfall';

const clean = (s?: string | null) => (typeof s === 'string' ? s.trim() : '');

/**
 * Normalizes a Scryfall card into the system's CatalogItem format (BR-EXT-01).
 * Attribute keys are language-neutral (the web translates them); values are raw source values.
 * Returns null when the card is invalid (no id or no title): callers drop it from lists or answer ITEM_UNAVAILABLE.
 */
export function toCatalogItem(card: ScryfallCard | null | undefined): CatalogSnapshot | null {
  if (!card) return null;
  const sourceId = clean(card.id);
  const title = clean(card.name);
  if (!sourceId || !title) return null;
  const face0 = card.card_faces?.[0];

  const setName = clean(card.set_name);
  const releasedAt = clean(card.released_at);
  const releaseDate = /^\d{4}-\d{2}-\d{2}/.exec(releasedAt)?.[0] ?? '';
  const year = /^\d{4}/.exec(releasedAt)?.[0] ?? '';
  const subtitle = [setName, year].filter(Boolean).join(' · ');

  const attributes: ItemAttribute[] = [];
  const add = (key: string, value: string) => { if (value) attributes.push({ key, value }); };
  add('set', setName);
  add('rarity', clean(card.rarity));
  add('releaseDate', releaseDate);
  add('type', clean(card.type_line) || clean(face0?.type_line));
  add('artist', clean(card.artist) || clean(face0?.artist));

  return {
    source: SCRYFALL_SOURCE,
    sourceId,
    title,
    subtitle,
    imageUrl: card.image_uris?.normal || face0?.image_uris?.normal || null,
    attributes,
    sourceUrl: clean(card.scryfall_uri) || `https://scryfall.com/card/${sourceId}`,
  };
}
