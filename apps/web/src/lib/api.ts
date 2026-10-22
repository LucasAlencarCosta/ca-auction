import {
  API,
  TURNSTILE_HEADER,
  type ApiError,
  type AuditView,
  type BidInput,
  type CatalogItem,
  type CreateLotInput,
  type DepositInput,
  type ErrorCode,
  type LoginInput,
  type LotRoom,
  type LotSummary,
  type MyBidItem,
  type Page,
  type PlaceBidResult,
  type PublicUser,
  type ReceiptView,
  type RegisterInput,
  type SellerPanel,
  type Wallet,
  type WalletEntryView,
} from '@leiloes/shared';
import { currentPath, navigateTo } from './navigate';
import { ensurePass, getToken, invalidatePass } from './turnstile';

export const TURNSTILE_FAIL_PATH = '/verificacao-falhou';

export type ClientErrorCode = ErrorCode | 'REDE_INDISPONIVEL';

/** Erro padrão do cliente: espelha o corpo { code, message, data } da API. */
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

function failTurnstile(status = 403): never {
  invalidatePass();
  if (currentPath() !== TURNSTILE_FAIL_PATH) navigateTo(TURNSTILE_FAIL_PATH);
  throw new ApiClientError('TURNSTILE_FALHOU', 'Não conseguimos confirmar que você é humano. Tente de novo.', status);
}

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
    throw new ApiClientError('REDE_INDISPONIVEL', 'Sem conexão com o servidor. Verifique sua internet.', 0);
  }

  const text = await res.text();
  let json: unknown = undefined;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      /* corpo não-JSON */
    }
  }

  if (!res.ok) {
    const err = (json ?? {}) as Partial<ApiError>;
    const code = (err.code ?? (res.status >= 500 ? 'ERRO_INTERNO' : 'DADOS_INVALIDOS')) as ErrorCode;
    if (code === 'TURNSTILE_FALHOU') {
      invalidatePass();
      if (currentPath() !== TURNSTILE_FAIL_PATH) navigateTo(TURNSTILE_FAIL_PATH);
    }
    throw new ApiClientError(code, err.message ?? 'Algo deu errado. Tente novamente em instantes.', res.status, err.data);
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

// ---------- endpoints tipados ----------
// Formatos das respostas seguem packages/shared/src/dto.ts. Onde o contrato não detalha o envelope
// (auth devolve PublicUser ou { user }), `unwrapUser` aceita os dois.
const unwrapUser = (r: PublicUser | { user: PublicUser }): PublicUser => ('user' in r ? r.user : r);

export type CatalogSearchResult = Page<CatalogItem> & { degraded?: boolean };
export interface RoleOption { name: string; label?: string; description?: string }
export type LotArea = 'live' | 'scheduled' | 'ended';
export interface LotsQuery {
  area?: LotArea;
  page?: number;
  q?: string;
  minCents?: number;
  maxCents?: number;
  endsWithinMin?: number;
}

export const endpoints = {
  time: () => http.get<{ serverNow: string }>(API.time),
  auth: {
    me: async () => unwrapUser(await http.get<PublicUser | { user: PublicUser }>(API.authMe)),
    register: async (input: RegisterInput) => unwrapUser(await http.post<PublicUser | { user: PublicUser }>(API.authRegister, input)),
    login: async (input: LoginInput) => unwrapUser(await http.post<PublicUser | { user: PublicUser }>(API.authLogin, input)),
    logout: () => http.post<void>(API.authLogout),
    roles: () => http.get<RoleOption[]>(API.roles),
  },
  wallet: {
    get: () => http.get<Wallet>(API.wallet),
    deposit: (input: DepositInput) => http.post<Wallet>(API.walletDeposit, input),
    entries: (page = 1) => http.get<Page<WalletEntryView>>(API.walletEntries, { query: { page } }),
  },
  catalog: {
    search: (q: string, page = 1, signal?: AbortSignal) => http.get<CatalogSearchResult>(API.catalogSearch, { query: { q, page }, signal }),
    recent: () => http.get<CatalogItem[]>(API.catalogRecent),
    item: (source: string, id: string) => http.get<CatalogItem>(API.catalogItem(source, id)),
  },
  lots: {
    list: (query: LotsQuery = {}) => http.get<Page<LotSummary>>(API.lots, { query: { ...query } }),
    mine: (query: { state?: string; page?: number } = {}) => http.get<SellerPanel>(API.lotsMine, { query: { ...query } }),
    get: (id: string) => http.get<LotRoom>(API.lot(id)),
    create: (input: CreateLotInput) => http.post<LotSummary>(API.lots, input),
    cancel: (id: string) => http.post<LotSummary>(API.lotCancel(id)),
    bid: (id: string, input: BidInput) => http.post<PlaceBidResult>(API.lotBids(id), input),
    audit: (id: string) => http.get<AuditView>(API.lotAudit(id)),
  },
  myBids: (tab: 'participating' | 'history' = 'participating', page = 1) => http.get<Page<MyBidItem>>(API.myBids, { query: { tab, page } }),
  receipt: (code: string) => http.get<ReceiptView>(API.receipt(code)),
};
