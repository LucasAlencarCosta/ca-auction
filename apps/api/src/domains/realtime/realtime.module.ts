import { Global, Module } from '@nestjs/common';
import { RealtimeService } from './application/realtime.service';

/** Realtime domain (infrastructure): the Socket.IO gateway is added under presentation/; RealtimeService is global. */
@Global()
@Module({ providers: [RealtimeService], exports: [RealtimeService] })
export class RealtimeModule {}
