import { useQuery } from '@tanstack/react-query';
import { authEndpoints } from './endpoints';

/** Roles available on the public sign-up form (GET /auth/roles). */
export function useRoles() {
  return useQuery({ queryKey: ['auth', 'roles'], queryFn: authEndpoints.roles, staleTime: 5 * 60_000 });
}
