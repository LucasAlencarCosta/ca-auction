import type { LotRoom } from '@leiloes/shared';

/** Why the bid form cannot be used right now (BR-BID-07 order: role, lot state, already leading). */
export type BidBlockReason = 'AUCTIONEER' | 'CANCELLED' | 'ENDED' | 'NOT_STARTED' | 'RECONNECTING' | 'LEADING';

/** How the room is kept fresh: socket for signed-in users, polling for visitors (BR-PERF-03). */
export type RoomConnection = 'connecting' | 'connected' | 'reconnecting' | 'polling';

/** Lot state as the client can tell it: a LIVE lot whose end passed is already ENDED (the server closes it within a second). */
export function effectiveLotState(room: Pick<LotRoom, 'state' | 'endsAt'>, serverNowMs: number): LotRoom['state'] {
  if (room.state === 'LIVE' && serverNowMs >= Date.parse(room.endsAt)) return 'ENDED';
  return room.state;
}

export interface BidBlockInput {
  room: Pick<LotRoom, 'state' | 'endsAt' | 'viewer'>;
  serverNowMs: number;
  /** false = a signed-in user without the `bid.place` permission (auctioneer). Visitors pass true: they are sent to sign in. */
  canBid: boolean;
  connection: RoomConnection;
}

export function bidBlockReason({ room, serverNowMs, canBid, connection }: BidBlockInput): BidBlockReason | null {
  if (!canBid) return 'AUCTIONEER';
  const state = effectiveLotState(room, serverNowMs);
  if (state === 'CANCELLED') return 'CANCELLED';
  if (state === 'ENDED') return 'ENDED';
  if (state === 'SCHEDULED') return 'NOT_STARTED';
  if (connection === 'reconnecting') return 'RECONNECTING';
  if (room.viewer?.status === 'LEADING') return 'LEADING';
  return null;
}

/** Path of the lot room, optionally carrying the amount to restore after login (BR-BID-05). */
export const roomPath = (lotId: string, amountCents?: number | null) =>
  amountCents ? `/lots/${lotId}?amount=${amountCents}` : `/lots/${lotId}`;

/** Where a visitor goes to bid: sign in, then back to the room with the typed amount (`next` is URL-encoded as a whole). */
export const signInToBidPath = (lotId: string, amountCents: number) => `/sign-in?next=${encodeURIComponent(roomPath(lotId, amountCents))}`;

/** `?amount=` restored after login: only a positive integer count of cents is accepted. */
export function parseRestoredAmount(raw: string | null): number | null {
  if (!raw || !/^\d{1,12}$/.test(raw)) return null;
  const cents = Number(raw);
  return cents > 0 ? cents : null;
}
