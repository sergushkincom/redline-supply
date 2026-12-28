import { expect, test } from '@playwright/test';

test('the supplier timeline expands a row on click', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto('/suppliers/s33');
  const timeline = page.getByTestId('supplier-timeline');
  await expect(timeline).toBeVisible();
  await expect(page.getByTestId('timeline-item').first()).toBeVisible();
  await expect(page.getByTestId('timeline-detail')).toHaveCount(0);

  const toggle = page.getByTestId('timeline-toggle').first();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('timeline-detail')).toBeVisible();

  const second = page.getByTestId('timeline-toggle').nth(1);
  await second.click();
  await expect(second).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('timeline-detail')).toHaveCount(2);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('timeline-detail')).toHaveCount(1);
});

test('the supplier timeline stays usable on a phone width', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/suppliers/s33');
  await expect(page.getByTestId('supplier-timeline')).toBeVisible();
  const toggle = page.getByTestId('timeline-toggle').first();
  await toggle.click();
  await expect(page.getByTestId('timeline-detail')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
