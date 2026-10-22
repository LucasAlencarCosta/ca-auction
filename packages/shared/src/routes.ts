/** API routes (prefix /api). Verbs and shapes in docs/engineering/api-contract.md. */
export const API = {
  turnstileVerify: '/api/turnstile/verify', // POST {token} -> issues the read pass (cookie)
  time: '/api/time', // GET -> { serverNow }
  authRegister: '/api/auth/register',
  authLogin: '/api/auth/login',
  authLogout: '/api/auth/logout',
  authMe: '/api/auth/me',
  roles: '/api/auth/roles', // GET roles with publicSignup (for the sign-up form)
  wallet: '/api/wallet',
  walletDeposit: '/api/wallet/deposit',
  walletEntries: '/api/wallet/entries',
  catalogSearch: '/api/catalog/search',
  catalogRecent: '/api/catalog/recent',
  catalogItem: (source: string, id: string) => `/api/catalog/items/${source}/${encodeURIComponent(id)}`,
  lots: '/api/lots', // GET showcase (?area=live|scheduled|ended&page&q&minCents&maxCents&endsWithinMin) | POST create
  lotsMine: '/api/lots/mine',
  lot: (id: string) => `/api/lots/${id}`,
  lotCancel: (id: string) => `/api/lots/${id}/cancel`,
  lotBids: (id: string) => `/api/lots/${id}/bids`,
  lotAudit: (id: string) => `/api/lots/${id}/audit`,
  myBids: '/api/me/bids', // GET ?tab=participating|history
  receipt: (code: string) => `/api/receipts/${code}`,
} as const;

/** Header carrying the Turnstile token on every write request (POST/PUT/PATCH/DELETE). */
export const TURNSTILE_HEADER = 'cf-turnstile-response';
/** Cookie holding the read pass (GET and the socket handshake). */
export const TURNSTILE_PASS_COOKIE = 'ts_pass';
export const SESSION_COOKIE = 'session';
