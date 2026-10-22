import { useQuery } from '@tanstack/react-query';
import type { ReceiptView } from '@leiloes/shared';
import { auctionsEndpoints } from './endpoints';

export const receiptKey = (code: string) => ['auctions', 'receipt', code] as const;

/** Public receipt (BR-SETTLE-06). RECEIPT_NOT_FOUND (404) is not retried by the query client. */
export function useReceipt(code: string | undefined) {
  return useQuery<ReceiptView>({
    queryKey: receiptKey(code ?? ''),
    queryFn: () => auctionsEndpoints.receipt(code as string),
    enabled: !!code,
    staleTime: 60_000,
  });
}
