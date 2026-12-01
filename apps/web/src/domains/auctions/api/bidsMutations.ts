import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LotRoom, PlaceBidResult, Wallet } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { walletKey } from '@/domains/payments';
import { newIdempotencyKey } from '@/shared/lib/idempotency';
import { syncServerClock } from '@/shared/lib/serverClock';
import { auctionsEndpoints } from './endpoints';
import { applyPlaceBidResult } from './roomReducer';
import { roomKey } from './roomQueries';

/**
 * POST /lots/:id/bids. On success the response is applied like a socket update (room + wallet caches).
 * On a refusal the lot is re-read for the states that change what the user can do next.
 */
export function usePlaceBid(lotId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const userId = user?.id;
  return useMutation<PlaceBidResult, Error, { amountCents: number }>({
    mutationFn: ({ amountCents }) => auctionsEndpoints.placeBid(lotId, { amountCents, idempotencyKey: newIdempotencyKey('bid') }),
    onSuccess: (result) => {
      syncServerClock(result.lot.serverNow);
      qc.setQueryData<LotRoom>(roomKey(lotId), (prev) => applyPlaceBidResult(prev, result));
      if (userId) qc.setQueryData<Wallet>(walletKey(userId), result.wallet);
      void qc.invalidateQueries({ queryKey: ['auctions', 'my-bids'] });
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: roomKey(lotId) });
    },
  });
}
