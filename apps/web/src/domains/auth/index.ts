// Public surface of the auth domain. Pages are NOT exported here (they are lazy-loaded by app/router.tsx);
// keeping them out also avoids an import cycle with shared/layout.
export { AuthProvider, AuthContext, useAuth, ME_QUERY_KEY, type AuthContextValue } from './api/auth';
export { authEndpoints, type RoleOption } from './api/endpoints';
export { useRoles } from './api/useRoles';
export { safeNext } from './api/safeNext';
export { RequirePermission, type RequirePermissionProps } from './components/RequirePermission';
