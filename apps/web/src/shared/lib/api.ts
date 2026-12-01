import { TURNSTILE_HEADER, type ApiError, type ErrorCode } from '@leiloes/shared';
import { currentPath, navigateTo } from './navigate';
import { ensurePass, getToken, invalidatePass } from './turnstile';

export const TURNSTILE_FAIL_PATH = '/verification-failed';

/** Codes produced by the API plus the one the client raises itself when the network is down. */
export type ClientErrorCode = ErrorCode | 'NETWORK_UNAVAILABLE';

/** Standard client error: mirrors the API body `{ code, message, data }` plus the HTTP status. Translate by `code` (common:errors.<code>). */
export class ApiClientError extends Error {
  readonly code: ClientErrorCode;
  readonly data?: Record<string, unknown>;
  readonly status: number;
  constructor(code: ClientErrorCode, message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface RequestOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export function withQuery(path: string, query?: RequestOptions['query']): string {
  if (!query) return path;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  const qs = sp.toString();
  return qs ? `${path}${path.includes('?') ? '&' : '?'}${qs}` : path;
}

/** Parses a response body; empty or non-JSON bodies yield `undefined` (the status alone then drives the error). */
export function parseJsonBody(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Maps a failed response to ApiClientError: uses the API body `{ code, message, data }` and falls back by status class. */
export function toApiClientError(status: number, body: unknown): ApiClientError {
  const err = (body ?? {}) as Partial<ApiError>;
  const code = (err.code ?? (status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_FAILED')) as ErrorCode;
  return new ApiClientError(code, err.message ?? 'Something went wrong.', status, err.data);
}

function goToVerificationFailed(): void {
  invalidatePass();
  if (currentPath() !== TURNSTILE_FAIL_PATH) navigateTo(TURNSTILE_FAIL_PATH);
}

function failTurnstile(): never {
  goToVerificationFailed();
  throw new ApiClientError('TURNSTILE_FAILED', 'We could not confirm you are human. Try again.', 403);
}

/**
 * Low-level request. Writes carry a fresh Turnstile token (BR-SEC-04); reads wait for the read pass (BR-SEC-05).
 * Never throws anything other than ApiClientError (or AbortError when the caller aborts).
 */
export async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const m = method.toUpperCase();
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  try {
    if (WRITE_METHODS.has(m)) headers[TURNSTILE_HEADER] = await getToken();
    else await ensurePass();
  } catch {
    failTurnstile();
  }

  let res: Response;
  try {
    res = await fetch(withQuery(path, opts.query), {
      method: m,
      credentials: 'include',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiClientError('NETWORK_UNAVAILABLE', 'No connection to the server.', 0);
  }

  const json = parseJsonBody(await res.text());
  if (!res.ok) {
    const err = toApiClientError(res.status, json);
    if (err.code === 'TURNSTILE_FAILED') goToVerificationFailed();
    throw err;
  }
  return json as T;
}

export const http = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>('GET', path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('POST', path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PUT', path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>('PATCH', path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),
};
