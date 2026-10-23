import type { Locator, Page } from '@playwright/test';

/**
 * Narration for demo videos: an on-page caption banner shows the current step, so the recording is self-explanatory.
 * The banner survives navigations (it is re-created from sessionStorage by an init script).
 */
const STORAGE_KEY = '__demo_caption';
const BANNER_ID = '__demo-caption';

const installed = new WeakSet<Page>();

async function install(page: Page) {
  if (installed.has(page)) return;
  installed.add(page);
  await page.addInitScript(({ key, id }) => {
    const render = () => {
      let raw: string | null = null;
      try { raw = sessionStorage.getItem(key); } catch { /* storage unavailable */ }
      let el = document.getElementById(id);
      if (!raw) { el?.remove(); return; }
      const { en, pt, at } = JSON.parse(raw) as { en: string; pt?: string; at?: 'top' | 'bottom' };
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.setAttribute('role', 'status');
        (document.body ?? document.documentElement).appendChild(el);
      }
      Object.assign(el.style, {
        position: 'fixed', left: '50%', transform: 'translateX(-50%)', maxWidth: '78%', zIndex: '2147483647',
        top: at === 'top' ? '78px' : 'auto', bottom: at === 'top' ? 'auto' : '24px',
        padding: '12px 26px', borderRadius: '12px', background: 'rgba(17,17,20,0.93)', color: '#fff', font: '600 20px/1.35 Inter, system-ui, sans-serif',
        boxShadow: '0 8px 30px rgba(0,0,0,0.35)', border: '1px solid rgba(212,175,55,0.7)', textAlign: 'center', pointerEvents: 'none',
      } as CSSStyleDeclaration);
      el.replaceChildren();
      const line = document.createElement('div');
      line.textContent = en;
      el.appendChild(line);
      if (pt) {
        const sub = document.createElement('div');
        sub.textContent = pt;
        Object.assign(sub.style, { font: '500 15px/1.35 Inter, system-ui, sans-serif', color: '#e8cf7a', marginTop: '4px' });
        el.appendChild(sub);
      }
    };
    (window as any).__renderDemoCaption = render;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
    else render();
  }, { key: STORAGE_KEY, id: BANNER_ID });
}

export interface StepOptions { holdMs?: number; at?: 'top' | 'bottom' }

/**
 * Shows the English caption (and optionally a smaller pt-BR line under it) and holds it long enough to read
 * (about 48 ms per English character, at least 1.8 s).
 */
export async function step(page: Page, en: string, pt?: string, opts: StepOptions = {}) {
  await install(page);
  await page.evaluate(([key, value]) => {
    try { sessionStorage.setItem(key, value); } catch { /* about:blank */ }
    (window as any).__renderDemoCaption?.();
  }, [STORAGE_KEY, JSON.stringify({ en, pt, at: opts.at })] as const);
  await page.waitForTimeout(opts.holdMs ?? Math.max(1_800, en.length * 48));
}

/** Installs the banner machinery on a page before the first navigation (call right after creating a page/context). */
export const prepareDemoPage = install;

/** Removes the banner. */
export async function clearCaption(page: Page) {
  await page.evaluate((key) => {
    try { sessionStorage.removeItem(key); } catch { /* ignore */ }
    (window as any).__renderDemoCaption?.();
  }, STORAGE_KEY);
}

/** Pulses a golden outline around an element so the viewer knows where to look. */
export async function highlight(target: Locator, ms = 1_200) {
  await target.evaluate((el, duration) => {
    const node = el as HTMLElement;
    const prev = node.style.outline;
    node.style.outline = '3px solid #d4af37';
    node.style.outlineOffset = '4px';
    setTimeout(() => { node.style.outline = prev; }, duration);
  }, ms);
  await target.page().waitForTimeout(ms);
}

/** A plain pause between steps. */
export const pause = (page: Page, ms = 1_000) => page.waitForTimeout(ms);
