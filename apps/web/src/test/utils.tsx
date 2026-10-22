import type { ReactElement, ReactNode } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import { DEFAULT_ROLES, type PublicUser } from '@leiloes/shared';
import { AuthContext, type AuthContextValue } from '@/domains/auth';
import { i18n } from '@/shared/i18n';
import { routerFuture } from '@/shared/lib/routerFuture';
import { ToastProvider } from '@/shared/ui';

export const makeUser = (role: 'bidder' | 'auctioneer', overrides: Partial<PublicUser> = {}): PublicUser => ({
  id: `user-${role}`,
  displayName: role === 'bidder' ? 'Marina Costa' : 'Carlos Leiloeiro',
  role,
  permissions: [...(DEFAULT_ROLES.find((r) => r.name === role)?.permissions ?? [])],
  ...overrides,
});

export function makeAuth(user: PublicUser | null, overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user,
    loading: false,
    can: (p) => !!user?.permissions.includes(p),
    signIn: async () => user ?? makeUser('bidder'),
    signUp: async () => user ?? makeUser('bidder'),
    signOut: async () => undefined,
    ...overrides,
  };
}

export const newQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });

interface Options extends Omit<RenderOptions, 'wrapper'> {
  route?: string;
  /** Provide a fake auth context. Omit to render without AuthContext (components that do not need auth). */
  auth?: AuthContextValue;
  queryClient?: QueryClient;
}

/** Renders with Query + i18n + Router + Toast (+ a fake AuthContext when `auth` is given). */
export function renderWithProviders(ui: ReactElement, { route = '/', auth, queryClient = newQueryClient(), ...options }: Options = {}) {
  function Wrapper({ children }: { children: ReactNode }) {
    const inner = <ToastProvider>{children}</ToastProvider>;
    return (
      <QueryClientProvider client={queryClient}>
        <I18nextProvider i18n={i18n}>
          <MemoryRouter initialEntries={[route]} future={routerFuture}>{auth ? <AuthContext.Provider value={auth}>{inner}</AuthContext.Provider> : inner}</MemoryRouter>
        </I18nextProvider>
      </QueryClientProvider>
    );
  }
  return { queryClient, ...render(ui, { wrapper: Wrapper, ...options }) };
}

/** Minimal fetch mock: routes `"METHOD /path"` to a status + JSON body. Unmatched requests fail the test loudly. */
export function mockFetch(routes: Record<string, { status?: number; body?: unknown } | (() => { status?: number; body?: unknown })>) {
  const calls: Array<{ method: string; url: string; body: unknown; headers: Record<string, string> }> = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const key = `${method} ${url.split('?')[0]}`;
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined, headers: (init?.headers ?? {}) as Record<string, string> });
    const entry = routes[key];
    if (!entry) throw new Error(`Unexpected request: ${key}`);
    const { status = 200, body } = typeof entry === 'function' ? entry() : entry;
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal('fetch', fn);
  return { fn, calls };
}
