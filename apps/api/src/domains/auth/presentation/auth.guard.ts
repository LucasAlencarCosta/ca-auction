import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SESSION_COOKIE } from '@leiloes/shared';
import { AppError } from '../../../shared/app-error';
import { REQUIRE_LOGIN, REQUIRE_PERMISSION } from '../../../shared/auth.decorators';
import { AuthService } from '../application/auth.service';

/** Global guard (BR-RBAC-03: permissions come from the database on every request): attaches req.user (when a session exists) and enforces @RequirePermission/@RequireLogin (BR-RBAC-01/06/07). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private auth: AuthService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest();
    req.user = await this.auth.userFromToken(req.cookies?.[SESSION_COOKIE]);
    const perms = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRE_PERMISSION, [ctx.getHandler(), ctx.getClass()]);
    const login = this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_LOGIN, [ctx.getHandler(), ctx.getClass()]);
    if (!perms && !login) return true;
    if (!req.user) throw new AppError('AUTH_REQUIRED');
    const missing = (perms ?? []).find((p) => !req.user.permissions.includes(p));
    if (missing) throw new AppError('FORBIDDEN', { permission: missing });
    return true;
  }
}
