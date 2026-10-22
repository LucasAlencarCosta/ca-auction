import { expect, test } from '@playwright/test';
import { clearCaption, step } from './helpers';

test('sample: Home with a narration caption', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/Casa Áurea/i).first()).toBeVisible();
  await step(page, 'Casa Áurea Auctions: the public showcase is open to everyone, no sign-in needed.');
  await step(page, 'Captions like this one narrate each step of the recorded demos.');
  await clearCaption(page);
});
