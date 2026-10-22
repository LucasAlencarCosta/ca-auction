/** Rotas da API (prefixo /api). Verbos e formatos em docs/CONTRATO.md. */
export const API = {
  turnstileVerify: '/api/turnstile/verify', // POST {token} -> emite o passe de leitura (cookie)
  time: '/api/time', // GET -> { serverNow }
  authRegister: '/api/auth/register',
  authLogin: '/api/auth/login',
  authLogout: '/api/auth/logout',
  authMe: '/api/auth/me',
  roles: '/api/auth/roles', // GET papéis com publicSignup (para o cadastro)
  wallet: '/api/wallet',
  walletDeposit: '/api/wallet/deposit',
  walletEntries: '/api/wallet/entries',
  catalogSearch: '/api/catalog/search',
  catalogRecent: '/api/catalog/recent',
  catalogItem: (source: string, id: string) => `/api/catalog/items/${source}/${encodeURIComponent(id)}`,
  lots: '/api/lots', // GET vitrine (?area=live|scheduled|ended&page&q&minCents&maxCents&endsWithinMin) | POST criar
  lotsMine: '/api/lots/mine',
  lot: (id: string) => `/api/lots/${id}`,
  lotCancel: (id: string) => `/api/lots/${id}/cancel`,
  lotBids: (id: string) => `/api/lots/${id}/bids`,
  lotAudit: (id: string) => `/api/lots/${id}/audit`,
  myBids: '/api/me/bids', // GET ?tab=participating|history
  receipt: (code: string) => `/api/receipts/${code}`,
} as const;

/** Cabeçalho com o token Turnstile em toda requisição de escrita (POST/PUT/PATCH/DELETE). */
export const TURNSTILE_HEADER = 'cf-turnstile-response';
/** Cookie com o passe de leitura (GET e handshake do socket). */
export const TURNSTILE_PASS_COOKIE = 'ts_pass';
export const SESSION_COOKIE = 'session';
