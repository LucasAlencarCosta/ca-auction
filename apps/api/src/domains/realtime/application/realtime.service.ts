import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';
import { lotRoom, userRoom } from '@leiloes/shared';

/** Real-time facade used by auctions/payments. Without an attached server it does nothing (tests). */
@Injectable()
export class RealtimeService {
  server?: Server;
  emitToLot(lotId: string, event: string, payload: unknown) { this.server?.to(lotRoom(lotId)).emit(event, payload); }
  emitToUser(userId: string, event: string, payload: unknown) { this.server?.to(userRoom(userId)).emit(event, payload); }
}
