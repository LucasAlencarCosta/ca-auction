import { useEffect, useRef } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Page, WalletEntryView } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import type { ApiClientError } from '@/shared/lib/api';
import { paymentsEndpoints } from './endpoints';
import { useWallet } from './useWallet';
import { useCanViewWallet, walletEntriesKey } from './walletKeys';

/**
 * One page of the ledger, newest first (BR-WALLET-07). The ledger is refetched whenever the cached wallet changes
 * (realtime `wallet:updated`, a deposit, a bid commit/release...), so a new movement shows up without a reload.
 */
export function useWalletEntries(page: number) {
  const { user } = useAuth();
  const enabled = useCanViewWallet();
  const wallet = useWallet();
  const qc = useQueryClient();
  const userId = user?.id;

  const signature = wallet.data ? `${wallet.data.totalCents}:${wallet.data.committedCents}` : null;
  const lastSignature = useRef<string | null>(signature);
  useEffect(() => {
    if (signature && lastSignature.current && signature !== lastSignature.current) {
      void qc.invalidateQueries({ queryKey: walletEntriesKey(userId) });
    }
    if (signature) lastSignature.current = signature;
  }, [signature, qc, userId]);

  return useQuery<Page<WalletEntryView>, ApiClientError>({
    queryKey: walletEntriesKey(userId, page),
    queryFn: () => paymentsEndpoints.entries(page),
    enabled,
    placeholderData: keepPreviousData,
  });
}
