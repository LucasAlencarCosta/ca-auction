import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PERMISSIONS, type Wallet } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import type { ApiClientError } from '@/shared/lib/api';
import { useUserSocket } from '@/shared/lib/socket';
import { paymentsEndpoints } from './endpoints';

export const WALLET_QUERY_KEY = ['wallet'] as const;

/** Wallet of the signed-in user. Only queried when the user has `wallet.view`. */
export function useWallet() {
  const { user, can } = useAuth();
  return useQuery<Wallet, ApiClientError>({
    queryKey: [...WALLET_QUERY_KEY, user?.id ?? 'anonymous'],
    queryFn: paymentsEndpoints.wallet,
    enabled: !!user && can(PERMISSIONS.WALLET_VIEW),
  });
}

/**
 * Live wallet updates: applies `wallet:updated` socket events to the cached wallet.
 * Mount ONCE for the whole app (see app/RealtimeBridge); it does nothing for visitors.
 */
export function useWalletLiveUpdates(): void {
  const { user } = useAuth();
  const qc = useQueryClient();
  const userId = user?.id;
  const onWallet = useCallback(
    (wallet: Wallet) => {
      if (userId) qc.setQueryData([...WALLET_QUERY_KEY, userId], wallet);
    },
    [qc, userId],
  );
  useUserSocket({ onWallet });
}
