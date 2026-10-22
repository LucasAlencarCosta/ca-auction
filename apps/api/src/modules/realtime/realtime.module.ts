import { Global, Module } from '@nestjs/common';
import { RealtimeService } from './realtime.service';

/** O agente de realtime acrescenta o Gateway (Socket.IO) aqui; RealtimeService já é global. */
@Global()
@Module({ providers: [RealtimeService], exports: [RealtimeService] })
export class RealtimeModule {}
