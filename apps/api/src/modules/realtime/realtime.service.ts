import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';
import { lotRoom, userRoom } from '@leiloes/shared';

/** Fachada de tempo real usada por bidding/settlement/lots. Sem servidor anexado, não faz nada (testes). */
@Injectable()
export class RealtimeService {
  server?: Server;
  emitToLot(lotId: string, event: string, payload: unknown) { this.server?.to(lotRoom(lotId)).emit(event, payload); }
  emitToUser(userId: string, event: string, payload: unknown) { this.server?.to(userRoom(userId)).emit(event, payload); }
}
