import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  EVT,
  type LotBidEvent,
  type LotClosedEvent,
  type LotExtendedEvent,
  type LotSnapshotEvent,
  type OutbidEvent,
  type WalletEvent,
} from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { ensurePass } from './turnstile';

/** One shared connection, created lazily and ONLY for signed-in users (BR-PERF-03: visitors poll instead). */
let socket: Socket | null = null;
let users = 0;

function acquire(): Socket {
  if (!socket) {
    socket = io({ path: '/socket.io', withCredentials: true, autoConnect: false, transports: ['websocket', 'polling'] });
  }
  users += 1;
  if (!socket.connected && !socket.active) {
    // the handshake requires the read pass (cookie ts_pass)
    const s = socket;
    const connect = () => {
      if (users > 0) s.connect();
    };
    ensurePass().then(connect, connect); // without a pass the server refuses and the status becomes 'reconnecting'
  }
  return socket;
}

function release(): void {
  users = Math.max(0, users - 1);
  if (users === 0 && socket) {
    socket.disconnect();
    socket = null;
  }
}

/** idle = no socket (visitor); connecting = first handshake; connected; reconnecting = connection lost, retrying. */
export type SocketStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

function useSocketStatus(sock: Socket | null): SocketStatus {
  const [status, setStatus] = useState<SocketStatus>(sock ? (sock.connected ? 'connected' : 'connecting') : 'idle');
  useEffect(() => {
    if (!sock) return setStatus('idle');
    const onConnect = () => setStatus('connected');
    const onLost = () => setStatus('reconnecting');
    setStatus(sock.connected ? 'connected' : 'connecting');
    sock.on('connect', onConnect);
    sock.on('disconnect', onLost);
    sock.on('connect_error', onLost);
    return () => {
      sock.off('connect', onConnect);
      sock.off('disconnect', onLost);
      sock.off('connect_error', onLost);
    };
  }, [sock]);
  return status;
}

/** Handlers for a lot room's events. All optional; the object may be recreated on every render. */
export interface LotSocketHandlers {
  /** Full state: answer to JOIN and after every reconnection. */
  onSnapshot?: (e: LotSnapshotEvent) => void;
  onBid?: (e: LotBidEvent) => void;
  onExtended?: (e: LotExtendedEvent) => void;
  onOpened?: (e: { lotId: string; serverNow?: string }) => void;
  onClosed?: (e: LotClosedEvent) => void;
  onCancelled?: (e: { lotId: string; serverNow?: string }) => void;
  /** Private user events travel over the same connection. */
  onWallet?: (e: WalletEvent) => void;
  onOutbid?: (e: OutbidEvent) => void;
}

/**
 * Joins room `lot:<id>` (re-joining on every reconnection) and delivers typed events.
 * Connects only when signed in. Returns the connection status so the UI can show "Reconnecting…" and disable bidding.
 * With `lotId` undefined it only listens to the user's private events.
 */
export function useLotSocket(lotId: string | undefined, handlers: LotSocketHandlers = {}): SocketStatus {
  const { user } = useAuth();
  const ref = useRef(handlers);
  ref.current = handlers;
  const [sock, setSock] = useState<Socket | null>(null);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const s = acquire();
    setSock(s);
    return () => {
      setSock(null);
      release();
    };
  }, [userId]);

  useEffect(() => {
    if (!sock) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type Fn = (...args: any[]) => void;
    const forLot =
      <T extends { lotId?: string }>(fn: (e: T) => void): Fn =>
      (e: T) => {
        if (!e.lotId || e.lotId === lotId) fn(e);
      };
    const pairs: [string, Fn][] = [
      [EVT.WALLET, (e: WalletEvent) => ref.current.onWallet?.(e)],
      [EVT.OUTBID, (e: OutbidEvent) => ref.current.onOutbid?.(e)],
    ];
    if (lotId) {
      pairs.push(
        [EVT.SNAPSHOT, (e: LotSnapshotEvent) => e.id === lotId && ref.current.onSnapshot?.(e)],
        [EVT.BID, forLot((e: LotBidEvent) => ref.current.onBid?.(e))],
        [EVT.EXTENDED, forLot((e: LotExtendedEvent) => ref.current.onExtended?.(e))],
        [EVT.OPENED, forLot((e: { lotId: string; serverNow?: string }) => ref.current.onOpened?.(e))],
        [EVT.CLOSED, forLot((e: LotClosedEvent) => ref.current.onClosed?.(e))],
        [EVT.CANCELLED, forLot((e: { lotId: string; serverNow?: string }) => ref.current.onCancelled?.(e))],
      );
    }
    for (const [evt, fn] of pairs) sock.on(evt, fn);
    const join = () => sock.emit(EVT.JOIN, { lotId });
    if (lotId) {
      sock.on('connect', join); // covers the first connection and every reconnection
      if (sock.connected) join();
    }
    return () => {
      for (const [evt, fn] of pairs) sock.off(evt, fn);
      if (lotId) {
        sock.off('connect', join);
        if (sock.connected) sock.emit(EVT.LEAVE, { lotId });
      }
    };
  }, [sock, lotId]);

  return useSocketStatus(sock);
}

/** Private events (wallet, "you were outbid") outside a lot room, e.g. app-wide. Connects only when signed in. */
export function useUserSocket(handlers: Pick<LotSocketHandlers, 'onWallet' | 'onOutbid'>): SocketStatus {
  return useLotSocket(undefined, handlers);
}
