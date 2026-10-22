import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { PaymentsModule } from '../payments/payments.module';
import { LotsReadModule } from './lots-read.module';
import { BiddingService } from './application/bidding/bidding.service';
import { BiddingController } from './presentation/bidding/bidding.controller';

/** Auctions feature module: bidding (F06). AuthService and RealtimeService come from their @Global modules. */
@Module({
  imports: [LotsReadModule, PaymentsModule, AuditModule],
  controllers: [BiddingController],
  providers: [BiddingService],
  exports: [BiddingService],
})
export class BiddingModule {}
