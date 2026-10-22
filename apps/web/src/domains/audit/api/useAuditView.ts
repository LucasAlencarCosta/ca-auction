import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { RULES, type AuditView } from '@leiloes/shared';
import type { ApiClientError } from '@/shared/lib/api';
import { auditEndpoints } from './endpoints';

export const auditKey = (lotId: string) => ['audit', lotId] as const;

/**
 * Public audit view of a lot (BR-AUD-01/02). The server re-verifies the chain on EVERY request, so nothing here is cached
 * as a verdict: a live lot is polled every RULES.VISITOR_POLL_MS so new bids and a fresh verification keep appearing.
 */
export function useAuditView(lotId: string | undefined): UseQueryResult<AuditView, ApiClientError> {
  return useQuery<AuditView, ApiClientError>({
    queryKey: auditKey(lotId ?? ''),
    enabled: !!lotId,
    queryFn: () => auditEndpoints.lotAudit(lotId!),
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.lot.state === 'LIVE' ? RULES.VISITOR_POLL_MS : false),
  });
}
