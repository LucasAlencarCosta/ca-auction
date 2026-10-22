import { Module } from '@nestjs/common';
import { LotsReadService } from './application/lots-read.service';

/**
 * Auctions domain: lots, showcase, bidding, settlement, receipts and my-bids.
 * Depends on: payments (wallet), audit (hash chain), catalog (item snapshot), realtime. Nobody depends on it except testing.
 */
@Module({ providers: [LotsReadService], exports: [LotsReadService] })
export class AuctionsModule {}
