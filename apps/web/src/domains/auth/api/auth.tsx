import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, PublicUser, RegisterInput } from '@leiloes/shared';
import { ApiClientError } from '@/shared/lib/api';
import { authEndpoints } from './endpoints';
import { clearSessionHint, readSessionHint, writeSessionHint } from './sessionHint';

export const ME_QUERY_KEY = ['auth', 'me'] as const;

export interface AuthContextValue {
  /** null = visitor (not signed in). */
  user: PublicUser | null;
  /** True until the initial GET /auth/me answered. */
  loading: boolean;
  /** BR-RBAC: the UI decides by permission, never by role name. */
  can: (permission: string) => boolean;
  signIn: (input: LoginInput) => Promise<PublicUser>;
  signUp: (input: RegisterInput) => Promise<PublicUser>;
  signOut: () => Promise<void>;
}

/** Exported for tests: <AuthContext.Provider value={...}>. */
export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: async (): Promise<PublicUser | null> => {
      try {
        return await authEndpoints.me();
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 401) return null;
        throw e;
      }
    },
    // Render the last known user right away; the real answer from /auth/me replaces it.
    placeholderData: () => readSessionHint(),
    staleTime: Infinity,
    retry: false,
  });
  const user = me.data ?? null;

  // When the identity changes, drop private cached data (wallet, bids...).
  const resetPrivateCache = useCallback(() => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_QUERY_KEY[0] });
  }, [qc]);

  const signIn = useCallback(
    async (input: LoginInput) => {
      const u = await authEndpoints.login(input);
      writeSessionHint(u);
      resetPrivateCache();
      qc.setQueryData(ME_QUERY_KEY, u);
      return u;
    },
    [qc, resetPrivateCache],
  );
  const signUp = useCallback(
    async (input: RegisterInput) => {
      const u = await authEndpoints.register(input);
      writeSessionHint(u);
      resetPrivateCache();
      qc.setQueryData(ME_QUERY_KEY, u);
      return u;
    },
    [qc, resetPrivateCache],
  );
  const signOut = useCallback(async () => {
    try {
      await authEndpoints.logout();
    } finally {
      clearSessionHint();
      qc.setQueryData(ME_QUERY_KEY, null);
      resetPrivateCache();
    }
  }, [qc, resetPrivateCache]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading: me.isPending, can: (p) => !!user?.permissions.includes(p), signIn, signUp, signOut }),
    [user, me.isPending, signIn, signUp, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
