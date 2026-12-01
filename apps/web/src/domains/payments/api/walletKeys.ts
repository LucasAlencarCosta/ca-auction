import { useAuth } from '@/domains/auth';
import { PERMISSIONS } from '@leiloes/shared';

export const WALLET_QUERY_KEY = ['wallet'] as const;
export const WALLET_ENTRIES_KEY = [...WALLET_QUERY_KEY, 'entries'] as const;

/** Cache key of one user's wallet; visitors share the `anonymous` slot (never fetched, see useCanViewWallet). */
export const walletKey = (userId: string | undefined) => [...WALLET_QUERY_KEY, userId ?? 'anonymous'] as const;

/** Prefix of every cached ledger page of one user (use it to invalidate), or one page when `page` is given. */
export const walletEntriesKey = (userId: string | undefined, page?: number) =>
  page === undefined ? ([...WALLET_ENTRIES_KEY, userId ?? 'anonymous'] as const) : ([...WALLET_ENTRIES_KEY, userId ?? 'anonymous', page] as const);

/** Wallet queries only run for a signed-in user holding `wallet.view`. */
export function useCanViewWallet(): boolean {
  const { user, can } = useAuth();
  return !!user && can(PERMISSIONS.WALLET_VIEW);
}
