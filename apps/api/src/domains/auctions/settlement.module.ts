import { Module } from '@nestjs/common';
import { LotsReadModule } from './lots-read.module';
import { AuditModule } from '../audit/audit.module';
import { PaymentsModule } from '../payments/payments.module';
import { MyBidsService } from './application/settlement/my-bids.service';
import { ReceiptsService } from './application/settlement/receipts.service';
import { SettlementService } from './application/settlement/settlement.service';
import { SettlementTicker } from './application/settlement/settlement.ticker';
import { MyBidsController, ReceiptsController } from './presentation/settlement/settlement.controller';

/** Auctions feature module: closing + settlement (F08), receipts and my-bids (F09). */
@Module({
  imports: [LotsReadModule, PaymentsModule, AuditModule],
  controllers: [ReceiptsController, MyBidsController],
  providers: [SettlementService, SettlementTicker, ReceiptsService, MyBidsService],
  exports: [SettlementService],
})
export class SettlementModule {}
