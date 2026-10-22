import { describe, expect, it } from 'vitest';
import { bidBlockReason, effectiveLotState, parseRestoredAmount, roomPath, signInToBidPath } from './roomState';
import { isoIn, makeRoom, viewerOf } from './roomFixtures';

const base = { serverNowMs: Date.now(), canBid: true, connection: 'connected' as const };

describe('bidBlockReason (BR-BID-07 order)', () => {
  it('is open for a live lot', () => {
    expect(bidBlockReason({ ...base, room: makeRoom() })).toBeNull();
  });
  it('explains the leader, not started, ended, cancelled, auctioneer and reconnecting', () => {
    expect(bidBlockReason({ ...base, room: makeRoom({ viewer: viewerOf('LEADING', 1, 480_000) }) })).toBe('LEADING');
    expect(bidBlockReason({ ...base, room: makeRoom({ state: 'SCHEDULED' }) })).toBe('NOT_STARTED');
    expect(bidBlockReason({ ...base, room: makeRoom({ state: 'ENDED' }) })).toBe('ENDED');
    expect(bidBlockReason({ ...base, room: makeRoom({ state: 'CANCELLED' }) })).toBe('CANCELLED');
    expect(bidBlockReason({ ...base, canBid: false, room: makeRoom() })).toBe('AUCTIONEER');
    expect(bidBlockReason({ ...base, connection: 'reconnecting', room: makeRoom() })).toBe('RECONNECTING');
  });
  it('a live lot whose end already passed counts as ended (BR-BID-01: the end is exclusive)', () => {
    const room = makeRoom({ endsAt: isoIn(-1000) });
    expect(effectiveLotState(room, Date.now())).toBe('ENDED');
    expect(bidBlockReason({ ...base, room })).toBe('ENDED');
  });
});

describe('sign-in round trip (BR-BID-05)', () => {
  it('encodes the room path with the amount inside `next`, so the sign-in page can send the user back with it', () => {
    expect(roomPath('lot-1')).toBe('/lots/lot-1');
    const url = new URL(signInToBidPath('lot-1', 12_000), 'http://x');
    expect(url.pathname).toBe('/sign-in');
    expect(url.searchParams.get('next')).toBe('/lots/lot-1?amount=12000');
  });
  it('only accepts a positive integer amount when restoring', () => {
    expect(parseRestoredAmount('12000')).toBe(12_000);
    for (const bad of [null, '', '0', '-5', '12.5', 'abc', '99999999999999']) expect(parseRestoredAmount(bad)).toBeNull();
  });
});
