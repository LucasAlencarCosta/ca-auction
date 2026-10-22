import { Module } from '@nestjs/common';
import { PaymentsService } from './application/payments.service';
import { PaymentsController } from './presentation/payments.controller';

/** Payments domain (F02): balances, simulated deposit, ledger and the atomic operations used by auctions. */
@Module({ controllers: [PaymentsController], providers: [PaymentsService], exports: [PaymentsService] })
export class PaymentsModule {}
