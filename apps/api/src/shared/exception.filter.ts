import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { ERRORS, type ErrorCode } from '@leiloes/shared';

/** Stable codes for framework-thrown HttpExceptions that carry no `code` of their own. */
const FALLBACK_CODES: Record<number, ErrorCode> = { 401: 'AUTH_REQUIRED', 403: 'FORBIDDEN', 404: 'LOT_NOT_FOUND' };

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Exceptions');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (e instanceof HttpException) {
      const body = e.getResponse() as any;
      if (body && typeof body === 'object' && body.code) return res.status(e.getStatus()).json(body);
      const status = e.getStatus();
      return res.status(status).json({ code: FALLBACK_CODES[status] ?? 'VALIDATION_FAILED', message: typeof body === 'string' ? body : body?.message ?? 'Error' });
    }
    this.log.error(e instanceof Error ? e.stack : String(e));
    return res.status(500).json({ code: 'INTERNAL_ERROR', message: ERRORS.INTERNAL_ERROR.message });
  }
}
