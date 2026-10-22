import { Module } from '@nestjs/common';
import { LotsReadModule } from './lots-read.module';
import { LotsModule } from './lots.module';
import { BiddingModule } from './bidding.module';
import { SettlementModule } from './settlement.module';

/**
 * Auctions domain: lots, showcase, bidding, settlement, receipts and my-bids.
 * Depends on: payments (wallet), audit (hash chain), catalog (item snapshot), realtime. Nobody depends on it except testing.
 * Feature modules (lots, bidding, settlement) are independent files so agents can work in parallel.
 */
@Module({ imports: [LotsReadModule, LotsModule, BiddingModule, SettlementModule], exports: [LotsReadModule] })
export class AuctionsModule {}
