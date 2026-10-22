import { useEffect, useState } from 'react';
import type { BidRow, LotRoom } from '@leiloes/shared';
import type { LotSocketHandlers, SocketStatus } from '@/shared/lib/socket';

/** Test helpers for the room (fixtures + a controllable fake of the socket hook). Not imported by application code. */

export const isoIn = (ms: number): string => new Date(Date.now() + ms).toISOString();

export const makeBid = (seq: number, pseudonym: string, amountCents: number, atMs = -60_000 * (30 - seq)): BidRow => ({
  seq,
  pseudonym,
  amountCents,
  at: isoIn(atMs),
});

export function makeRoom(overrides: Partial<LotRoom> = {}): LotRoom {
  return {
    id: 'lot-1',
    title: 'Black Lotus',
    subtitle: 'Vintage Masters · 2014',
    imageUrl: null,
    state: 'LIVE',
    startsAt: isoIn(-3_600_000),
    endsAt: isoIn(5 * 60_000),
    startingBidCents: 10_000,
    currentBidCents: 480_000,
    minNextBidCents: 485_000,
    bidCount: 23,
    sellerName: 'Galeria Vintage',
    outcome: null,
    finalCents: null,
    winnerPseudonym: null,
    description: null,
    attributes: [
      { key: 'set', value: 'Vintage Masters' },
      { key: 'rarity', value: 'Bonus' },
      { key: 'releaseDate', value: '2014-06-16' },
    ],
    source: 'scryfall',
    sourceUrl: 'https://scryfall.com/card/vma/4',
    minIncrementCents: 5_000,
    originalEndsAt: isoIn(5 * 60_000),
    extendedMs: 0,
    serverNow: new Date().toISOString(),
    leaderPseudonym: 'B21C',
    history: [makeBid(23, 'B21C', 480_000), makeBid(22, '7F3A', 470_000), makeBid(21, 'B21C', 465_000)],
    receiptCode: null,
    viewer: null,
    ...overrides,
  };
}

export const viewerOf = (status: NonNullable<LotRoom['viewer']>['status'], rank: number | null, myHighestCents: number | null, pseudonym = '9C2D') => ({
  pseudonym,
  status,
  rank,
  myHighestCents,
});

// ---- fake of useLotSocket / useUserSocket ----
const listeners = new Set<(status: SocketStatus) => void>();
export const fakeSocket: { status: SocketStatus; handlers: LotSocketHandlers; lotId: string | undefined; setStatus: (s: SocketStatus) => void } = {
  status: 'connected',
  handlers: {},
  lotId: undefined,
  setStatus(status) {
    fakeSocket.status = status;
    listeners.forEach((l) => l(status));
  },
};

export function resetFakeSocket(): void {
  fakeSocket.status = 'connected';
  fakeSocket.handlers = {};
  fakeSocket.lotId = undefined;
  listeners.clear();
}

export function fakeUseLotSocket(lotId: string | undefined, handlers: LotSocketHandlers = {}): SocketStatus {
  const [status, setStatus] = useState<SocketStatus>(fakeSocket.status);
  fakeSocket.handlers = handlers;
  fakeSocket.lotId = lotId;
  useEffect(() => {
    listeners.add(setStatus);
    return () => void listeners.delete(setStatus);
  }, []);
  return status;
}

export const fakeUseUserSocket = (handlers: Pick<LotSocketHandlers, 'onWallet' | 'onOutbid'>): SocketStatus => fakeUseLotSocket(undefined, handlers);
