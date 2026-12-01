import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Wallet } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import type { ApiClientError } from '@/shared/lib/api';
import { useUserSocket } from '@/shared/lib/socket';
import { paymentsEndpoints } from './endpoints';
import { useCanViewWallet, walletKey } from './walletKeys';

/** Wallet of the signed-in user. Only queried when the user has `wallet.view`. */
export function useWallet() {
  const { user } = useAuth();
  const enabled = useCanViewWallet();
  return useQuery<Wallet, ApiClientError>({
    queryKey: walletKey(user?.id),
    queryFn: paymentsEndpoints.wallet,
    enabled,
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
      if (userId) qc.setQueryData(walletKey(userId), wallet);
    },
    [qc, userId],
  );
  useUserSocket({ onWallet });
}
