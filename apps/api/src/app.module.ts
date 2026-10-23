import { Module } from '@nestjs/common';
import { KernelModule } from './shared/kernel.module';
import { AuthModule } from './domains/auth/auth.module';
import { PaymentsModule } from './domains/payments/payments.module';
import { CatalogModule } from './domains/catalog/catalog.module';
import { AuditModule } from './domains/audit/audit.module';
import { AuctionsModule } from './domains/auctions/auctions.module';
import { SecurityModule } from './domains/security/security.module';
import { RealtimeModule } from './domains/realtime/realtime.module';
import { TestingModule } from './domains/testing/testing.module';

// BR-PERF-06: reads and writes are isolated by design: visitors use plain read endpoints (no socket, no locks) while bids run in
// one transaction under the lot row lock (see docs/engineering/architecture.md section 9).
// SecurityModule (Turnstile guard) must come before AuthModule so its global guard runs first.
@Module({ imports: [KernelModule, RealtimeModule, SecurityModule, AuthModule, PaymentsModule, CatalogModule, AuditModule, AuctionsModule, TestingModule] })
export class AppModule {}
