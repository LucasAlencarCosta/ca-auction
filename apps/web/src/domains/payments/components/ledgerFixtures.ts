import type { Page, Wallet, WalletEntryView } from '@leiloes/shared';

/** Test/preview fixtures of the wallet and its ledger. */
export const makeWallet = (totalCents = 600000, committedCents = 480000): Wallet => ({
  totalCents,
  committedCents,
  availableCents: totalCents - committedCents,
});

export const makeEntries = (): WalletEntryView[] => [
  { id: 'e4', type: 'COMMIT', amountCents: 480000, lotId: 'lot-1', lotTitle: 'Black Lotus', createdAt: '2026-10-22T20:41:00.000Z' },
  { id: 'e3', type: 'RELEASE', amountCents: 465000, lotId: 'lot-1', lotTitle: 'Black Lotus', createdAt: '2026-10-22T20:40:00.000Z' },
  { id: 'e2', type: 'SETTLEMENT_DEBIT', amountCents: 9500, lotId: 'lot-2', lotTitle: 'Sol Ring', createdAt: '2026-10-22T18:12:00.000Z' },
  { id: 'e1', type: 'DEPOSIT', amountCents: 500000, lotId: null, lotTitle: null, createdAt: '2026-10-22T17:30:00.000Z' },
];

export const makeEntriesPage = (items = makeEntries(), page = 1, total = items.length, pageSize = 12): Page<WalletEntryView> => ({ items, page, pageSize, total });
