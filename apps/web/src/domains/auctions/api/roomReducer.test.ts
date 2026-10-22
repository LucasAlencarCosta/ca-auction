import { describe, expect, it } from 'vitest';
import type { LotBidEvent, LotClosedEvent, LotExtendedEvent } from '@leiloes/shared';
import { applyBid, applyCancelled, applyClosed, applyExtended, applyOpened, applyPlaceBidResult, applySnapshot, hasSeqGap, lastSeq } from './roomReducer';
import { isoIn, makeBid, makeRoom, viewerOf } from './roomFixtures';

const bidEvent = (seq: number, pseudonym: string, amountCents: number, extra: Partial<LotBidEvent> = {}): LotBidEvent => ({
  lotId: 'lot-1',
  bid: makeBid(seq, pseudonym, amountCents, 0),
  currentBidCents: amountCents,
  minNextBidCents: amountCents + 5_000,
  bidCount: seq,
  leaderPseudonym: pseudonym,
  endsAt: isoIn(5 * 60_000),
  serverNow: new Date().toISOString(),
  ...extra,
});

describe('room reducer: lot:bid', () => {
  it('prepends the bid, updates the price, count, leader and minimum (BR-BID-10)', () => {
    const next = applyBid(makeRoom(), bidEvent(24, 'AAAA', 490_000));
    expect(next.history[0]).toMatchObject({ seq: 24, pseudonym: 'AAAA' });
    expect(next).toMatchObject({ currentBidCents: 490_000, minNextBidCents: 495_000, bidCount: 24, leaderPseudonym: 'AAAA' });
    expect(lastSeq(next)).toBe(24);
  });

  it('ignores a repeated seq and an older seq (out of order)', () => {
    const room = applyBid(makeRoom(), bidEvent(25, 'AAAA', 500_000, { bidCount: 25 }));
    expect(applyBid(room, bidEvent(25, 'AAAA', 500_000, { bidCount: 25 }))).toBe(room);
    const stale = applyBid(room, bidEvent(24, 'BBBB', 490_000));
    expect(stale).toBe(room);
    expect(stale.currentBidCents).toBe(500_000);
  });

  it('ignores events of another lot', () => {
    const room = makeRoom();
    expect(applyBid(room, bidEvent(24, 'AAAA', 490_000, { lotId: 'other' }))).toBe(room);
  });

  it('detects a gap in the sequence so the room can be resynced', () => {
    const room = makeRoom();
    expect(hasSeqGap(room, bidEvent(24, 'AAAA', 1))).toBe(false);
    expect(hasSeqGap(room, bidEvent(26, 'AAAA', 1))).toBe(true);
  });

  it('the viewer who is overtaken becomes OUTBID with the right rank (BR-BID-11)', () => {
    const room = makeRoom({
      leaderPseudonym: '9C2D',
      viewer: viewerOf('LEADING', 1, 480_000),
      history: [makeBid(23, '9C2D', 480_000), makeBid(22, '7F3A', 470_000)],
    });
    const next = applyBid(room, bidEvent(24, 'B21C', 490_000));
    expect(next.viewer).toMatchObject({ status: 'OUTBID', rank: 2, myHighestCents: 480_000 });
  });

  it('an outbid viewer slips another place when a new bidder joins above', () => {
    const room = makeRoom({
      leaderPseudonym: 'B21C',
      viewer: viewerOf('OUTBID', 2, 480_000),
      history: [makeBid(24, 'B21C', 490_000), makeBid(23, '9C2D', 480_000)],
    });
    expect(applyBid(room, bidEvent(25, '7F3A', 500_000)).viewer).toMatchObject({ status: 'OUTBID', rank: 3 });
  });

  it('the viewer who bids again is LEADING (rank 1) and a not-bidding viewer stays NONE', () => {
    const outbid = makeRoom({ leaderPseudonym: 'B21C', viewer: viewerOf('OUTBID', 2, 480_000) });
    expect(applyBid(outbid, bidEvent(24, '9C2D', 490_000)).viewer).toMatchObject({ status: 'LEADING', rank: 1, myHighestCents: 490_000 });
    const none = makeRoom({ viewer: viewerOf('NONE', null, null) });
    expect(applyBid(none, bidEvent(24, 'AAAA', 490_000)).viewer).toMatchObject({ status: 'NONE', rank: null });
  });

  it('a first bid on a scheduled lot opens it', () => {
    expect(applyBid(makeRoom({ state: 'SCHEDULED' }), bidEvent(24, 'AAAA', 490_000)).state).toBe('LIVE');
  });
});

