import { expect, test } from '@playwright/test';

test('a mosaic tile filters the article table to that supplier', async ({ page }) => {
  await page.goto('/reports/cbam');
  await expect(page.getByTestId('supplier-mosaic')).toBeVisible();
  const tile = page.getByTestId('mosaic-tile').first();
  const supplierId = await tile.getAttribute('data-supplier-id');
  expect(supplierId).toBeTruthy();
  await tile.click();
  await expect(tile).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('mosaic-clear')).toBeVisible();
  const rows = page.getByTestId('article-row');
  await expect(rows.first()).toBeVisible();
  const ids = await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-supplier-id')));
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.every((id) => id === supplierId)).toBe(true);
  await page.getByTestId('mosaic-clear').click();
  await expect(page.getByTestId('mosaic-clear')).toHaveCount(0);
  await expect(page.locator('tbody button[aria-expanded]').first()).toBeVisible();
});

test('gap tiles carry the hatch mark', async ({ page }) => {
  await page.goto('/reports/cbam');
  await expect(page.getByTestId('supplier-mosaic')).toBeVisible();
  await expect(page.locator('[data-testid="mosaic-tile"][data-gap="true"]').first()).toBeVisible();
});
