import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto('/requests');
  await expect(page.getByRole('heading', { name: 'Requests' })).toBeVisible();
});

test('shows a progress strip and a peek on hover and focus', async ({ page }) => {
  const strips = page.getByTestId('request-progress');
  await expect(strips).toHaveCount(5);

  const reach = page.locator('[data-testid="request-progress"][data-campaign="cmp_reach"]');
  await expect(reach).toHaveAttribute('data-status', 'open');
  await expect(reach).toHaveAttribute('data-done', '12');
  await expect(reach).toHaveAttribute('data-total', '31');
  await expect(reach.locator('[data-step="sent"]')).toHaveAttribute('data-state', 'complete');
  await expect(reach.locator('[data-step="responses"]')).toHaveAttribute('data-state', 'current');
  await expect(reach.locator('[data-step="approved"]')).toHaveAttribute('data-state', 'upcoming');

  const rohs = page.locator('[data-testid="request-progress"][data-campaign="cmp_rohs"]');
  await rohs.hover();
  const peek = page.getByTestId('request-peek');
  await expect(peek).toBeVisible();
  await expect(peek.getByTestId('request-peek-price')).toHaveAttribute('data-cents', '1150');
  await expect(peek.getByTestId('request-peek-deadline')).toHaveAttribute('data-due', /.+/);
  await page.getByRole('heading', { name: 'Requests' }).hover();
  await expect(peek).toHaveCount(0);

  await page.locator('a[href="/requests/cmp_rohs"]').focus();
  await page.keyboard.press('Tab');
  await expect(rohs).toBeFocused();
  await expect(page.getByTestId('request-peek')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('request-peek')).toHaveCount(0);

  const cbam = page.locator('[data-testid="request-progress"][data-campaign="cmp_cbam"]');
  await cbam.hover();
  await expect(page.getByTestId('request-peek-price')).toHaveAttribute('data-cents', '');

  const closed = page.locator('[data-testid="request-progress"][data-campaign="cmp_closed"]');
  await expect(closed.locator('[data-step="approved"]')).toHaveAttribute('data-state', 'complete');
  const draft = page.locator('[data-testid="request-progress"][data-campaign="cmp_draft"]');
  await expect(draft.locator('[data-step="sent"]')).toHaveAttribute('data-state', 'current');
  await expect(draft.locator('[data-step="review"]')).toHaveAttribute('data-state', 'upcoming');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test('keeps the requests list inside the phone width and opens the peek on tap', async ({ page }) => {
    const strip = page.locator('[data-testid="request-progress"][data-campaign="cmp_rohs"]');
    await expect(strip).toBeVisible();
    // The demo store finishes restoring after the first paint and remounts the list.
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const stripBox = await strip.boundingBox();
    expect(stripBox).toBeTruthy();
    expect(stripBox!.x).toBeGreaterThanOrEqual(-1);
    expect(stripBox!.x + stripBox!.width).toBeLessThanOrEqual(376);
    await strip.tap();
    await expect(page.getByTestId('request-peek')).toBeVisible();
    const box = await page.getByTestId('request-peek').boundingBox();
    expect(box).toBeTruthy();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(376);
  });
});

test('shows the peek without a motion fade when reduced motion is on', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/requests');
  await page.locator('[data-testid="request-progress"][data-campaign="cmp_reach"]').focus();
  const peek = page.getByTestId('request-peek');
  await expect(peek).toBeVisible();
  const duration = await peek.evaluate((node) => getComputedStyle(node).animationDuration);
  expect(duration === '0s' || duration === '0.01ms').toBe(true);
});
