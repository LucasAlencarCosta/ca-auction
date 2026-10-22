import { createHmac } from 'crypto';

/**
 * Pure hash-chain module (F10, BR-AUD-*): no database, no clock, no Nest. Everything here is deterministic and unit-testable.
 */

export type AuditType = 'BID' | 'EXTENSION' | 'CANCELLED' | 'CLOSED';

/** prevHash of the first entry of every lot. */
export const GENESIS = 'GENESIS';

export interface ChainFields {
  lotId: string;
  seq: number;
  type: string;
  payload: unknown;
  prevHash: string;
  createdAt: Date;
}
export interface ChainEntry extends ChainFields {
  hash: string;
}

/** Canonical JSON: keys sorted alphabetically at every level, no whitespace (independent of jsonb key order). */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : canonicalJson(x))).join(',') + ']';
  const o = v as Record<string, unknown>;
  return (
    '{' +
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canonicalJson(o[k]))
      .join(',') +
    '}'
  );
}

/** Makes the stored payload exactly what will be read back from the database (no undefined, dates become ISO text). */
export const normalizePayload = <T>(p: T): T => JSON.parse(JSON.stringify(p));

/** HMAC-SHA256(secret, canonical JSON of {lotId, seq, type, payload, prevHash, createdAt}). */
export function computeHash(secret: string, f: ChainFields): string {
  const body = canonicalJson({
    lotId: f.lotId,
    seq: f.seq,
    type: f.type,
    payload: f.payload,
    prevHash: f.prevHash,
    createdAt: f.createdAt.toISOString(),
  });
  return createHmac('sha256', secret).update(body).digest('hex');
}

/** Builds the next entry of a chain (the previous one is null for the first entry). */
export function buildEntry(
  secret: string,
  input: { lotId: string; type: AuditType; payload: unknown; createdAt: Date },
  previous: { seq: number; hash: string } | null,
): ChainEntry {
  const fields: ChainFields = {
    lotId: input.lotId,
    seq: (previous?.seq ?? 0) + 1,
    type: input.type,
    payload: normalizePayload(input.payload),
    prevHash: previous?.hash ?? GENESIS,
    createdAt: input.createdAt,
  };
  return { ...fields, hash: computeHash(secret, fields) };
}

/** A row of the `bids` table, reduced to what the chain must agree with. */
export interface BidRecord {
  id: string;
  seq: number;
  bidderId: string;
  amountCents: number;
  createdAt: Date;
}

export interface ChainInput {
  entries: ChainEntry[];
  bids: BidRecord[];
  /** lots.chainHead and lots.bidCount. */
  lot: { chainHead: string | null; bidCount: number };
  /** receipts.chainHead when the lot has a receipt. */
  receiptHead?: string | null;
}

export interface ChainProblem {
  seq: number;
  reason: string;
}
export interface ChainCheck {
  /** First seq from which the sequence is no longer trustworthy (null = intact). */
  firstBrokenSeq: number | null;
  /** Detected problems (diagnostics/tests); never contain personal data. */
  problems: ChainProblem[];
}

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/**
 * Verifies a lot's chain against every anchor (BR-AUD-02..05). Entries are sorted by seq first. Detects:
 *  (a) altered entry: recomputed HMAC differs from the stored hash;
 *  (b) entry removed from the middle: seq gap / prevHash that is not the previous hash;
 *  (c) inserted entry: wrong seq/prevHash or a forged hash;
 *  (d) reordered entries: seq is part of the hash and of the link;
 *  (e) removed LAST entries: the recomputed head must equal lots.chainHead (and receipts.chainHead), and
 *      lots.bidCount must equal the number of BID entries. If only the tail is missing, the break is the next expected seq;
 *  (f) divergence between the `bids` table and the BID entries (amount, bidder, time, order, missing or extra bids).
 */
export function checkChain(secret: string, input: ChainInput): ChainCheck {
  const problems: ChainProblem[] = [];
  const entries = [...input.entries].sort((a, b) => a.seq - b.seq);
  const add = (seq: number, reason: string) => problems.push({ seq: Math.max(1, seq), reason });

  // (a)-(d): the links
  const positionByHash = new Map<string, number>();
  let prev = GENESIS;
  entries.forEach((e, i) => {
    const expected = i + 1;
    if (e.seq !== expected) add(Math.min(expected, e.seq), 'sequence gap, insertion or reordering');
    if (e.prevHash !== prev) add(Math.min(expected, e.seq), 'broken link (prevHash does not match)');
    if (computeHash(secret, e) !== e.hash) add(e.seq, 'hash mismatch (entry altered)');
    if (!positionByHash.has(e.hash)) positionByHash.set(e.hash, i);
    prev = e.hash;
  });
  const last = entries.length ? entries[entries.length - 1] : null;
  const nextSeq = (last?.seq ?? 0) + 1;

  // (e): anchors outside the chain
  const anchors = [{ name: 'lots.chainHead', head: input.lot.chainHead }, ...(input.receiptHead !== undefined ? [{ name: 'receipts.chainHead', head: input.receiptHead }] : [])];
  for (const a of anchors) {
    if (a.head === (last?.hash ?? null)) continue;
    const at = a.head ? positionByHash.get(a.head) : undefined;
    // anchor points to an earlier entry => something was appended after it; otherwise entries are missing at the end
    add(at != null && at < entries.length - 1 ? entries[at + 1].seq : nextSeq, `chain head does not match ${a.name}`);
  }

  // (e) + (f): the BID entries versus lots.bidCount and the bids table
  const bidEntries = entries.filter((e) => e.type === 'BID');
  if (input.lot.bidCount !== bidEntries.length) {
    add(input.lot.bidCount < bidEntries.length ? bidEntries[input.lot.bidCount].seq : nextSeq, 'lots.bidCount does not match the BID entries');
  }
  const bidsById = new Map(input.bids.map((b) => [b.id, b]));
  const referenced = new Set<string>();
  bidEntries.forEach((e, i) => {
    const p = asRecord(e.payload);
    const bid = typeof p.bidId === 'string' ? bidsById.get(p.bidId) : undefined;
    if (!bid) return add(e.seq, 'bid recorded in the chain is missing from the bids table');
    referenced.add(bid.id);
    if (bid.bidderId !== p.bidderId) add(e.seq, 'bids table disagrees on the bidder');
    if (bid.amountCents !== p.amountCents) add(e.seq, 'bids table disagrees on the amount');
    if (typeof p.at !== 'string' || bid.createdAt.getTime() !== new Date(p.at).getTime()) add(e.seq, 'bids table disagrees on the time');
    if (bid.seq !== i + 1) add(e.seq, 'bids table disagrees on the bid order');
  });
  for (const b of input.bids) {
    if (!referenced.has(b.id)) add(bidEntries[b.seq - 1]?.seq ?? nextSeq, 'bids table has a bid that is not in the chain');
  }

  return { firstBrokenSeq: problems.length ? Math.min(...problems.map((p) => p.seq)) : null, problems };
}
