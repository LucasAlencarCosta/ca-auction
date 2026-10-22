import type { AuditRow, AuditView } from '@leiloes/shared';

/** Test/preview fixtures of the public audit view. */
export const makeAuditLot = (overrides: Partial<AuditView['lot']> = {}): AuditView['lot'] => ({
  id: 'lot-1',
  title: 'Sol Ring',
  subtitle: 'Commander Legends · 2020',
  imageUrl: null,
  state: 'ENDED',
  startsAt: '2026-10-22T19:00:00.000Z',
  endsAt: '2026-10-22T20:03:21.000Z',
  originalEndsAt: '2026-10-22T20:01:21.000Z',
  startingBidCents: 60000,
  currentBidCents: 85000,
  minNextBidCents: 90000,
  minIncrementCents: 5000,
  bidCount: 6,
  sellerName: 'Galeria Vintage',
  outcome: 'SOLD',
  finalCents: 85000,
  winnerPseudonym: 'B21C',
  ...overrides,
});

const bid = (seq: number, pseudonym: string, amountCents: number, at: string, ok = true): AuditRow => ({ seq, type: 'BID', pseudonym, amountCents, at, meta: null, ok });

/** Six bids, one extension and the closing entry. */
export const makeAuditEntries = (): AuditRow[] => [
  bid(1, '7F3A', 60000, '2026-10-22T19:58:10.000Z'),
  bid(2, 'B21C', 65000, '2026-10-22T19:59:02.000Z'),
  bid(3, '7F3A', 70000, '2026-10-22T19:59:44.000Z'),
  bid(4, 'B21C', 75000, '2026-10-22T20:00:30.000Z'),
  bid(5, '7F3A', 80000, '2026-10-22T20:01:15.000Z'),
  { seq: 6, type: 'EXTENSION', pseudonym: null, amountCents: null, at: '2026-10-22T20:01:15.000Z', meta: { addedMs: 120000, extendedMs: 120000, endsAt: '2026-10-22T20:03:21.000Z' }, ok: true },
  bid(7, 'B21C', 85000, '2026-10-22T20:01:59.000Z'),
  { seq: 8, type: 'CLOSED', pseudonym: 'B21C', amountCents: 85000, at: '2026-10-22T20:03:21.000Z', meta: { outcome: 'SOLD' }, ok: true },
];

export const makeIntactAudit = (overrides: Partial<AuditView> = {}): AuditView => ({
  lot: makeAuditLot(),
  status: 'INTACT',
  firstBrokenSeq: null,
  verifiedAt: '2026-10-22T20:52:03.000Z',
  entries: makeAuditEntries(),
  ...overrides,
});

/** Tampered from entry 4 on: rows 4..8 are not ok (BR-AUD-05). */
export const makeTamperedAudit = (firstBrokenSeq = 4): AuditView =>
  makeIntactAudit({
    status: 'TAMPERED',
    firstBrokenSeq,
    entries: makeAuditEntries().map((row) => ({ ...row, ok: row.seq < firstBrokenSeq })),
  });
