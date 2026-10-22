import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SESSION_COOKIE } from '@leiloes/shared';
import { AppError } from '../../common/app-error';
import { REQUIRE_LOGIN, REQUIRE_PERMISSION } from '../../common/auth.decorators';
import { AuthService } from './auth.service';

/** Guard global: anexa req.user (se houver sessão) e aplica @RequirePermission/@RequireLogin (RN-PRM-01/06/07). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private auth: AuthService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    req.user = await this.auth.userFromToken(req.cookies?.[SESSION_COOKIE]);
    const perms = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRE_PERMISSION, [ctx.getHandler(), ctx.getClass()]);
    const login = this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_LOGIN, [ctx.getHandler(), ctx.getClass()]);
    if (!perms && !login) return true;
    if (!req.user) throw new AppError('AUTENTICACAO_NECESSARIA');
    const missing = (perms ?? []).find((p) => !req.user.permissions.includes(p));
    if (missing) throw new AppError('PAPEL_NAO_PERMITIDO', { permission: missing });
    return true;
  }
}
