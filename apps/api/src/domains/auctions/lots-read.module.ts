import { Module } from '@nestjs/common';
import { LotsReadService } from './application/lots-read.service';

/** Read model of lots (summary/room). Imported by every auctions feature module and by realtime. */
@Module({ providers: [LotsReadService], exports: [LotsReadService] })
export class LotsReadModule {}
