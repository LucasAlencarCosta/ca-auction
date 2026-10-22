import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { AuthModule } from './modules/auth/auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { TurnstileModule } from './modules/turnstile/turnstile.module';
import { WalletModule } from './modules/wallet/wallet.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { LotsModule } from './modules/lots/lots.module';
import { BiddingModule } from './modules/bidding/bidding.module';
import { SettlementModule } from './modules/settlement/settlement.module';
import { AuditModule } from './modules/audit/audit.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { ReceiptsModule } from './modules/receipts/receipts.module';
import { MeModule } from './modules/me/me.module';
import { TestSupportModule } from './modules/test-support/test-support.module';

@Module({
  imports: [CommonModule, RealtimeModule, TurnstileModule, RbacModule, AuthModule, WalletModule, CatalogModule, AuditModule, LotsModule, BiddingModule, SettlementModule, ReceiptsModule, MeModule, TestSupportModule],
})
export class AppModule {}
