import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { ERRORS } from '@leiloes/shared';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private log = new Logger('Exceptions');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (e instanceof HttpException) {
      const body = e.getResponse() as any;
      if (body && typeof body === 'object' && body.code) return res.status(e.getStatus()).json(body);
      const status = e.getStatus();
      return res.status(status).json({ code: status === 404 ? 'LOTE_NAO_ENCONTRADO' : 'DADOS_INVALIDOS', message: typeof body === 'string' ? body : body?.message ?? 'Erro' });
    }
    this.log.error(e instanceof Error ? e.stack : String(e));
    return res.status(500).json({ code: 'ERRO_INTERNO', message: ERRORS.ERRO_INTERNO.message });
  }
}
