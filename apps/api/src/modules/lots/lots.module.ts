import { Module } from '@nestjs/common';
import { LotsReadService } from './lots-read.service';

/** F04/F05 (back): criação, cancelamento, listagens. O modelo de leitura (LotsReadService) já existe. */
@Module({ providers: [LotsReadService], exports: [LotsReadService] })
export class LotsModule {}
