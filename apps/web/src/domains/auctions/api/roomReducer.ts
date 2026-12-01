import type { BidRow, LotBidEvent, LotClosedEvent, LotExtendedEvent, LotRoom, PlaceBidResult } from '@leiloes/shared';
import type { LotStateEvent } from '@/shared/lib/socket';

/**
 * Pure state transitions of the cached lot room (BR-PERF-03). Every socket event, poll response and bid response goes
 * through one of these functions, so repeated or out-of-order input (compared by `bid.seq`) can never regress the room.
 */

const isTerminal = (state: LotRoom['state']) => state === 'ENDED' || state === 'CANCELLED';
const laterIso = (a: string, b: string) => (Date.parse(b) > Date.parse(a) ? b : a);

/** Highest bid sequence the room already knows (BR-BID-10: seq is 1..n without gaps). */
export function lastSeq(room: Pick<LotRoom, 'bidCount' | 'history'>): number {
  return room.history.reduce((max, b) => Math.max(max, b.seq), room.bidCount);
}

/** True when a bid event skips a sequence number, i.e. we missed an event and should resync. */
export function hasSeqGap(room: LotRoom, e: Pick<LotBidEvent, 'bid'>): boolean {
  return e.bid.seq > lastSeq(room) + 1;
}

/** Rank by each bidder's highest bid (BR-BID-11), from the history we hold. */
function rankOf(history: BidRow[], pseudonym: string, myHighestCents: number): number {
  const best = new Map<string, number>();
  for (const b of history) best.set(b.pseudonym, Math.max(best.get(b.pseudonym) ?? 0, b.amountCents));
  let ahead = 0;
  for (const [who, amount] of best) if (who !== pseudonym && amount > myHighestCents) ahead += 1;
  return ahead + 1;
}

function viewerAfterBid(room: LotRoom, history: BidRow[], leaderPseudonym: string): LotRoom['viewer'] {
  const viewer = room.viewer;
  if (!viewer) return viewer;
  const mine = history.filter((b) => b.pseudonym === viewer.pseudonym);
  if (mine.length === 0 && viewer.myHighestCents == null) return viewer; // still not bidding
  const myHighestCents = Math.max(viewer.myHighestCents ?? 0, ...mine.map((b) => b.amountCents));
  const leading = leaderPseudonym === viewer.pseudonym;
  return {
    ...viewer,
    status: leading ? 'LEADING' : 'OUTBID',
    rank: leading ? 1 : rankOf(history, viewer.pseudonym, myHighestCents),
    myHighestCents,
  };
}

/** A full state (socket snapshot, GET /lots/:id, bid response) replaces the room unless it is older than what we hold. */
export function applySnapshot(prev: LotRoom | undefined, next: LotRoom): LotRoom {
  if (!prev || prev.id !== next.id) return next;
  if (lastSeq(next) < lastSeq(prev)) return prev;
  if (isTerminal(prev.state) && !isTerminal(next.state)) return prev; // closed/cancelled is final
  if (lastSeq(next) === lastSeq(prev) && next.extendedMs < prev.extendedMs) return prev;
  return next;
}

export function applyBid(prev: LotRoom, e: LotBidEvent): LotRoom {
  if (e.lotId !== prev.id || e.bid.seq <= lastSeq(prev)) return prev; // repeated or out of order
  const history = [e.bid, ...prev.history.filter((b) => b.seq !== e.bid.seq)].sort((a, b) => b.seq - a.seq);
  return {
    ...prev,
    state: prev.state === 'SCHEDULED' ? 'LIVE' : prev.state,
    history,
    currentBidCents: e.currentBidCents,
    minNextBidCents: e.minNextBidCents,
    bidCount: Math.max(e.bidCount, e.bid.seq),
    leaderPseudonym: e.leaderPseudonym,
    endsAt: laterIso(prev.endsAt, e.endsAt),
    serverNow: e.serverNow,
    viewer: viewerAfterBid(prev, history, e.leaderPseudonym),
  };
}

export function applyExtended(prev: LotRoom, e: LotExtendedEvent): LotRoom {
  if (e.lotId !== prev.id || e.extendedMs <= prev.extendedMs) return prev; // repeated or out of order
  return { ...prev, endsAt: laterIso(prev.endsAt, e.endsAt), extendedMs: e.extendedMs, serverNow: e.serverNow };
}

export function applyOpened(prev: LotRoom, e: LotStateEvent): LotRoom {
  if (e.lotId !== prev.id || prev.state !== 'SCHEDULED') return prev;
  return { ...prev, state: 'LIVE', serverNow: e.serverNow ?? prev.serverNow };
}

export function applyClosed(prev: LotRoom, e: LotClosedEvent): LotRoom {
  if (e.lotId !== prev.id || isTerminal(prev.state)) return prev;
  const viewer = prev.viewer;
  let nextViewer = viewer;
  if (viewer && viewer.status !== 'WON' && viewer.status !== 'LOST') {
    if (e.outcome === 'SOLD' && e.winnerPseudonym === viewer.pseudonym) nextViewer = { ...viewer, status: 'WON', rank: 1 };
    else if (viewer.myHighestCents != null) nextViewer = { ...viewer, status: 'LOST' };
  }
  return {
    ...prev,
    state: 'ENDED',
    outcome: e.outcome,
    finalCents: e.finalCents,
    winnerPseudonym: e.winnerPseudonym,
    serverNow: e.serverNow,
    viewer: nextViewer,
  };
}

export function applyCancelled(prev: LotRoom, e: LotStateEvent): LotRoom {
  if (e.lotId !== prev.id || isTerminal(prev.state)) return prev;
  return { ...prev, state: 'CANCELLED', serverNow: e.serverNow ?? prev.serverNow };
}

/** The response of POST /lots/:id/bids already counts as an update (the socket event with the same seq is then ignored). */
export function applyPlaceBidResult(prev: LotRoom | undefined, result: PlaceBidResult): LotRoom {
  return applySnapshot(prev, result.lot);
}
