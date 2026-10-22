import { GENESIS, buildEntry, canonicalJson, checkChain, computeHash, normalizePayload, ChainEntry, BidRecord } from '../domain/chain';

const SECRET = 'unit-secret';
const T0 = new Date('2030-01-01T10:00:00.000Z');
const at = (n: number) => new Date(T0.getTime() + n * 60_000);

/** BID, BID, EXTENSION, BID: the bids table agrees with the chain. */
function sample(secret = SECRET) {
  const bids: BidRecord[] = [];
  const entries: ChainEntry[] = [];
  const push = (type: 'BID' | 'EXTENSION', payload: Record<string, unknown>, createdAt: Date) =>
    entries.push(buildEntry(secret, { lotId: 'lot-1', type, payload, createdAt }, entries[entries.length - 1] ?? null));
  const bid = (n: number, bidderId: string, amountCents: number) => {
    const b: BidRecord = { id: `bid-${n}`, seq: n, bidderId, amountCents, createdAt: at(n) };
    bids.push(b);
    push('BID', { bidId: b.id, bidderId, amountCents, at: b.createdAt.toISOString() }, b.createdAt);
  };
  bid(1, 'u1', 1000);
  bid(2, 'u2', 1100);
  push('EXTENSION', { endsAt: at(60).toISOString(), extendedMs: 1000, addedMs: 1000, at: at(3).toISOString() }, at(3));
  bid(3, 'u1', 1200);
  const head = entries[entries.length - 1].hash;
  return { entries, bids, lot: { chainHead: head as string | null, bidCount: 3 }, head };
}
const check = (s: ReturnType<typeof sample>, over: Partial<{ entries: ChainEntry[]; bids: BidRecord[]; lot: { chainHead: string | null; bidCount: number }; receiptHead: string | null }> = {}) =>
  checkChain(SECRET, { entries: s.entries, bids: s.bids, lot: s.lot, ...over });

describe('canonicalJson', () => {
  it('sorts keys at every level and drops undefined, independent of insertion order', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { y: 1, x: undefined }], c: null } })).toBe('{"a":{"c":null,"d":[3,{"y":1}]},"b":1}');
    expect(canonicalJson({ a: 1, b: 2 })).toBe(canonicalJson({ b: 2, a: 1 }));
  });
});

describe('normalizePayload', () => {
  it('turns dates into ISO text and removes undefined, like a database round trip', () => {
    expect(normalizePayload({ at: T0, x: undefined, n: 1 })).toEqual({ at: '2030-01-01T10:00:00.000Z', n: 1 });
  });
});

