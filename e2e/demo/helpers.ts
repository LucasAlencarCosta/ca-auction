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
      let text: string | null = null;
      try { text = sessionStorage.getItem(key); } catch { /* storage unavailable */ }
      let el = document.getElementById(id);
      if (!text) { el?.remove(); return; }
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.setAttribute('role', 'status');
        Object.assign(el.style, {
          position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', maxWidth: '78%', zIndex: '2147483647',
          padding: '14px 26px', borderRadius: '12px', background: 'rgba(17,17,20,0.92)', color: '#fff', font: '600 20px/1.35 Inter, system-ui, sans-serif',
          boxShadow: '0 8px 30px rgba(0,0,0,0.35)', border: '1px solid rgba(212,175,55,0.7)', textAlign: 'center', pointerEvents: 'none',
        } as CSSStyleDeclaration);
        (document.body ?? document.documentElement).appendChild(el);
      }
      el.textContent = text;
    };
    (window as any).__renderDemoCaption = render;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
    else render();
  }, { key: STORAGE_KEY, id: BANNER_ID });
}

/** Shows `text` in the banner and holds it long enough to read (about 45 ms per character, at least 1.5 s). */
export async function step(page: Page, text: string, opts: { holdMs?: number } = {}) {
  await install(page);
  await page.evaluate(([key, value]) => {
    try { sessionStorage.setItem(key, value); } catch { /* about:blank */ }
    (window as any).__renderDemoCaption?.();
  }, [STORAGE_KEY, text] as const);
  await page.waitForTimeout(opts.holdMs ?? Math.max(1_500, text.length * 45));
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
