import { HttpException } from '@nestjs/common';
import { ERRORS, ErrorCode } from '@leiloes/shared';

/** Toda recusa de negócio: código estável + mensagem pt-BR + dados úteis (seção 7). */
export class AppError extends HttpException {
  constructor(public readonly code: ErrorCode, data?: Record<string, unknown>, message?: string) {
    super({ code, message: message ?? ERRORS[code].message, ...(data ? { data } : {}) }, ERRORS[code].status);
  }
}