describe('computeHash / buildEntry', () => {
  it('is deterministic, depends on the secret and on every field (BR-AUD-03)', () => {
    const f = { lotId: 'l', seq: 1, type: 'BID', payload: { a: 1 }, prevHash: GENESIS, createdAt: T0 };
    const h = computeHash(SECRET, f);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(computeHash(SECRET, { ...f })).toBe(h);
    expect(computeHash('other', f)).not.toBe(h);
    for (const change of [{ lotId: 'm' }, { seq: 2 }, { type: 'CLOSED' }, { payload: { a: 2 } }, { prevHash: 'x' }, { createdAt: at(1) }]) {
      expect(computeHash(SECRET, { ...f, ...change })).not.toBe(h);
    }
  });
  it('chains from GENESIS and links each entry to the previous hash', () => {
    const s = sample();
    expect(s.entries[0].seq).toBe(1);
    expect(s.entries[0].prevHash).toBe(GENESIS);
    expect(s.entries[1].prevHash).toBe(s.entries[0].hash);
    expect(s.entries.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });
});

describe('checkChain', () => {
  it('accepts an intact chain (BR-AUD-02)', () => {
    expect(check(sample())).toEqual({ firstBrokenSeq: null, problems: [] });
  });
  it('accepts an empty lot', () => {
    expect(checkChain(SECRET, { entries: [], bids: [], lot: { chainHead: null, bidCount: 0 } }).firstBrokenSeq).toBeNull();
  });
  it('accepts entries given out of order (sorted by seq first)', () => {
    const s = sample();
    expect(check(s, { entries: [...s.entries].reverse() }).firstBrokenSeq).toBeNull();
  });
  it('detects an altered amount, bidder or time at the right seq', () => {
    for (const mutate of [
      (e: ChainEntry) => ({ ...e, payload: { ...(e.payload as object), amountCents: 9999 } }),
      (e: ChainEntry) => ({ ...e, payload: { ...(e.payload as object), bidderId: 'u9' } }),
      (e: ChainEntry) => ({ ...e, createdAt: at(99) }),
    ]) {
      const s = sample();
      const entries = s.entries.map((e) => (e.seq === 2 ? mutate(e) : e));
      expect(check(s, { entries }).firstBrokenSeq).toBe(2);
    }
  });
  it('detects an entry removed from the middle', () => {
    const s = sample();
    expect(check(s, { entries: s.entries.filter((e) => e.seq !== 2) }).firstBrokenSeq).toBe(2);
  });
  it('detects removal of the LAST entry and reports the next expected seq (BR-AUD-04)', () => {
    const s = sample();
    expect(check(s, { entries: s.entries.slice(0, 3) }).firstBrokenSeq).toBe(4);
    expect(check(s, { entries: s.entries.slice(0, 2) }).firstBrokenSeq).toBe(3);
    expect(check(s, { entries: [] }).firstBrokenSeq).toBe(1);
  });
  it('detects an inserted entry', () => {
    const s = sample();
    const forged: ChainEntry = { lotId: 'lot-1', seq: 5, type: 'BID', payload: {}, prevHash: s.head, hash: 'f'.repeat(64), createdAt: at(10) };
    expect(check(s, { entries: [...s.entries, forged] }).firstBrokenSeq).toBe(5);
  });
  it('detects reordered entries', () => {
    const s = sample();
    const [a, b, c, d] = s.entries;
    expect(check(s, { entries: [a, { ...c, seq: 2 }, { ...b, seq: 3 }, d] }).firstBrokenSeq).toBe(2);
  });
  it('detects a chain rebuilt with another secret even if internally consistent', () => {
    const forged = sample('attacker-secret');
    expect(check(forged, { lot: { chainHead: forged.head, bidCount: 3 } }).firstBrokenSeq).toBe(1);
  });
  it('detects a changed lots.chainHead, bidCount (up and down) and receipt head', () => {
    const s = sample();
    expect(check(s, { lot: { chainHead: 'x', bidCount: 3 } }).firstBrokenSeq).toBe(5);
    expect(check(s, { lot: { chainHead: null, bidCount: 3 } }).firstBrokenSeq).toBe(5);
    expect(check(s, { lot: { ...s.lot, bidCount: 4 } }).firstBrokenSeq).toBe(5);
    expect(check(s, { lot: { ...s.lot, bidCount: 2 } }).firstBrokenSeq).toBe(4);
    expect(check(s, { receiptHead: 'x' }).firstBrokenSeq).toBe(5);
    expect(check(s, { receiptHead: s.head }).firstBrokenSeq).toBeNull();
  });
  it('points to the entry after a head that refers to an earlier entry', () => {
    const s = sample();
    expect(check(s, { lot: { chainHead: s.entries[1].hash, bidCount: 3 } }).firstBrokenSeq).toBe(3);
  });
  it('detects divergence with the bids table: amount, bidder, time, order, removed and inserted bids', () => {
    const s = sample();
    const patch = (n: number, over: Partial<BidRecord>) => s.bids.map((b) => (b.seq === n ? { ...b, ...over } : b));
    expect(check(s, { bids: patch(2, { amountCents: 5 }) }).firstBrokenSeq).toBe(2);
    expect(check(s, { bids: patch(2, { bidderId: 'u9' }) }).firstBrokenSeq).toBe(2);
    expect(check(s, { bids: patch(3, { createdAt: at(50) }) }).firstBrokenSeq).toBe(4);
    expect(check(s, { bids: patch(3, { seq: 9 }) }).firstBrokenSeq).toBe(4);
    expect(check(s, { bids: s.bids.filter((b) => b.seq !== 1) }).firstBrokenSeq).toBe(1);
    expect(check(s, { bids: [...s.bids, { id: 'x', seq: 4, bidderId: 'u1', amountCents: 5000, createdAt: at(7) }] }).firstBrokenSeq).toBe(5);
  });
});
