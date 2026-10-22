import type { LotRoom, BidRow, Wallet } from './dto';

/** Real time (Socket.IO). Only signed-in users use sockets; visitors poll (BR-PERF-03). */
export const EVT = {
  // client -> server
  JOIN: 'lot:join', // payload: { lotId }
  LEAVE: 'lot:leave', // payload: { lotId }
  // server -> lot room (`lot:${lotId}`)
  SNAPSHOT: 'lot:snapshot', // LotRoom (answer to JOIN and after reconnect: full state)
  BID: 'lot:bid', // LotBidEvent
  EXTENDED: 'lot:extended', // LotExtendedEvent
  OPENED: 'lot:opened',
  CLOSED: 'lot:closed', // LotClosedEvent
  CANCELLED: 'lot:cancelled',
  // server -> user room (`user:${userId}`)
  WALLET: 'wallet:updated', // Wallet
  OUTBID: 'lot:outbid', // OutbidEvent
} as const;

export const lotRoom = (lotId: string) => `lot:${lotId}`;
export const userRoom = (userId: string) => `user:${userId}`;

export interface LotBidEvent {
  lotId: string;
  bid: BidRow;
  currentBidCents: number;
  minNextBidCents: number;
  bidCount: number;
  leaderPseudonym: string;
  endsAt: string;
  serverNow: string;
}
export interface LotExtendedEvent { lotId: string; endsAt: string; extendedMs: number; addedMs: number; serverNow: string }
export interface LotClosedEvent { lotId: string; outcome: 'SOLD' | 'UNSOLD'; finalCents: number | null; winnerPseudonym: string | null; serverNow: string }
export interface OutbidEvent { lotId: string; title: string; currentBidCents: number }
export type LotSnapshotEvent = LotRoom;
export type WalletEvent = Wallet;
