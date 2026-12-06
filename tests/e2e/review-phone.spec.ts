import { expect, test, type Page } from '@playwright/test';

async function openReview(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto('/requests/cmp_rohs/review');
  await expect(page.getByTestId('approve-change').first()).toBeVisible();
}

async function layoutFits(page: Page) {
  const report = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const wide: string[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      const box = el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') continue;
      if (box.right > width + 1 || box.left < -1) {
        const name = el.getAttribute('data-testid') || el.getAttribute('role') || el.tagName;
        wide.push(String(name).slice(0, 80));
        if (wide.length > 8) break;
      }
    }

    function overlaps(a: DOMRect | undefined, b: DOMRect | undefined) {
      if (!a || !b || a.width === 0 || b.width === 0) return false;
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return overlapX > 1 && overlapY > 1;
    }

    const tabs = document.querySelector('[role="tablist"]')?.getBoundingClientRect();
    const summary = document.querySelector('[data-testid="review-summary"]')?.getBoundingClientRect();
    const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="review-row"]')];
    const first = rows[0]?.getBoundingClientRect();
    const clipped = rows.flatMap((row) => {
      const bits = [
        row.querySelector('.review-grid-label'),
        row.querySelector('[data-testid="old-value"]'),
        row.querySelector('[data-testid="proposed-value"] span'),
        row.querySelector('.review-grid-source button'),
      ];
      return bits
        .filter((el): el is HTMLElement => el instanceof HTMLElement)
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => `${row.getAttribute('data-field')}:${(el.textContent ?? '').trim().slice(0, 24)}`);
    });
    const actions = rows.map((row) => {
      const approve = row.querySelector('[data-testid="approve-change"]')?.getBoundingClientRect();
      const reject = row.querySelector('[data-testid="reject-change"]')?.getBoundingClientRect();
      const onScreen = (box: DOMRect | undefined) => !!box && box.width >= 34 && box.right <= width + 1 && box.left >= -1;
      return onScreen(approve) && onScreen(reject);
    });

    return {
      pageScroll: document.documentElement.scrollWidth > width + 1,
      wide,
      tabOverlapsRow: overlaps(tabs, first),
      summaryOverlapsRow: overlaps(summary, first),
      clipped,
      actions,
      rowCount: rows.length,
    };
  });

  expect(report.rowCount).toBeGreaterThan(0);
  expect(report.pageScroll).toBe(false);
  expect(report.wide).toEqual([]);
  expect(report.tabOverlapsRow).toBe(false);
  expect(report.summaryOverlapsRow).toBe(false);
  expect(report.clipped).toEqual([]);
  expect(report.actions.every(Boolean)).toBe(true);
}

test('review fits a phone width', async ({ page }) => {
  await openReview(page, 390, 844);
  await expect(page.locator('#content').getByRole('link', { name: 'Requests' })).toBeVisible();
  await expect(page.getByTestId('role-switcher')).toBeVisible();
  await expect(page.getByRole('tab', { name: /Review/ })).toBeVisible();
  await expect(page.getByTestId('finish-review')).toBeDisabled();
  await layoutFits(page);

  await page.getByRole('radio', { name: 'Compliance' }).click();
  await expect(page.getByRole('radio', { name: 'Compliance' })).toBeChecked();
  await page.getByRole('radio', { name: 'Head of procurement' }).click();
  await expect(page.getByRole('radio', { name: 'Head of procurement' })).toBeChecked();
  await page.getByRole('radio', { name: 'Buyer' }).click();
  await expect(page.getByRole('radio', { name: 'Buyer' })).toBeChecked();

  const terms = page.locator('[data-testid="review-row"][data-field="paymentTermsDays"]').first();
  await terms.getByTestId('approve-change').click();
  await expect(terms.getByTestId('old-value')).toHaveClass(/review-strike/);
  await expect(terms.getByTestId('value-flash')).toBeAttached();
  await expect(terms.getByTestId('approval-progress')).toHaveCount(0);

  const iban = page.locator('[data-testid="review-row"][data-field="iban"]').first();
  await iban.getByTestId('approve-change').scrollIntoViewIfNeeded();
  await iban.getByTestId('approve-change').click();
  const progress = iban.getByTestId('approval-progress');
  await expect(progress).toHaveAttribute('data-done', '1');
  await expect(progress).toHaveAttribute('data-need', '2');
  await expect(page.getByTestId('finish-review')).toBeDisabled();
  await page.getByTestId('finish-review').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('finish-review')).toBeVisible();
});

test('review fits a tablet width', async ({ page }) => {
  await openReview(page, 768, 1024);
  await expect(page.getByTestId('role-switcher')).toBeVisible();
  await expect(page.getByTestId('finish-review')).toBeDisabled();
  await layoutFits(page);
});
