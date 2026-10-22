import { HttpException } from '@nestjs/common';
import { ERRORS, ErrorCode } from '@leiloes/shared';

/** Every business refusal: stable code + English message + useful data. */
export class AppError extends HttpException {
  constructor(public readonly code: ErrorCode, data?: Record<string, unknown>, message?: string) {
    super({ code, message: message ?? ERRORS[code].message, ...(data ? { data } : {}) }, ERRORS[code].status);
  }
}
