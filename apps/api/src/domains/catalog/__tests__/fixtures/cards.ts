/** Realistic Scryfall payloads (trimmed to the commonly present fields). */
export const BLACK_LOTUS = {
  object: 'card',
  id: '5f8287b1-5bb6-5f4c-ad17-316a40d5bb0c',
  name: 'Black Lotus',
  released_at: '2014-06-16',
  layout: 'normal',
  image_uris: {
    small: 'https://cards.scryfall.io/small/front/5/f/5f8287b1-5bb6-5f4c-ad17-316a40d5bb0c.jpg',
    normal: 'https://cards.scryfall.io/normal/front/5/f/5f8287b1-5bb6-5f4c-ad17-316a40d5bb0c.jpg',
    large: 'https://cards.scryfall.io/large/front/5/f/5f8287b1-5bb6-5f4c-ad17-316a40d5bb0c.jpg',
  },
  type_line: 'Artifact',
  rarity: 'bonus',
  set_name: 'Vintage Masters',
  artist: 'Chris Rahn',
  scryfall_uri: 'https://scryfall.com/card/vma/4/black-lotus?utm_source=api',
};

export const DELVER = {
  object: 'card',
  id: '11bf83bb-c95b-4b4f-9a56-ce7a1816307a',
  name: 'Delver of Secrets // Insectile Aberration',
  released_at: '2011-09-30',
  layout: 'transform',
  type_line: 'Creature — Human Wizard // Creature — Human Insect',
  rarity: 'common',
  set_name: 'Innistrad',
  scryfall_uri: 'https://scryfall.com/card/isd/51/delver-of-secrets-insectile-aberration?utm_source=api',
  card_faces: [
    {
      name: 'Delver of Secrets',
      type_line: 'Creature — Human Wizard',
      artist: 'Nils Hamm',
      image_uris: { normal: 'https://cards.scryfall.io/normal/front/1/1/11bf83bb-c95b-4b4f-9a56-ce7a1816307a.jpg' },
    },
    {
      name: 'Insectile Aberration',
      type_line: 'Creature — Human Insect',
      artist: 'Nils Hamm',
      image_uris: { normal: 'https://cards.scryfall.io/normal/back/1/1/11bf83bb-c95b-4b4f-9a56-ce7a1816307a.jpg' },
    },
  ],
};

export const NO_IMAGE_CARD = {
  object: 'card',
  id: '0c0c0c0c-aaaa-4bbb-8ccc-0123456789ab',
  name: 'Mystery Promo',
  released_at: '2020-01-01',
  type_line: 'Sorcery',
  rarity: 'rare',
  set_name: 'Promo Pack',
  scryfall_uri: 'https://scryfall.com/card/ppk/1/mystery-promo',
};

export const NO_TITLE_CARD = { ...NO_IMAGE_CARD, id: '0d0d0d0d-aaaa-4bbb-8ccc-0123456789ab', name: '' };

export const searchResponse = (cards: unknown[]) => ({ object: 'list', total_cards: cards.length, has_more: false, data: cards });

export const NOT_FOUND_BODY = {
  object: 'error',
  code: 'not_found',
  status: 404,
  details: 'Your query didn’t match any cards. Adjust your search terms or refine your query.',
};
