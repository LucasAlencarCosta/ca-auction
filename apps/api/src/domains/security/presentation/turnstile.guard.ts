import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { TURNSTILE_HEADER, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { cfg } from '../../../config';
import { WRITE_METHODS, isExemptRoute, normalizePath } from '../domain/turnstile.rules';
import { SecurityService, turnstileFail } from '../application/security.service';

/**
 * GLOBAL guard (BR-SEC-01): runs before AuthGuard because SecurityModule is imported before AuthModule.
 * Writes: a fresh token in the header, verified at Cloudflare on EVERY request (single use, BR-SEC-04).
 * Reads: the signed read pass cookie (BR-SEC-05). WebSocket contexts are ignored (the gateway checks the pass itself).
 */
@Injectable()
export class TurnstileGuard implements CanActivate {
  constructor(private security: SecurityService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const conf = cfg();
    if (!conf.turnstile.enforce) return true;
    const req = ctx.switchToHttp().getRequest();
    const method = String(req.method).toUpperCase();
    const path = normalizePath(String(req.originalUrl ?? req.url ?? ''));
    if (isExemptRoute(method, path, conf.testMode)) return true;

    if (WRITE_METHODS.has(method)) {
      const header = req.headers?.[TURNSTILE_HEADER];
      await this.security.assertToken(Array.isArray(header) ? header[0] : header, req.ip);
      return true;
    }
    const reason = this.security.checkPass(req.cookies?.[TURNSTILE_PASS_COOKIE]);
    if (reason) throw turnstileFail(reason);
    return true;
  }
}