describe('room reducer: lot:extended', () => {
  const ev = (extendedMs: number, endsAt: string): LotExtendedEvent => ({ lotId: 'lot-1', endsAt, extendedMs, addedMs: 120_000, serverNow: new Date().toISOString() });

  it('moves the end and records the accumulated extension (BR-TIME-01)', () => {
    const room = makeRoom();
    const endsAt = isoIn(7 * 60_000);
    expect(applyExtended(room, ev(120_000, endsAt))).toMatchObject({ endsAt, extendedMs: 120_000 });
  });

  it('ignores a repeated or older extension (the end never goes back)', () => {
    const room = makeRoom({ extendedMs: 240_000, endsAt: isoIn(9 * 60_000) });
    expect(applyExtended(room, ev(240_000, isoIn(9 * 60_000)))).toBe(room);
    expect(applyExtended(room, ev(120_000, isoIn(7 * 60_000)))).toBe(room);
  });

  it('a bid event never moves the end backwards', () => {
    const room = makeRoom({ endsAt: isoIn(9 * 60_000) });
    const next = applyBid(room, bidEvent(24, 'AAAA', 490_000, { endsAt: isoIn(5 * 60_000) }));
    expect(next.endsAt).toBe(room.endsAt);
  });
});

describe('room reducer: lot:opened / lot:closed / lot:cancelled', () => {
  it('opened turns SCHEDULED into LIVE and is a no-op otherwise', () => {
    expect(applyOpened(makeRoom({ state: 'SCHEDULED' }), { lotId: 'lot-1' }).state).toBe('LIVE');
    const live = makeRoom();
    expect(applyOpened(live, { lotId: 'lot-1' })).toBe(live);
  });

  const closed = (o: Partial<LotClosedEvent>): LotClosedEvent => ({
    lotId: 'lot-1',
    outcome: 'SOLD',
    finalCents: 480_000,
    winnerPseudonym: 'B21C',
    serverNow: new Date().toISOString(),
    ...o,
  });

  it('closed stores the result; the winner becomes WON, a loser LOST, and a non-bidder stays NONE', () => {
    const base = makeRoom({ viewer: viewerOf('LEADING', 1, 480_000) });
    expect(applyClosed(base, closed({ winnerPseudonym: '9C2D' }))).toMatchObject({ state: 'ENDED', outcome: 'SOLD', finalCents: 480_000, viewer: { status: 'WON', rank: 1 } });
    expect(applyClosed(makeRoom({ viewer: viewerOf('OUTBID', 2, 470_000) }), closed({})).viewer?.status).toBe('LOST');
    expect(applyClosed(makeRoom({ viewer: viewerOf('NONE', null, null) }), closed({})).viewer?.status).toBe('NONE');
  });

  it('closed without a winner is UNSOLD, and a closed lot ignores later events', () => {
    const ended = applyClosed(makeRoom({ currentBidCents: null, bidCount: 0, history: [] }), closed({ outcome: 'UNSOLD', finalCents: null, winnerPseudonym: null }));
    expect(ended).toMatchObject({ state: 'ENDED', outcome: 'UNSOLD', finalCents: null });
    expect(applyClosed(ended, closed({}))).toBe(ended);
    expect(applyCancelled(ended, { lotId: 'lot-1' })).toBe(ended);
    expect(applyBid(ended, bidEvent(1, 'AAAA', 10_000))).toMatchObject({ state: 'ENDED' });
  });

  it('cancelled turns the lot CANCELLED', () => {
    expect(applyCancelled(makeRoom(), { lotId: 'lot-1' }).state).toBe('CANCELLED');
  });
});

describe('room reducer: snapshots', () => {
  it('a snapshot replaces the state (join / reconnect)', () => {
    const prev = makeRoom();
    const snap = makeRoom({ currentBidCents: 500_000, bidCount: 25, history: [makeBid(25, 'AAAA', 500_000), makeBid(24, 'BBBB', 490_000)], viewer: viewerOf('OUTBID', 2, 480_000) });
    expect(applySnapshot(prev, snap)).toBe(snap);
  });

  it('a snapshot older than what we hold is ignored (slow poll after a socket event)', () => {
    const prev = makeRoom({ bidCount: 25, history: [makeBid(25, 'AAAA', 500_000)] });
    expect(applySnapshot(prev, makeRoom())).toBe(prev);
  });

  it('a closed lot does not go back to LIVE', () => {
    const prev = makeRoom({ state: 'ENDED', outcome: 'SOLD', finalCents: 480_000 });
    expect(applySnapshot(prev, makeRoom())).toBe(prev);
  });

  it('the first snapshot seeds the cache and the bid response counts as an update', () => {
    const snap = makeRoom();
    expect(applySnapshot(undefined, snap)).toBe(snap);
    const after = makeRoom({ bidCount: 24, currentBidCents: 490_000, history: [makeBid(24, '9C2D', 490_000), ...snap.history] });
    const result = applyPlaceBidResult(snap, { bid: after.history[0]!, lot: after, wallet: { totalCents: 1, committedCents: 1, availableCents: 0 } });
    expect(result).toBe(after);
    // the socket event with the same seq arriving afterwards is ignored
    expect(applyBid(result, bidEvent(24, '9C2D', 490_000))).toBe(result);
  });
});
