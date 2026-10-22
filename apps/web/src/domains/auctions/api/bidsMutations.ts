import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LotRoom, PlaceBidResult, Wallet } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { WALLET_QUERY_KEY } from '@/domains/payments';
import { syncServerClock } from '@/shared/lib/serverClock';
import { auctionsEndpoints } from './endpoints';
import { applyPlaceBidResult } from './roomReducer';
import { roomKey } from './roomQueries';

/** A fresh key for every attempt (BR-BID-09: the API de-duplicates a repeated key, a new attempt must not be swallowed). */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `bid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * POST /lots/:id/bids. On success the response is applied like a socket update (room + wallet caches).
 * On a refusal the lot is re-read for the states that change what the user can do next.
 */
export function usePlaceBid(lotId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;
  return useMutation<PlaceBidResult, Error, { amountCents: number }>({
    mutationFn: ({ amountCents }) => auctionsEndpoints.placeBid(lotId, { amountCents, idempotencyKey: newIdempotencyKey() }),
    onSuccess: (result) => {
      syncServerClock(result.lot.serverNow);
      qc.setQueryData<LotRoom>(roomKey(lotId), (prev) => applyPlaceBidResult(prev, result));
      if (userId) qc.setQueryData<Wallet>([...WALLET_QUERY_KEY, userId], result.wallet);
      void qc.invalidateQueries({ queryKey: ['auctions', 'my-bids'] });
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: roomKey(lotId) });
    },
  });
}
