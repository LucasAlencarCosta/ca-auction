import { Logger } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayInit, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { ApiError, ERRORS, ErrorCode, EVT, SESSION_COOKIE, lotRoom, userRoom } from '@leiloes/shared';
import { cfg } from '../../../config';
import { AppError } from '../../../shared/app-error';
import { AuthService } from '../../auth/application/auth.service';
import { LotsReadService } from '../../auctions/application/lots-read.service';
import { SecurityService } from '../../security/application/security.service';
import { RealtimeService } from '../application/realtime.service';
import { parseLotId, readCookie } from '../domain/handshake';

/** Server -> client event carrying an ApiError body (bad JOIN payload, unknown lot...). Not part of the lot/user rooms. */
export const SOCKET_ERROR_EVENT = 'error';

const toApiError = (code: ErrorCode, data?: Record<string, unknown>): ApiError => ({ code, message: ERRORS[code].message, ...(data ? { data } : {}) });

/**
 * Socket.IO gateway (default path /socket.io, same origin so cookies travel). Signed-in users only (BR-PERF-03). BR-PERF-01: visitors never open a socket, so their load cannot slow bidding:
 * the handshake needs a valid `session` cookie and, when Turnstile is enforced, a valid read pass (BR-SEC-05).
 * A refused handshake never becomes a connection: the client gets `connect_error` whose `data` is an ApiError body
 * (AUTH_REQUIRED or TURNSTILE_FAILED with data.reason).
 * Rooms: `user:{id}` (joined automatically) and `lot:{id}` (via `lot:join`, answered with `lot:snapshot`).
 * The server keeps no per-client state besides socket.io rooms: after a reconnect the client simply re-emits `lot:join`.
 */
@WebSocketGateway()
export class LotsGateway implements OnGatewayInit {
  private log = new Logger('LotsGateway');

  constructor(private auth: AuthService, private security: SecurityService, private lots: LotsReadService, private realtime: RealtimeService) {}

  afterInit(server: Server) {
    this.realtime.server = server; // other domains emit through RealtimeService
    server.use((socket, next) => {
      this.authenticate(socket).then(
        (userId) => {
          socket.data.userId = userId;
          socket.join(userRoom(userId));
          next();
        },
        (e: unknown) => {
          const err = new Error(e instanceof AppError ? e.code : 'INTERNAL_ERROR') as Error & { data?: ApiError };
          err.data = e instanceof AppError ? (e.getResponse() as ApiError) : toApiError('INTERNAL_ERROR');
          if (!(e instanceof AppError)) this.log.error(e instanceof Error ? e.stack : String(e));
          next(err);
        },
      );
    });
  }

  /** Handshake rules: valid session, then (when enforced) valid read pass. Resolves with the user id. */
  private async authenticate(socket: Socket): Promise<string> {
    const cookieHeader = socket.handshake.headers.cookie;
    const user = await this.auth.userFromToken(readCookie(cookieHeader, SESSION_COOKIE));
    if (!user) throw new AppError('AUTH_REQUIRED');
    if (cfg().turnstile.enforce && !this.security.verifyPassFromCookieHeader(cookieHeader)) throw new AppError('TURNSTILE_FAILED', { reason: 'PASS_INVALID' });
    return user.id;
  }

  private emitError(client: Socket, e: unknown) {
    if (e instanceof AppError) return void client.emit(SOCKET_ERROR_EVENT, e.getResponse() as ApiError);
    this.log.error(e instanceof Error ? e.stack : String(e));
    client.emit(SOCKET_ERROR_EVENT, toApiError('INTERNAL_ERROR'));
  }

  @SubscribeMessage(EVT.JOIN)
  async onJoin(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lotId = parseLotId(body);
    if (!lotId) return void client.emit(SOCKET_ERROR_EVENT, toApiError('VALIDATION_FAILED', { fields: [{ field: 'lotId', message: 'lotId is required.' }] }));
    try {
      // Join first so no event is missed between the snapshot read and the join; roll back if the lot does not exist.
      await client.join(lotRoom(lotId));
      const snapshot = await this.lots.getRoom(lotId, client.data.userId as string);
      client.emit(EVT.SNAPSHOT, snapshot);
    } catch (e) {
      await client.leave(lotRoom(lotId));
      this.emitError(client, e);
    }
  }

  @SubscribeMessage(EVT.LEAVE)
  async onLeave(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const lotId = parseLotId(body);
    if (lotId) await client.leave(lotRoom(lotId));
  }
}
