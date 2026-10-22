import { Global, Module } from '@nestjs/common';
import { AuctionsModule } from '../auctions/auctions.module';
import { RealtimeService } from './application/realtime.service';
import { LotsGateway } from './presentation/lots.gateway';

/**
 * Realtime domain (infrastructure): Socket.IO gateway + RealtimeService facade (global, so other domains emit without importing this module).
 * Imports AuctionsModule only for LotsReadService (snapshots); AuctionsModule must never import this module (no cycles).
 * AuthService and SecurityService come from their @Global modules.
 */
@Global()
@Module({ imports: [AuctionsModule], providers: [RealtimeService, LotsGateway], exports: [RealtimeService] })
export class RealtimeModule {}
