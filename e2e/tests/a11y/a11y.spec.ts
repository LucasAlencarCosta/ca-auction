import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { API } from '@leiloes/shared';
import { ApiClient } from '../../support/api';
import { expect, test } from '../../support/fixtures';
import type { ClockControl } from '../../support/clock';
import { createLot, createUser } from '../../support/scenarios';

/**
 * Automated accessibility check (WCAG 2.x A/AA rules of axe-core) for the public pages, in both languages and both themes,
 * plus the compact (mobile) header with its drawer open. Fails on serious/critical violations only.
 * Animations are disabled (prefers-reduced-motion) so contrast is measured on settled, fully opaque pages.
 */
const LANGUAGES = [
  { locale: 'en', browser: 'en-US' },
  { locale: 'pt-BR', browser: 'pt-BR' },
] as const;
const THEMES = ['light', 'dark'] as const;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface PageCase {
  name: string;
  path: (ctx: { lotId: string }) => string;
  ready: string;
}

const PAGES: PageCase[] = [
  { name: 'home', path: () => '/', ready: 'page-home' },
  { name: 'showcase', path: () => '/auctions', ready: 'page-showcase' },
  { name: 'sign-in', path: () => '/sign-in', ready: 'page-sign-in' },
  { name: 'sign-up', path: () => '/sign-up', ready: 'page-sign-up' },
  { name: 'receipt (not found state)', path: () => '/receipts/NOPE-0000', ready: 'page-receipt' },
  { name: 'room', path: ({ lotId }) => `/lots/${lotId}`, ready: 'page-room' },
  { name: 'not found', path: () => '/definitely-not-a-page', ready: 'page-not-found' },
];

/** One live lot shared by the worker's tests: created through the real API (real clock), else any live lot of the showcase. */
let lotPromise: Promise<string> | undefined;
function liveLotId(): Promise<string> {
  lotPromise ??= (async () => {
    const realClock = { now: async () => new Date() } as unknown as ClockControl;
    try {
      const seller = await createUser({ role: 'auctioneer', displayName: 'A11y Seller' });
      return (await createLot({ seller, clock: realClock })).id;
    } catch {
      const { items } = await new ApiClient().getJson<{ items: { id: string }[] }>(`${API.lots}?area=live`);
      if (!items[0]) throw new Error('no live lot available for the room scan');
      return items[0].id;
    }
  })();
  return lotPromise;
}

async function scan(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(TAGS)
    .exclude('iframe[src*="challenges.cloudflare.com"]')
    .exclude('.cf-turnstile')
    .analyze();
  return results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

function describeViolations(violations: Awaited<ReturnType<typeof scan>>): string {
  return violations
    .map((v) => `[${v.impact}] ${v.id}: ${v.help}\n${v.nodes.slice(0, 4).map((n) => `    ${n.target.join(' ')}\n      ${n.failureSummary?.split('\n').slice(0, 3).join(' | ')}`).join('\n')}`)
    .join('\n');
}

test.describe('a11y: no serious or critical violations', () => {
  for (const { locale, browser } of LANGUAGES) {
    for (const theme of THEMES) {
      test.describe(`${locale} / ${theme}`, () => {
        test.use({ locale: browser, colorScheme: theme, reducedMotion: 'reduce' });

        for (const pageCase of PAGES) {
          test(pageCase.name, async ({ page }) => {
            const lotId = pageCase.name === 'room' ? await liveLotId() : '';
            await page.addInitScript((l) => localStorage.setItem('locale', l), locale);
            await page.goto(pageCase.path({ lotId }));
            await expect(page.getByTestId(pageCase.ready)).toBeVisible();
            await expect(page.locator('html')).toHaveAttribute('lang', locale);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            // let data/images settle: spinners and skeletons are gone
            await expect(page.getByTestId('page-loading')).toHaveCount(0);
            await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
            await page.waitForTimeout(400);
            const violations = await scan(page);
            expect(violations, describeViolations(violations)).toEqual([]);
          });
        }
      });
    }
  }
});

test.describe('a11y: compact header (390px) and signed-in header', () => {
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

  for (const theme of THEMES) {
    test(`mobile drawer open, visitor, ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/');
      await expect(page.getByTestId('page-home')).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await page.getByTestId('layout-menu-toggle').click();
      await expect(page.getByTestId('layout-drawer')).toBeVisible();
      await page.waitForTimeout(300);
      const violations = await scan(page);
      expect(violations, describeViolations(violations)).toEqual([]);
    });

    test(`signed-in bidder, header and drawer, ${theme}`, async ({ bidderA }) => {
      const { page } = bidderA;
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      await expect(page.getByTestId('layout-balance')).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(noOverflow, 'the header must not cause horizontal scroll at 390px').toBe(true);
      expect(await scan(page)).toEqual([]);
      await page.getByTestId('layout-menu-toggle').click();
      await expect(page.getByTestId('layout-drawer')).toBeVisible();
      await page.waitForTimeout(300);
      const violations = await scan(page);
      expect(violations, describeViolations(violations)).toEqual([]);
    });
  }
});

test.describe('a11y: keyboard and responsive behaviour of the shared layout', () => {
  test.use({ reducedMotion: 'reduce' });

  test('skip link is the first tab stop and moves focus to <main>', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.getByTestId('page-sign-in')).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.locator('a.skip-link');
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('mobile drawer: focus is trapped, Escape closes it and focus returns to the menu button', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const toggle = page.getByTestId('layout-menu-toggle');
    await toggle.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByTestId('layout-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('layout-drawer-close')).toBeFocused();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      expect(await drawer.evaluate((el) => el.contains(document.activeElement)), `Tab #${i + 1} left the drawer`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(toggle).toBeFocused();
  });

  for (const width of [390, 768, 1280]) {
    test(`no horizontal scroll and a reachable header at ${width}px (visitor and signed in)`, async ({ page, bidderA }) => {
      for (const p of [page, bidderA.page]) {
        await p.setViewportSize({ width, height: 900 });
        await p.goto('/');
        await expect(p.getByTestId('layout-header')).toBeVisible();
        await p.waitForTimeout(300);
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0);
      }
      const account = width > 860 ? bidderA.page.getByTestId('layout-user-menu') : bidderA.page.getByTestId('layout-menu-toggle');
      const box = await account.boundingBox();
      expect(box, 'account entry point is on screen').not.toBeNull();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    });
  }
});

test.describe('dark mode (UC25)', () => {
  test('follows the system preference by default, with no flash (data-theme is set before the app boots)', async ({ browser }) => {
    for (const scheme of ['dark', 'light'] as const) {
      const context = await browser.newContext({ colorScheme: scheme });
      const page = await context.newPage();
      // record the attribute at the very first script tick of the document: the inline script in index.html must already have run
      await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => ((window as unknown as { __themeAtDcl: string }).__themeAtDcl = document.documentElement.dataset.theme ?? ''));
      });
      await page.goto('/sign-in');
      expect(await page.evaluate(() => (window as unknown as { __themeAtDcl: string }).__themeAtDcl)).toBe(scheme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
      await context.close();
    }
  });

  test('the manual choice wins, is stored in localStorage("theme") and survives a reload', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    await page.goto('/sign-in');
    await page.getByTestId('layout-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByTestId('layout-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await context.close();
  });

  test('a live system preference change is followed while no manual choice exists', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/sign-in');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});
