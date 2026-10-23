import type { Locator, Page } from '@playwright/test';
import { OVERLAY_SCRIPT } from './overlay';

export interface CaptionOpts { kicker?: string; title: string; sub?: string; pos?: 'bl' | 'br' | 'tl' | 'tr' | 'bc' }

/** Choreography helpers for a page: animated cursor, smooth scroll, captions. All waits are real time (it is a film). */
export class Stage {
  constructor(readonly page: Page) {}

  /** Installs the overlay in every document of the page's context (call before the first navigation). */
  static async install(page: Page): Promise<Stage> {
    await page.context().addInitScript(OVERLAY_SCRIPT);
    return new Stage(page);
  }

  wait(ms: number) { return this.page.waitForTimeout(ms); }

  /** Waits for fonts and images in the viewport so a scene never starts on half-loaded content. */
  async settle(extraMs = 400) {
    await this.page.waitForLoadState('load').catch(() => undefined);
    await this.page.evaluate(async () => {
      await (document as any).fonts?.ready;
      const imgs = Array.from(document.images).filter((i) => !i.complete);
      await Promise.race([Promise.all(imgs.map((i) => new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r); }))), new Promise((r) => setTimeout(r, 6000))]);
    });
    await this.wait(extraMs);
  }

  async goto(url: string) {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    await this.page.evaluate(() => window.scrollTo(0, 0));
    await this.settle();
  }

  hideCursor() { return this.page.evaluate(() => (window as any).__promo.setCursorVisible(false)); }
  showCursor() { return this.page.evaluate(() => (window as any).__promo.setCursorVisible(true)); }

  // ---- captions / rings / terminal
  caption(o: CaptionOpts) { return this.page.evaluate((x) => (window as any).__promo.caption(x), o); }
  hideCaption() { return this.page.evaluate(() => (window as any).__promo.captionHide()); }
  /** Shows a caption, holds it, hides it. */
  async say(o: CaptionOpts, holdMs = 3200) { await this.caption(o); await this.wait(holdMs); await this.hideCaption(); }
  ring(selector: string, pad = 10) { return this.page.evaluate(([s, p]) => (window as any).__promo.ring(s, p), [selector, pad] as const); }
  hideRing() { return this.page.evaluate(() => (window as any).__promo.ringHide()); }

  curtain(on: boolean) { return this.page.evaluate((v) => (window as any).__promo.curtain(v), on); }

  // ---- scrolling
  scrollTo(y: number, ms = 1500) { return this.page.evaluate(([t, d]) => (window as any).__promo.scrollTo(t, d), [y, ms] as const); }
  scrollBy(dy: number, ms = 1500) { return this.page.evaluate(([t, d]) => (window as any).__promo.scrollBy(t, d), [dy, ms] as const); }
  scrollToEl(selector: string, ms = 1300, frac = 0.45) { return this.page.evaluate(([s, d, f]) => (window as any).__promo.scrollToEl(s, d, f), [selector, ms, frac] as const); }

  // ---- cursor
  async glideTo(x: number, y: number, ms = 900) {
    await this.page.evaluate(([a, b, d]) => (window as any).__promo.moveTo(a, b, d), [x, y, ms] as const);
    await this.page.mouse.move(x, y);
  }

  /** Scrolls the element into the comfortable band of the viewport (smoothly) if needed, then returns its centre. */
  private async aim(target: Locator, jitter = 0): Promise<{ x: number; y: number }> {
    await target.waitFor({ state: 'visible' });
    let box = (await target.boundingBox())!;
    const vh = this.page.viewportSize()!.height;
    if (box.y < 130 || box.y + box.height > vh - 190) {
      await target.evaluate((el) => (window as any).__promo.scrollTo(window.scrollY + el.getBoundingClientRect().top - window.innerHeight * 0.4, 1000));
      await this.wait(150);
      box = (await target.boundingBox())!;
    }
    return { x: box.x + box.width * 0.5 + jitter, y: box.y + box.height * 0.5 };
  }

  /** Cursor glides onto the element and rests there (hover). */
  async hover(target: Locator, ms?: number) {
    const { x, y } = await this.aim(target);
    const p = (await this.page.evaluate(() => (window as any).__promo.cursorPos())) as { x: number; y: number };
    await this.glideTo(x, y, ms ?? Math.min(1300, 550 + Math.hypot(x - p.x, y - p.y) * 0.7));
  }

  /** Glide, ripple, real click. */
  async click(target: Locator, opts: { ms?: number; settleMs?: number } = {}) {
    await this.hover(target, opts.ms);
    await this.wait(180);
    await this.page.evaluate(() => (window as any).__promo.click());
    await this.wait(90);
    await target.click({ delay: 40 });
    await this.wait(opts.settleMs ?? 450);
  }

  /** Click the field, then type like a person. */
  async type(target: Locator, text: string, opts: { delay?: number } = {}) {
    await this.click(target, { settleMs: 150 });
    await target.fill('');
    await this.page.keyboard.type(text, { delay: opts.delay ?? 50 });
    await this.wait(250);
  }
}
