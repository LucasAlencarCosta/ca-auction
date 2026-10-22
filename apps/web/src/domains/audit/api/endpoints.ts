import { API, type AuditView } from '@leiloes/shared';
import { http } from '@/shared/lib/api';

export const auditEndpoints = {
  lotAudit: (lotId: string) => http.get<AuditView>(API.lotAudit(lotId)),
};
