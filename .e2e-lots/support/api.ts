import { API, TURNSTILE_HEADER, type PublicUser } from '@leiloes/shared';
import { API_URL, DEFAULT_PASSWORD, TURNSTILE_TEST_TOKEN } from './env';

export interface ApiResponse<T = any> {
  status: number;
  ok: boolean;
  body: T;
  headers: Headers;
}

/** Thrown by the `*Json` helpers when the API answers with a non-2xx status. */
export class ApiRequestError extends Error {
  constructor(public readonly method: string, public readonly path: string, public readonly response: ApiResponse) {
    super(`${method} ${path} -> ${response.status} ${JSON.stringify(response.body)}`);
  }
}

/** API error code (`body.code`) of a refused response, or undefined. */
export const errorCode = (res: ApiResponse<any>): string | undefined => (res.ok ? undefined : res.body?.code);

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * HTTP client for the real API with its own cookie jar (one instance = one browser identity).
 * Writes carry a Turnstile test token (header cf-turnstile-response); reads get the `ts_pass` cookie
 * through POST /api/turnstile/verify, requested automatically and renewed when it expires.
 */
export class ApiClient {
  readonly jar = new Map<string, string>();

  constructor(readonly baseUrl: string = API_URL) {}

  cookie(name: string): string | undefined { return this.jar.get(name); }

  private cookieHeader(): string { return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '); }

  private storeCookies(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';').map((s) => s.trim());
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq);
      const value = pair.slice(eq + 1);
      const expired = attrs.some((a) => /^max-age=0$/i.test(a)) || attrs.some((a) => /^expires=/i.test(a) && Date.parse(a.slice(8)) < Date.now());
      if (expired || value === '') this.jar.delete(name);
      else this.jar.set(name, decodeURIComponent(value));
    }
  }

  /** Raw request. `token: false` omits the Turnstile header on a write; a string overrides it. */
  async request<T = any>(method: string, path: string, opts: { body?: unknown; token?: string | false; headers?: Record<string, string> } = {}): Promise<ApiResponse<T>> {
    const isWrite = WRITE_METHODS.has(method);
    const exempt = path === API.turnstileVerify || path.startsWith('/api/test/') || path === '/api/health';
    if (!isWrite && !exempt && !this.jar.has('ts_pass')) await this.ensureReadPass();
    const send = async (): Promise<ApiResponse<T>> => {
      const headers: Record<string, string> = { ...opts.headers };
      if (opts.body !== undefined) headers['content-type'] = 'application/json';
      if (this.jar.size) headers.cookie = this.cookieHeader();
      if (isWrite && opts.token !== false) headers[TURNSTILE_HEADER] = opts.token ?? TURNSTILE_TEST_TOKEN;
      const res = await fetch(this.baseUrl + path, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined, redirect: 'manual' });
      this.storeCookies(res);
      const text = await res.text();
      let body: any = text;
      try { body = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
      return { status: res.status, ok: res.ok, body, headers: res.headers };
    };
    let res = await send();
    // read pass expired: renew once and retry
    if (!isWrite && !exempt && res.status === 403 && errorCode(res) === 'TURNSTILE_FAILED') {
      this.jar.delete('ts_pass');
      await this.ensureReadPass();
      res = await send();
    }
    return res;
  }

  /** Obtains the 4-minute read pass cookie (BR-SEC-05). */
  async ensureReadPass(): Promise<void> {
    const res = await this.request('POST', API.turnstileVerify, { body: { token: TURNSTILE_TEST_TOKEN }, token: false });
    if (res.status !== 204) throw new ApiRequestError('POST', API.turnstileVerify, res);
  }

  get<T = any>(path: string) { return this.request<T>('GET', path); }
  post<T = any>(path: string, body?: unknown, opts: { token?: string | false } = {}) { return this.request<T>('POST', path, { body, ...opts }); }
  put<T = any>(path: string, body?: unknown) { return this.request<T>('PUT', path, { body }); }
  del<T = any>(path: string) { return this.request<T>('DELETE', path); }

  /** Like get/post but throws ApiRequestError unless the status is 2xx; returns the parsed body. */
  async getJson<T = any>(path: string): Promise<T> { return unwrap('GET', path, await this.get<T>(path)); }
  async postJson<T = any>(path: string, body?: unknown): Promise<T> { return unwrap('POST', path, await this.post<T>(path, body)); }

  // ---- auth ----
  async register(input: { displayName: string; email: string; password?: string; role: 'bidder' | 'auctioneer' | string }): Promise<PublicUser> {
    return this.postJson<PublicUser>(API.authRegister, { password: DEFAULT_PASSWORD, ...input });
  }
  async login(email: string, password: string = DEFAULT_PASSWORD): Promise<PublicUser> {
    return this.postJson<PublicUser>(API.authLogin, { email, password });
  }
  async logout(): Promise<void> { await this.post(API.authLogout); }
  async me(): Promise<PublicUser | null> { return (await this.getJson<{ user: PublicUser | null }>(API.authMe)).user; }
  async serverNow(): Promise<string> { return (await this.getJson<{ serverNow: string }>(API.time)).serverNow; }
}

function unwrap<T>(method: string, path: string, res: ApiResponse<T>): T {
  if (!res.ok) throw new ApiRequestError(method, path, res);
  return res.body;
}
