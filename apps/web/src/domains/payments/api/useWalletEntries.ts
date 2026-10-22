import { useEffect, useRef } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { PERMISSIONS, type Page, type WalletEntryView } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import type { ApiClientError } from '@/shared/lib/api';
import { paymentsEndpoints } from './endpoints';
import { useWallet, WALLET_QUERY_KEY } from './useWallet';

export const WALLET_ENTRIES_KEY = [...WALLET_QUERY_KEY, 'entries'] as const;

/**
 * One page of the ledger, newest first (BR-WALLET-07). The ledger is refetched whenever the cached wallet changes
 * (realtime `wallet:updated`, a deposit, a bid commit/release...), so a new movement shows up without a reload.
 */
export function useWalletEntries(page: number) {
  const { user, can } = useAuth();
  const wallet = useWallet();
  const qc = useQueryClient();
  const userId = user?.id ?? 'anonymous';

  const signature = wallet.data ? `${wallet.data.totalCents}:${wallet.data.committedCents}` : null;
  const lastSignature = useRef<string | null>(signature);
  useEffect(() => {
    if (signature && lastSignature.current && signature !== lastSignature.current) {
      void qc.invalidateQueries({ queryKey: [...WALLET_ENTRIES_KEY, userId] });
    }
    if (signature) lastSignature.current = signature;
  }, [signature, qc, userId]);

  return useQuery<Page<WalletEntryView>, ApiClientError>({
    queryKey: [...WALLET_ENTRIES_KEY, userId, page],
    queryFn: () => paymentsEndpoints.entries(page),
    enabled: !!user && can(PERMISSIONS.WALLET_VIEW),
    placeholderData: keepPreviousData,
  });
}
