import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API, RULES } from '@leiloes/shared';

type Opts = {
  sitekey: string;
  execution: string;
  appearance: string;
  callback: (token: string) => void;
  'error-callback': () => void;
  'timeout-callback': () => void;
};

/** Fake Cloudflare widget: execute() answers with the next token of the list (or does nothing when `manual`). */
function installWidget(tokens: string[] = ['tok-1', 'tok-2', 'tok-3', 'tok-4'], manual = false) {
  let opts!: Opts;
  const calls: string[] = [];
  const api = {
    render: vi.fn((_el: HTMLElement, o: Opts) => {
      opts = o;
      return 'widget-1';
    }),
    reset: vi.fn(() => void calls.push('reset')),
    execute: vi.fn(() => {
      calls.push('execute');
      if (!manual) queueMicrotask(() => opts.callback(tokens.shift() ?? 'tok-x'));
    }),
    remove: vi.fn(),
  };
  window.turnstile = api;
  return { api, calls, options: () => opts };
}

async function load() {
  vi.resetModules();
  return import('./turnstile');
}

describe('turnstile client (BR-SEC-02/04/05)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
    delete window.turnstile;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.turnstile;
  });

  describe('getToken', () => {
    it('renders ONE invisible, off-screen widget (execution on demand, interaction-only) with the test key by default', async () => {
      const { api, options } = installWidget();
      const ts = await load();
      expect(await ts.getToken()).toBe('tok-1');
      expect(await ts.getToken()).toBe('tok-2');
      expect(api.render).toHaveBeenCalledTimes(1);
      expect(options()).toMatchObject({ sitekey: ts.TEST_SITE_KEY, execution: 'execute', appearance: 'interaction-only' });
      const container = document.querySelector<HTMLElement>('[data-turnstile-container]')!;
      expect(container.style.position).toBe('fixed');
      expect(container.style.left).toBe('-9999px');
    });

    it('resets the widget before every execution so each token is fresh (single use)', async () => {
      const { calls } = installWidget();
      const ts = await load();
      await ts.getToken();
      await ts.getToken();
      expect(calls).toEqual(['reset', 'execute', 'reset', 'execute']);
    });

    it('serializes concurrent calls: the second execution starts only after the first token arrived', async () => {
      const { api, options } = installWidget([], true);
      const ts = await load();
      const first = ts.getToken();
      const second = ts.getToken();
      await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(1));
      await Promise.resolve();
      expect(api.execute).toHaveBeenCalledTimes(1);
      options().callback('A');
      expect(await first).toBe('A');
      await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
      options().callback('B');
      expect(await second).toBe('B');
    });

    it.each(['error-callback', 'timeout-callback'] as const)('rejects with TurnstileError on %s', async (cb) => {
      const { options } = installWidget([], true);
      const ts = await load();
      const p = ts.getToken();
      await vi.waitFor(() => expect(options()).toBeDefined());
      options()[cb]();
      await expect(p).rejects.toBeInstanceOf(ts.TurnstileError);
    });

    it('gives up after 20 s without a token', async () => {
      const { api } = installWidget([], true);
      const ts = await load();
      vi.useFakeTimers();
      const p = ts.getToken();
      const assertion = expect(p).rejects.toThrow('Timed out');
      await vi.advanceTimersByTimeAsync(0);
      expect(api.execute).toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(20_000);
      await assertion;
    });

    it('loads the Cloudflare script once, rejects when it fails and retries on the next call', async () => {
      const ts = await load();
      const first = ts.getToken();
      const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]')!;
      await vi.waitFor(() => expect(script()).not.toBeNull());
      expect(script().src).toContain('render=explicit');
      script().onerror!(new Event('error'));
      await expect(first).rejects.toThrow('Could not load Turnstile');

      installWidget(); // the second attempt finds a working script
      expect(await ts.getToken()).toBe('tok-1');
    });
  });

  describe('read pass', () => {
    function mockVerify(ok = true) {
      const fn = vi.fn(async () => new Response('{}', { status: ok ? 200 : 403 }));
      vi.stubGlobal('fetch', fn);
      return fn;
    }

    it('exchanges a token for the pass (POST with cookies) and caches it until the renewal time', async () => {
      installWidget();
      const fetchMock = mockVerify();
      const ts = await load();
      await ts.ensurePass();
      await ts.ensurePass();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe(API.turnstileVerify);
      expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
      expect(JSON.parse(init.body as string)).toEqual({ token: 'tok-1' });
    });

    it('shares one in-flight request between concurrent callers', async () => {
      installWidget();
      const fetchMock = mockVerify();
      const ts = await load();
      await Promise.all([ts.ensurePass(), ts.ensurePass(), ts.ensurePass()]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('force renews a valid pass; invalidatePass makes the next call renew it', async () => {
      installWidget();
      const fetchMock = mockVerify();
      const ts = await load();
      await ts.ensurePass();
      await ts.ensurePass(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      ts.invalidatePass();
      await ts.ensurePass();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('a refused verification rejects with TurnstileError and nothing is cached', async () => {
      installWidget();
      const fetchMock = mockVerify(false);
      const ts = await load();
      await expect(ts.ensurePass()).rejects.toThrow('Verification refused (403)');
      await expect(ts.ensurePass()).rejects.toBeInstanceOf(ts.TurnstileError);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('wraps network failures in TurnstileError', async () => {
      installWidget();
      vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
      const ts = await load();
      await expect(ts.ensurePass()).rejects.toMatchObject({ name: 'TurnstileError', message: 'offline' });
    });

    it('renews every TTL minus the safety margin', async () => {
      const ts = await load();
      expect(ts.PASS_RENEW_MS).toBe(RULES.TURNSTILE_PASS_TTL_MS - 30_000);
    });

    it('startPassRenewal reports pending then ok, renews periodically and stops on cleanup', async () => {
      installWidget(['t1', 't2', 't3', 't4', 't5']);
      const fetchMock = mockVerify();
      const ts = await load();
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
      const statuses: string[] = [];
      const stop = ts.startPassRenewal((s) => statuses.push(s));
      expect(statuses[0]).toBe('pending');
      await vi.waitFor(() => expect(statuses).toContain('ok'));
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(ts.PASS_RENEW_MS);
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

      stop();
      await vi.advanceTimersByTimeAsync(ts.PASS_RENEW_MS * 2);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('startPassRenewal reports failed when the pass cannot be obtained', async () => {
      installWidget();
      mockVerify(false);
      const ts = await load();
      const statuses: string[] = [];
      const stop = ts.startPassRenewal((s) => statuses.push(s));
      await vi.waitFor(() => expect(statuses).toEqual(['pending', 'failed']));
      stop();
    });
  });
});
