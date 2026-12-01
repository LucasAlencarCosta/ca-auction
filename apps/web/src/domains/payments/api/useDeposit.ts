import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Wallet } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import type { ApiClientError } from '@/shared/lib/api';
import { newIdempotencyKey } from '@/shared/lib/idempotency';
import { paymentsEndpoints } from './endpoints';
import { walletKey } from './walletKeys';

/**
 * Simulated deposit (BR-WALLET-02). Every call sends a FRESH idempotency key; the returned wallet replaces the cached one
 * (the ledger then refetches because the wallet changed, see useWalletEntries).
 */
export function useDeposit() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation<Wallet, ApiClientError, number>({
    mutationFn: (amountCents) => paymentsEndpoints.deposit({ amountCents, idempotencyKey: newIdempotencyKey('dep') }),
    onSuccess: (wallet) => {
      qc.setQueryData(walletKey(user?.id), wallet);
    },
  });
}
