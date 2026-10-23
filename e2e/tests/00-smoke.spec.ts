import { ApiClient } from '../support/api';
import { expect, test } from '../support/fixtures';
import { TURNSTILE_VISIBLE_IFRAME } from '../support/selectors';

test.describe('smoke', () => {
  test('home opens with the brand visible and no Turnstile box on screen (BR-SEC-02)', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/Casa Áurea/i).first()).toBeVisible();
    // the widget is invisible: give it time to run, then check nothing visible came from Cloudflare
    await page.waitForTimeout(2000); // polling keeps the network busy, so 'networkidle' never settles
    await expect(page.locator(TURNSTILE_VISIBLE_IFRAME)).toHaveCount(0);
    await expect(page.locator('.cf-turnstile:visible')).toHaveCount(0);
  });

  test('GET /api/time returns the server clock', async () => {
    const { serverNow } = await new ApiClient().getJson<{ serverNow: string }>('/api/time');
    expect(Math.abs(new Date(serverNow).getTime() - Date.now())).toBeLessThan(60_000);
  });
});
