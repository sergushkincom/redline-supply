import { expect, test } from '@playwright/test';

test('the link preview image has the public address', async ({ page }) => {
  await page.goto('/');
  for (const tag of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    await expect(page.locator(tag)).toHaveAttribute('content', /^https:\/\/redline\.sergushkin\.dev\//);
  }
});
