import { API, RULES } from '@leiloes/shared';

/**
 * Cloudflare Turnstile (BR-SEC), INVISIBLE widget.
 *  - getToken(): a fresh single-use token on every call (reset + execute). Required on every write (POST/PUT/PATCH/DELETE).
 *  - ensurePass(): exchanges a token for the read pass (cookie ts_pass) required by GET requests and the socket handshake.
 */
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Cloudflare test site key (invisible, always passes). Override with VITE_TURNSTILE_SITE_KEY. */
export const TEST_SITE_KEY = '1x00000000000000000000BB';
const TOKEN_TIMEOUT_MS = 20_000;
const PASS_MARGIN_MS = 30_000;
/** How often the read pass is renewed: TTL minus a safety margin. */
export const PASS_RENEW_MS = RULES.TURNSTILE_PASS_TTL_MS - PASS_MARGIN_MS;

export class TurnstileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TurnstileError';
  }
}

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const siteKey = (): string => import.meta.env.VITE_TURNSTILE_SITE_KEY || TEST_SITE_KEY;

let scriptPromise: Promise<TurnstileApi> | null = null;
function loadScript(): Promise<TurnstileApi> {
  if (typeof window !== 'undefined' && window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new TurnstileError('Turnstile unavailable')));
    s.onerror = () => {
      scriptPromise = null;
      s.remove();
      reject(new TurnstileError('Could not load Turnstile'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

interface Pending {
  resolve: (token: string) => void;
  reject: (e: Error) => void;
}
let pending: Pending | null = null;
let widgetId: string | null = null;

function settle(token: string | null, err?: string): void {
  const p = pending;
  pending = null;
  if (!p) return;
  if (token) p.resolve(token);
  else p.reject(new TurnstileError(err ?? 'Verification failed'));
}

async function ensureWidget(): Promise<{ ts: TurnstileApi; id: string }> {
  const ts = await loadScript();
  if (widgetId === null) {
    const container = document.createElement('div');
    container.setAttribute('data-turnstile-container', '');
    container.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:0;overflow:hidden';
    document.body.appendChild(container);
    widgetId = ts.render(container, {
      sitekey: siteKey(),
      execution: 'execute',
      appearance: 'interaction-only',
      callback: (token: string) => settle(token),
      'error-callback': () => settle(null, 'Widget error'),
      'timeout-callback': () => settle(null, 'Timed out'),
      'expired-callback': () => undefined,
    });
  }
  return { ts, id: widgetId };
}

let queue: Promise<unknown> = Promise.resolve();

async function acquire(): Promise<string> {
  const { ts, id } = await ensureWidget();
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => settle(null, 'Timed out'), TOKEN_TIMEOUT_MS);
    pending = {
      resolve: (t) => (clearTimeout(timer), resolve(t)),
      reject: (e) => (clearTimeout(timer), reject(e)),
    };
    try {
      ts.reset(id);
      ts.execute(id);
    } catch (e) {
      settle(null, e instanceof Error ? e.message : 'Execution failed');
    }
  });
}

/** Fresh token (single use). Concurrent calls are serialized: one widget, one execution at a time. */
export function getToken(): Promise<string> {
  const run = queue.then(acquire, acquire);
  queue = run.catch(() => undefined);
  return run;
}

// ---------- read pass ----------
let passValidUntil = 0;
let inflight: Promise<void> | null = null;

/** Guarantees a valid read pass (cookie). `force` renews it even if the current one is still valid. */
export function ensurePass(force = false): Promise<void> {
  if (!force && Date.now() < passValidUntil) return Promise.resolve();
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const token = await getToken();
      const res = await fetch(API.turnstileVerify, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) throw new TurnstileError(`Verification refused (${res.status})`);
      passValidUntil = Date.now() + PASS_RENEW_MS;
    } catch (e) {
      passValidUntil = 0;
      throw e instanceof TurnstileError ? e : new TurnstileError(e instanceof Error ? e.message : 'Verification failed');
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export const invalidatePass = (): void => {
  passValidUntil = 0;
};

export type PassStatus = 'pending' | 'ok' | 'failed';

/** Obtains the pass now and renews it periodically (TTL - 30 s). Returns a function that stops the renewal. */
export function startPassRenewal(onStatus?: (s: PassStatus) => void): () => void {
  onStatus?.('pending');
  const run = (force: boolean) =>
    ensurePass(force).then(
      () => onStatus?.('ok'),
      () => onStatus?.('failed'),
    );
  void run(false);
  const id = setInterval(() => void run(true), PASS_RENEW_MS);
  return () => clearInterval(id);
}
