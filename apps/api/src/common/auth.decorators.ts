import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { PermissionKey } from '@leiloes/shared';

export const REQUIRE_PERMISSION = 'require_permission';
/**
 * Protege a rota por permissão (RN-PRM-01). O AuthGuard global (módulo auth) devolve
 * AUTENTICACAO_NECESSARIA (401) sem sessão e PAPEL_NAO_PERMITIDO (403) sem a permissão.
 * Rotas SEM este decorator são públicas (o usuário é anexado em req.user se houver sessão válida).
 */
export const RequirePermission = (...keys: PermissionKey[]) => SetMetadata(REQUIRE_PERMISSION, keys);
/** Rota que exige apenas estar logado (qualquer papel). */
export const REQUIRE_LOGIN = 'require_login';
export const RequireLogin = () => SetMetadata(REQUIRE_LOGIN, true);

export interface AuthUser { id: string; email: string; displayName: string; role: string; permissions: string[] }
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | null => ctx.switchToHttp().getRequest().user ?? null);
