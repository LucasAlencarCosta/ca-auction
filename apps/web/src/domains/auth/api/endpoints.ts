import { API, type LoginInput, type PublicUser, type RegisterInput } from '@leiloes/shared';
import { http } from '@/shared/lib/api';

export interface RoleOption {
  name: string;
}

// The contract returns PublicUser for login/register and `{ user }` for /me; accept both shapes defensively.
const unwrapUser = (r: PublicUser | { user: PublicUser | null }): PublicUser | null => ('user' in r ? r.user : r);

export const authEndpoints = {
  me: async (): Promise<PublicUser | null> => unwrapUser(await http.get<{ user: PublicUser | null }>(API.authMe)),
  register: async (input: RegisterInput): Promise<PublicUser> => unwrapUser(await http.post<PublicUser>(API.authRegister, input)) as PublicUser,
  login: async (input: LoginInput): Promise<PublicUser> => unwrapUser(await http.post<PublicUser>(API.authLogin, input)) as PublicUser,
  logout: (): Promise<void> => http.post<void>(API.authLogout),
  /** Roles selectable on the public sign-up form. */
  roles: async (): Promise<RoleOption[]> => {
    const r = await http.get<{ roles: RoleOption[] } | RoleOption[]>(API.roles);
    return Array.isArray(r) ? r : r.roles;
  },
};
