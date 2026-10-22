import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RULES, type SellerPanel } from '@leiloes/shared';
import { auctionsEndpoints } from './endpoints';

export const SELLER_PANEL_KEY = ['auctions', 'seller', 'panel'] as const;

/** State tabs of the seller panel; the API takes the lower-case state (`GET /lots/mine?state=`). */
export type SellerTab = 'all' | 'live' | 'scheduled' | 'ended' | 'cancelled';
export const SELLER_TABS: SellerTab[] = ['all', 'live', 'scheduled', 'ended', 'cancelled'];

/** My lots + counts + total received (F04, BR-SETTLE-07, BR-WALLET-08); refetched periodically so states follow the clock. */
export function useSellerPanel(tab: SellerTab, page: number) {
  return useQuery<SellerPanel>({
    queryKey: [...SELLER_PANEL_KEY, tab, page],
    queryFn: () => auctionsEndpoints.mine({ state: tab === 'all' ? undefined : tab, page }),
    refetchInterval: RULES.SHOWCASE_POLL_MS,
    placeholderData: keepPreviousData,
  });
}

/** Cancels a lot (BR-LOT-07/08). Always refreshes the panel, also on failure (e.g. a bid arrived first, BR-LOT-11). */
export function useCancelLot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (lotId: string) => auctionsEndpoints.cancel(lotId),
    onSettled: () => qc.invalidateQueries({ queryKey: SELLER_PANEL_KEY }),
  });
}
