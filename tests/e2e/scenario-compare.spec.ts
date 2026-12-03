import { expect, test, type Page } from '@playwright/test';

async function resetAndOpen(page: Page, path: string) {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto(path);
}

function hero(page: Page, metric: string, side: 'a' | 'b') {
  return page.getByTestId('compare-metrics').locator(`[data-testid="compare-value"][data-metric="${metric}"][data-side="${side}"]`);
}

test('opens from the quantity screen and from the url', async ({ page }) => {
  await resetAndOpen(page, '/requests/cmp_reach/responses');
  await page.getByTestId('view-compare').click();
  await expect(page).toHaveURL(/compare=base,volume/);
  await expect(page.getByTestId('view-compare')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('view-scenarios').click();
  await expect(page).not.toHaveURL(/compare=/);
  await expect(page.getByTestId('scenario-qty').first()).toBeVisible();
  await page.getByTestId('open-compare').click();
  await expect(page).toHaveURL(/compare=base,volume/);
  await expect(page.getByTestId('scenario-compare')).toBeVisible();

  await page.goto('/requests/cmp_reach/responses?compare=pilot,volume');
  await expect(page.getByTestId('compare-left')).toHaveValue('pilot');
  await expect(page.getByTestId('compare-right')).toHaveValue('volume');
  await expect(hero(page, 'unitPrice', 'b')).toHaveAttribute('data-tone', 'ready');
  await expect(hero(page, 'unitPrice', 'a')).toHaveAttribute('data-tone', 'bad');
  await expect(hero(page, 'leadTime', 'a')).toHaveAttribute('data-tone', 'ready');
  await expect(hero(page, 'leadTime', 'b')).toHaveAttribute('data-tone', 'bad');
  await expect(hero(page, 'totalCost', 'a')).toHaveAttribute('data-tone', 'ready');
  await expect(hero(page, 'totalCost', 'b')).toHaveAttribute('data-tone', 'bad');
  await expect(hero(page, 'quantity', 'a')).toHaveAttribute('data-tone', 'neutral');
  await expect(hero(page, 'quantity', 'b')).toHaveAttribute('data-tone', 'neutral');
  await expect(page.getByTestId('compare-metrics').locator('[data-testid="compare-delta"][data-metric="unitPrice"]')).toHaveAttribute('data-tone', 'ready');

  const riskA = Number(await hero(page, 'risk', 'a').getAttribute('data-target'));
  const riskB = Number(await hero(page, 'risk', 'b').getAttribute('data-target'));
  if (riskA !== riskB) {
    await expect(hero(page, 'risk', riskA < riskB ? 'a' : 'b')).toHaveAttribute('data-tone', 'ready');
    await expect(hero(page, 'risk', riskA < riskB ? 'b' : 'a')).toHaveAttribute('data-tone', 'bad');
  }

  await page.getByTestId('compare-supplier').focus();
  await expect(page.getByTestId('compare-supplier')).toBeFocused();
  await page.getByTestId('compare-right').focus();
  await expect(page.getByTestId('compare-right')).toBeFocused();
  await page.getByTestId('compare-formula').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('compare-formula-body')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('compare-formula-body')).toBeHidden();
});

test('counts the figures when the scenario changes', async ({ page }) => {
  await resetAndOpen(page, '/requests/cmp_reach/responses?compare=pilot,volume');
  await expect(hero(page, 'totalCost', 'b')).toBeVisible();

  const motion = await page.evaluate(async () => {
    const read = () => {
      const wrap = document.querySelector<HTMLElement>(
        '[data-testid="compare-metrics"] [data-testid="compare-value"][data-metric="totalCost"][data-side="b"]',
      );
      const shown = wrap?.querySelector<HTMLElement>('[data-shown]');
      return {
        target: wrap ? Number(wrap.dataset.target) : null,
        shown: shown ? Number(shown.dataset.shown) : null,
      };
    };
    const before = read();
    const select = document.querySelector<HTMLSelectElement>('[data-testid="compare-right"]');
    if (!select) return { ok: false as const, reason: 'no select' };
    const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    setValue?.call(select, 'pilot');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const started = performance.now();
    const shown: number[] = [];
    while (performance.now() - started < 500) {
      const current = read();
      if (current.shown !== null) shown.push(current.shown);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
    const end = read();
    return { ok: true as const, before, shown, end };
  });

  expect(motion.ok).toBe(true);
  if (!motion.ok) return;
  expect(motion.before.shown).toBe(motion.before.target);
  expect(motion.end.target).toBeLessThan(motion.before.target ?? 0);
  expect(motion.end.shown).toBe(motion.end.target);
  expect(motion.shown.some((value) => value < (motion.before.shown ?? 0) && value > (motion.end.target ?? 0))).toBe(true);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('shows the final figures without counting', async ({ page }) => {
    await resetAndOpen(page, '/requests/cmp_reach/responses?compare=pilot,volume');
    await expect(hero(page, 'totalCost', 'b')).toBeVisible();
    const settled = await page.evaluate(async () => {
      const read = () => {
        const wrap = document.querySelector<HTMLElement>(
          '[data-testid="compare-metrics"] [data-testid="compare-value"][data-metric="totalCost"][data-side="b"]',
        );
        const shown = wrap?.querySelector<HTMLElement>('[data-shown]');
        return {
          target: wrap ? Number(wrap.dataset.target) : null,
          shown: shown ? Number(shown.dataset.shown) : null,
        };
      };
      const before = read();
      const select = document.querySelector<HTMLSelectElement>('[data-testid="compare-right"]');
      const setValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setValue?.call(select, 'pilot');
      select?.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return { before, after: read() };
    });
    expect(settled.after.target).toBeLessThan(settled.before.target ?? 0);
    expect(settled.after.shown).toBe(settled.after.target);
  });
});
