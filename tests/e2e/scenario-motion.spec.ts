import { expect, test, type Page } from '@playwright/test';

async function openScenarios(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto('/requests/cmp_reach/responses');
  await page.getByTestId('view-scenarios').click();
  await expect(page.getByTestId('scenario-row').first()).toBeVisible();
}

test('quantity counts the total and slides rows, badge riding the cheapest', async ({ page }) => {
  await openScenarios(page);

  const motion = await page.evaluate(async () => {
    const rows = () => [...document.querySelectorAll<HTMLElement>('[data-testid="scenario-row"]')];
    const translateY = (transform: string) => {
      if (transform === 'none') return 0;
      const match = transform.match(/matrix\(([^)]+)\)/);
      if (!match?.[1]) return null;
      const parts = match[1].split(',').map((part) => Number(part.trim()));
      return parts.length === 6 ? parts[5] : null;
    };
    const read = (flipId: string) => {
      const row = document.querySelector<HTMLElement>(`[data-flip-id="${flipId}"]`);
      const total = row?.querySelector<HTMLElement>('[data-testid="supplier-total"]');
      const badge = document.querySelector('[data-testid="best-price-badge"]');
      const badgeRow = badge?.closest<HTMLElement>('[data-testid="scenario-row"]');
      return {
        order: rows().map((item) => item.dataset.flipId),
        transform: row ? getComputedStyle(row).transform : 'missing',
        y: row ? translateY(getComputedStyle(row).transform) : null,
        shown: total ? Number(total.dataset.shown) : null,
        cents: total ? Number(total.dataset.cents) : null,
        index: rows().findIndex((item) => item.dataset.flipId === flipId),
        badgeRow: badgeRow?.dataset.flipId ?? null,
        badgeY: badgeRow ? translateY(getComputedStyle(badgeRow).transform) : null,
        best: rows().find((item) => item.dataset.best === 'true')?.dataset.flipId ?? null,
      };
    };

    const leader = rows()[0];
    if (!leader) return { ok: false as const, reason: 'no rows' };
    const line = [...leader.querySelectorAll<HTMLElement>('[data-testid="scenario-line"]')]
      .filter((item) => Number(item.dataset.unitCents) > 0)
      .sort((a, b) => Number(b.dataset.unitCents) - Number(a.dataset.unitCents))[0];
    if (!line?.dataset.articleId) return { ok: false as const, reason: 'no line' };
    const input = document.querySelector<HTMLInputElement>(`[data-testid="scenario-qty"][data-article-id="${line.dataset.articleId}"]`);
    if (!input) return { ok: false as const, reason: 'no input' };
    const unit = Number(line.dataset.unitCents);
    const qty = Number(input.value);
    const beforeTotal = Number(leader.dataset.cents);
    const rest = beforeTotal - unit * qty;
    const maxOther = Math.max(...rows().slice(1).map((item) => Number(item.dataset.cents)));
    const needed = Math.floor((maxOther - rest) / unit) + 80;
    const flipId = leader.dataset.flipId ?? '';
    const before = read(flipId);

    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setValue?.call(input, String(needed));
    input.dispatchEvent(new Event('input', { bubbles: true }));

    const started = performance.now();
    let early = read(flipId);
    while (performance.now() - started < 280) {
      early = read(flipId);
      if (early.transform !== 'none' && early.transform !== 'missing' && early.y !== 0) break;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    await new Promise((resolve) => setTimeout(resolve, 160));
    const mid = read(flipId);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const end = read(flipId);
    return { ok: true as const, before, early, mid, end, needed };
  });

  expect(motion.ok).toBe(true);
  if (!motion.ok) return;
  expect(motion.early.y).not.toBeNull();
  expect(Math.abs(motion.early.y ?? 0)).toBeGreaterThan(8);
  expect(Math.abs(motion.mid.y ?? 0)).toBeLessThan(Math.abs(motion.early.y ?? 0) - 1);
  expect(motion.early.cents).toBeGreaterThan(motion.before.cents!);
  expect(motion.mid.shown).toBeGreaterThan(motion.before.shown!);
  expect(motion.mid.shown!).toBeLessThan(motion.mid.cents!);
  expect(motion.end.shown).toBeGreaterThan(motion.mid.shown!);
  expect(motion.early.badgeRow).toBe(motion.early.best);
  expect(motion.early.badgeRow).not.toBe(motion.before.best);
  expect(Math.abs(motion.early.badgeY ?? 0)).toBeGreaterThan(4);
  expect(motion.end.index).toBeGreaterThan(motion.before.index);
  expect(motion.end.best).not.toBe(motion.before.best);
  expect(motion.end.y === 0 || motion.end.transform === 'none').toBe(true);
  expect(motion.end.shown).toBe(motion.end.cents);
  expect(motion.end.badgeRow).toBe(motion.end.best);

  await expect(page.locator('[data-testid="scenario-row"][data-best="true"]').first().getByTestId('best-price-badge')).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('settles the new total and order without sliding', async ({ page }) => {
    await openScenarios(page);
    const settled = await page.evaluate(async () => {
      const rows = () => [...document.querySelectorAll<HTMLElement>('[data-testid="scenario-row"]')];
      const leader = rows()[0];
      const line = [...(leader?.querySelectorAll<HTMLElement>('[data-testid="scenario-line"]') ?? [])].find((item) => Number(item.dataset.unitCents) > 0);
      const input = document.querySelector<HTMLInputElement>(`[data-testid="scenario-qty"][data-article-id="${line?.dataset.articleId}"]`);
      if (!leader || !line || !input) return null;
      const unit = Number(line.dataset.unitCents);
      const qty = Number(input.value);
      const beforeTotal = Number(leader.dataset.cents);
      const rest = beforeTotal - unit * qty;
      const maxOther = Math.max(...rows().slice(1).map((item) => Number(item.dataset.cents)));
      const needed = Math.floor((maxOther - rest) / unit) + 80;
      const flipId = leader.dataset.flipId ?? '';
      const beforeIndex = rows().findIndex((item) => item.dataset.flipId === flipId);
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setValue?.call(input, String(needed));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const row = document.querySelector<HTMLElement>(`[data-flip-id="${flipId}"]`);
      const total = row?.querySelector<HTMLElement>('[data-testid="supplier-total"]');
      const badge = document.querySelector('[data-testid="best-price-badge"]');
      return {
        transform: row ? getComputedStyle(row).transform : 'missing',
        shown: total ? Number(total.dataset.shown) : null,
        cents: total ? Number(total.dataset.cents) : null,
        beforeTotal,
        index: rows().findIndex((item) => item.dataset.flipId === flipId),
        beforeIndex,
        best: rows().find((item) => item.dataset.best === 'true')?.dataset.flipId ?? null,
        flipId,
        badgeOnBest: badge?.closest('[data-testid="scenario-row"]')?.getAttribute('data-best') ?? null,
      };
    });

    expect(settled).not.toBeNull();
    expect(settled?.transform === 'none' || settled?.transform.startsWith('matrix(1, 0, 0, 1, 0')).toBe(true);
    expect(settled?.cents).toBeGreaterThan(settled?.beforeTotal ?? 0);
    expect(settled?.shown).toBe(settled?.cents);
    expect(settled?.index).toBeGreaterThan(settled?.beforeIndex ?? 0);
    expect(settled?.best).not.toBe(settled?.flipId);
    expect(settled?.badgeOnBest).toBe('true');
  });
});
