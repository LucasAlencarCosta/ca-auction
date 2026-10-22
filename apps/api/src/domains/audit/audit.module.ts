import { Module } from '@nestjs/common';
import { AuditService } from './application/audit.service';
import { AuditController } from './presentation/audit.controller';
// Read-model only (depends on the kernel alone). Provided here instead of importing AuctionsModule, which depends on this module.
import { LotsReadService } from '../auctions/application/lots-read.service';

/** Audit domain: tamper-evident per-lot hash chain (HMAC), verification and the public audit view. */
@Module({ controllers: [AuditController], providers: [AuditService, LotsReadService], exports: [AuditService] })
export class AuditModule {}
