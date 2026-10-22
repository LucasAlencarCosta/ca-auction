import { API, RULES } from '@leiloes/shared';

/**
 * Cloudflare Turnstile (RN-SEG): widget INVISÍVEL.
 *  - getToken(): token novo a cada uso (reset + execute); exigido em toda escrita (POST/PUT/PATCH/DELETE).
 *  - ensurePass(): troca um token pelo "passe de leitura" (cookie ts_pass) exigido em GET e no handshake do socket.
 */
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** Chave de teste da Cloudflare (invisível, sempre passa). */
export const TEST_SITE_KEY = '1x00000000000000000000BB';
const TOKEN_TIMEOUT_MS = 20_000;
const PASS_MARGIN_MS = 30_000;
/** Intervalo de renovação do passe. */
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

const siteKey = () => import.meta.env.VITE_TURNSTILE_SITE_KEY || TEST_SITE_KEY;

let scriptPromise: Promise<TurnstileApi> | null = null;
function loadScript(): Promise<TurnstileApi> {
  if (typeof window !== 'undefined' && window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new TurnstileError('Turnstile indisponível')));
    s.onerror = () => {
      scriptPromise = null;
      s.remove();
      reject(new TurnstileError('Não foi possível carregar o Turnstile'));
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

function settle(token: string | null, err?: string) {
  const p = pending;
  pending = null;
  if (!p) return;
  if (token) p.resolve(token);
  else p.reject(new TurnstileError(err ?? 'Falha na verificação'));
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
      'error-callback': () => settle(null, 'Erro no widget'),
      'timeout-callback': () => settle(null, 'Tempo esgotado'),
      'expired-callback': () => undefined,
    });
  }
  return { ts, id: widgetId };
}

let queue: Promise<unknown> = Promise.resolve();

async function acquire(): Promise<string> {
  const { ts, id } = await ensureWidget();
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => settle(null, 'Tempo esgotado'), TOKEN_TIMEOUT_MS);
    pending = {
      resolve: (t) => (clearTimeout(timer), resolve(t)),
      reject: (e) => (clearTimeout(timer), reject(e)),
    };
    try {
      ts.reset(id);
      ts.execute(id);
    } catch (e) {
      settle(null, e instanceof Error ? e.message : 'Falha ao executar');
    }
  });
}

/** Token novo (uso único). Chamadas simultâneas são serializadas: um único widget, uma execução por vez. */
export function getToken(): Promise<string> {
  const run = queue.then(acquire, acquire);
  queue = run.catch(() => undefined);
  return run;
}

// ---------- passe de leitura ----------
let passValidUntil = 0;
let inflight: Promise<void> | null = null;

/** Garante um passe válido (cookie). `force` renova mesmo que o atual ainda valha. */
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
      if (!res.ok) throw new TurnstileError(`Verificação recusada (${res.status})`);
      passValidUntil = Date.now() + PASS_RENEW_MS;
    } catch (e) {
      passValidUntil = 0;
      throw e instanceof TurnstileError ? e : new TurnstileError(e instanceof Error ? e.message : 'Falha na verificação');
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export const invalidatePass = () => {
  passValidUntil = 0;
};

export type PassStatus = 'pending' | 'ok' | 'failed';

/** Obtém o passe agora e o renova periodicamente (TTL - 30 s). Retorna a função que para a renovação. */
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
