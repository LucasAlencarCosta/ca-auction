import { Controller, Get, Param } from '@nestjs/common';
import type { AuditView } from '@leiloes/shared';
import { AuditService } from '../application/audit.service';

/** BR-AUD-01: public (no permission decorator), works for live and ended lots; BR-AUD-08: reads only local data. */
@Controller('lots')
export class AuditController {
  constructor(private audit: AuditService) {}

  @Get(':id/audit')
  view(@Param('id') id: string): Promise<AuditView> {
    return this.audit.getAuditView(id);
  }
}
