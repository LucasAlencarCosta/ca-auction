import { useMemo } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { RULES, type MyBidItem, type Page } from '@leiloes/shared';
import { useUserSocket } from '@/shared/lib/socket';
import { auctionsEndpoints } from './endpoints';

export type MyBidsTab = 'participating' | 'history';

export const MY_BIDS_QUERY_KEY = ['auctions', 'my-bids'] as const;
export const myBidsKey = (tab: MyBidsTab, page: number) => [...MY_BIDS_QUERY_KEY, tab, page] as const;

/** GET /me/bids. The "participating" tab also refetches periodically so statuses and countdowns stay fresh. */
export function useMyBids(tab: MyBidsTab, page: number) {
  return useQuery<Page<MyBidItem>>({
    queryKey: myBidsKey(tab, page),
    queryFn: () => auctionsEndpoints.myBids(tab, page),
    placeholderData: keepPreviousData,
    refetchInterval: tab === 'participating' ? RULES.SHOWCASE_POLL_MS : false,
  });
}

/** Total of a tab (for the tab counters); it only reads the first page. */
export function useMyBidsTotal(tab: MyBidsTab): number | undefined {
  return useQuery<Page<MyBidItem>, Error, number>({
    queryKey: myBidsKey(tab, 1),
    queryFn: () => auctionsEndpoints.myBids(tab, 1),
    select: (data) => data.total,
    staleTime: 15_000,
  }).data;
}

/** Refetches the lists as soon as the user is outbid or the wallet changes (same private events the RealtimeBridge listens to). */
export function useMyBidsLiveRefresh(): void {
  const qc = useQueryClient();
  const handlers = useMemo(() => {
    const refresh = () => void qc.invalidateQueries({ queryKey: MY_BIDS_QUERY_KEY });
    return { onOutbid: refresh, onWallet: refresh };
  }, [qc]);
  useUserSocket(handlers);
}
