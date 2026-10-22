import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { PermissionKey } from '@leiloes/shared';

export const REQUIRE_PERMISSION = 'require_permission';
/**
 * Protects a route by permission (BR-RBAC-01). The global AuthGuard answers AUTH_REQUIRED (401) without a session
 * and FORBIDDEN (403) without the permission. Routes WITHOUT this decorator are public (req.user is still attached
 * when a valid session exists).
 */
export const RequirePermission = (...keys: PermissionKey[]) => SetMetadata(REQUIRE_PERMISSION, keys);
/** Route that only requires being signed in (any role). */
export const REQUIRE_LOGIN = 'require_login';
export const RequireLogin = () => SetMetadata(REQUIRE_LOGIN, true);

export interface AuthUser { id: string; email: string; displayName: string; role: string; permissions: string[] }
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | null => ctx.switchToHttp().getRequest().user ?? null);
