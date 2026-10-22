/** Pure Turnstile rules (no Nest/Prisma imports). BR-SEC-01..09. */

/** Short machine reason carried in `data.reason` of every TURNSTILE_FAILED (BR-SEC-06/07/09). */
export type TurnstileFailReason =
  | 'TOKEN_MISSING'
  | 'TOKEN_INVALID'
  | 'TOKEN_REUSED'
  | 'PASS_MISSING'
  | 'PASS_INVALID'
  | 'PASS_EXPIRED'
  | 'VERIFICATION_UNAVAILABLE';

export const WRITE_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Cloudflare documents tokens as at most 2048 characters. */
export const MAX_TOKEN_LENGTH = 2048;

/** Cloudflare error codes that mean "their side is broken": treated as unavailable (fail closed, BR-SEC-07). */
export const CLOUDFLARE_INTERNAL_ERROR_CODES: readonly string[] = ['internal-error'];

/** Cloudflare error code returned when a token was already redeemed or has expired. */
export const CLOUDFLARE_REUSED_CODE = 'timeout-or-duplicate';

/** Routes that never need Turnstile (BR-SEC-01 exceptions): health, the verify endpoint itself, and /api/test/* in test mode. */
export function isExemptRoute(method: string, path: string, testMode: boolean): boolean {
  if (method === 'GET' && path === '/api/health') return true;
  if (method === 'POST' && path === '/api/turnstile/verify') return true;
  return testMode && path.startsWith('/api/test/');
}

/** Strips the query string and trailing slashes so `/api/health/?x=1` matches `/api/health`. */
export function normalizePath(rawUrl: string): string {
  return rawUrl.split('?')[0].replace(/\/+$/, '') || '/';
}

/** Extracts one cookie value from a raw `Cookie` header (used by the realtime handshake). */
export function parseCookie(header: string | undefined | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0 || part.slice(0, i).trim() !== name) continue;
    const raw = part.slice(i + 1).trim().replace(/^"|"$/g, '');
    try { return decodeURIComponent(raw); } catch { return raw; }
  }
  return undefined;
}
