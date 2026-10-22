import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateLotInput } from '@leiloes/shared';
import { auctionsEndpoints } from './endpoints';
import { SELLER_PANEL_KEY } from './sellerPanel';

/** Publishes a lot (POST /lots). The api client attaches a fresh Turnstile token to this write (BR-SEC-04). */
export function useCreateLot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateLotInput) => auctionsEndpoints.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: SELLER_PANEL_KEY }),
  });
}
