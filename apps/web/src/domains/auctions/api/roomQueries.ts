import { useMemo } from 'react';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { RULES, type LotRoom } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { useLotSocket, type LotSocketHandlers } from '@/shared/lib/socket';
import { syncServerClock } from '@/shared/lib/serverClock';
import { auctionsEndpoints } from './endpoints';
import { applyBid, applyCancelled, applyClosed, applyExtended, applyOpened, applySnapshot, hasSeqGap } from './roomReducer';
import type { RoomConnection } from './roomState';

export const roomKey = (lotId: string) => ['auctions', 'room', lotId] as const;

const RECEIPT_RETRY_MS = 2_000;

/**
 * GET /lots/:id. Every response goes through `applySnapshot`, so a slow poll can never overwrite fresher socket state.
 * Visitors poll every RULES.VISITOR_POLL_MS (BR-PERF-03) until the lot is over. BR-PERF-01: visitors only read, with no socket and no locks.
 * BR-PERF-02: a failing or slow public read only affects this view; it never blocks the bid flow.
 */
export function useRoomQuery(lotId: string, poll: boolean): UseQueryResult<LotRoom> {
  const qc = useQueryClient();
  return useQuery<LotRoom>({
    queryKey: roomKey(lotId),
    enabled: !!lotId,
    queryFn: async () => {
      const next = await auctionsEndpoints.room(lotId);
      syncServerClock(next.serverNow);
      return applySnapshot(qc.getQueryData<LotRoom>(roomKey(lotId)), next);
    },
    refetchInterval: (query) => {
      const room = query.state.data;
      // the winner's receipt code appears right after settlement
      if (room?.state === 'ENDED' && room.viewer?.status === 'WON' && !room.receiptCode) return RECEIPT_RETRY_MS;
      if (room && (room.state === 'ENDED' || room.state === 'CANCELLED')) return false;
      return poll ? RULES.VISITOR_POLL_MS : false;
    },
  });
}

export interface LiveRoom {
  query: UseQueryResult<LotRoom>;
  room: LotRoom | undefined;
  connection: RoomConnection;
  /** True once we know there is no session: the room is then kept fresh by polling instead of a socket. */
  isVisitor: boolean;
}

/**
 * The room kept live: react-query for the first load (and visitors' polling) + Socket.IO for signed-in users.
 * The socket hook joins on mount, re-joins on reconnect and delivers a full snapshot each time.
 */
export function useLiveRoom(lotId: string): LiveRoom {
  const qc = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const isVisitor = !authLoading && !user;
  const query = useRoomQuery(lotId, isVisitor);
  const key = roomKey(lotId);

  const handlers = useMemo<LotSocketHandlers>(() => {
    const update = (clock: string | undefined, fn: (prev: LotRoom) => LotRoom) => {
      if (clock) syncServerClock(clock);
      qc.setQueryData<LotRoom>(key, (prev) => (prev ? fn(prev) : prev));
    };
    return {
      onSnapshot: (snapshot) => {
        syncServerClock(snapshot.serverNow);
        qc.setQueryData<LotRoom>(key, (prev) => applySnapshot(prev, snapshot));
      },
      onBid: (e) => {
        const prev = qc.getQueryData<LotRoom>(key);
        update(e.serverNow, (room) => applyBid(room, e));
        if (prev && hasSeqGap(prev, e)) void qc.invalidateQueries({ queryKey: key }); // missed an event: resync
      },
      onExtended: (e) => update(e.serverNow, (room) => applyExtended(room, e)),
      onOpened: (e) => update(e.serverNow, (room) => applyOpened(room, e)),
      onClosed: (e) => {
        update(e.serverNow, (room) => applyClosed(room, e));
        void qc.invalidateQueries({ queryKey: key }); // the winner also needs the receipt code
      },
      onCancelled: (e) => update(e.serverNow, (room) => applyCancelled(room, e)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, lotId]);

  const socketStatus = useLotSocket(lotId || undefined, handlers);
  const connection: RoomConnection = isVisitor ? 'polling' : socketStatus === 'idle' ? 'connecting' : socketStatus;
  return { query, room: query.data, connection, isVisitor };
}
