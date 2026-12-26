import { expect, test, type Locator, type Page } from '@playwright/test';

async function openReview(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto('/requests/cmp_rohs/review');
  await expect(page.getByTestId('approve-change').first()).toBeVisible();
}

function row(page: Page, field: string): Locator {
  return page.locator(`[data-testid="review-row"][data-field="${field}"]`).first();
}

test('approve draws the old value and flashes the new one', async ({ page }) => {
  await openReview(page);
  const terms = row(page, 'paymentTermsDays');
  const oldValue = terms.getByTestId('old-value');
  await expect(oldValue).toHaveClass(/review-old/);
  await expect(oldValue).not.toHaveClass(/review-strike/);
  await expect(terms.getByTestId('approval-progress')).toHaveCount(0);

  const motion = await terms.evaluate(async (row) => {
    const button = row.querySelector<HTMLButtonElement>('[data-testid="approve-change"]');
    button?.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const read = () => {
      const old = row.querySelector('[data-testid="old-value"]');
      const flash = row.querySelector('[data-testid="value-flash"]');
      const raw = old ? getComputedStyle(old, '::after').transform : 'none';
      const match = raw.match(/matrix\(([-0-9.]+)/);
      return {
        scale: match ? Number(match[1]) : null,
        opacity: flash ? Number(getComputedStyle(flash).opacity) : null,
      };
    };
    const early = read();
    await new Promise((resolve) => setTimeout(resolve, 160));
    const mid = read();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const end = read();
    return { early, mid, end };
  });

  expect(motion.early.scale).not.toBeNull();
  expect(motion.early.scale!).toBeLessThan(0.95);
  expect(motion.mid.scale!).toBeGreaterThan(motion.early.scale!);
  expect(motion.end.scale!).toBeGreaterThan(0.95);
  expect(motion.mid.opacity).not.toBeNull();
  expect(motion.mid.opacity!).toBeGreaterThan(0.35);
  expect(motion.end.opacity!).toBeLessThan(0.2);
  await expect(terms.getByTestId('approval-progress')).toHaveCount(0);
  await expect(terms).toHaveAttribute('data-motion-tick', '1');
});

test('a sensitive field shows one of two approvals', async ({ page }) => {
  await openReview(page);
  const iban = row(page, 'iban');
  await expect(iban.getByTestId('approval-progress')).toHaveCount(0);

  await iban.getByTestId('approve-change').click();

  const progress = iban.getByTestId('approval-progress');
  await expect(progress).toHaveAttribute('data-done', '1');
  await expect(progress).toHaveAttribute('data-need', '2');
  await expect(progress).toHaveAttribute('aria-valuenow', '1');
  await expect(progress).toHaveAttribute('aria-valuemax', '2');
  await expect(iban.getByTestId('old-value')).toHaveClass(/review-strike/);
  await expect(iban.getByTestId('value-flash')).toBeAttached();

  await page.getByRole('radio', { name: 'Head of procurement' }).click();
  await iban.getByTestId('approve-change').click();
  await expect(progress).toHaveAttribute('data-done', '2');
  await expect(progress).toHaveAttribute('aria-valuenow', '2');
  await expect(iban.getByTestId('proposed-value')).toHaveClass(/bg-ready-bg/);
  await expect(iban).toHaveAttribute('data-motion-tick', '2');
});

function rgb(color: string): [number, number, number] | null {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

test('a supplier group folds without jumping the list', async ({ page }) => {
  await openReview(page);
  const group = page.getByTestId('supplier-group').first();
  const motion = await group.evaluate(async (section) => {
    const body = section.querySelector<HTMLElement>('[data-testid="supplier-body"]');
    const toggle = section.querySelector<HTMLButtonElement>('[data-testid="supplier-toggle"]');
    const next = section.nextElementSibling as HTMLElement | null;
    if (!body || !toggle || !next) return null;
    // Hold the height transition 90 ms in by its own clock. On a busy machine it can
    // start late, so 90 ms after the click may still be the first frame.
    const holdAt90 = async () => {
      for (let frame = 0; frame < 120; frame += 1) {
        const height = body
          .getAnimations()
          .find((animation) => (animation as CSSTransition).transitionProperty === 'height');
        if (height) {
          height.pause();
          height.currentTime = 90;
          return height;
        }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      throw new Error('The supplier body never started a height transition');
    };
    const before = body.getBoundingClientRect().height;
    const beforeNext = next.getBoundingClientRect().top;
    toggle.click();
    const folding = await holdAt90();
    const started = {
      target: body.style.height,
      duration: getComputedStyle(body).transitionDuration,
      open: body.getAttribute('data-open'),
    };
    const mid = {
      height: body.getBoundingClientRect().height,
      next: next.getBoundingClientRect().top,
    };
    folding.play();
    await folding.finished;
    await new Promise((resolve) => setTimeout(resolve, 450));
    const closed = {
      height: body.getBoundingClientRect().height,
      next: next.getBoundingClientRect().top,
      rows: body.querySelectorAll('[data-testid="review-row"]').length,
    };
    toggle.click();
    const unfolding = await holdAt90();
    const reopenTarget = Number.parseFloat(body.style.height);
    const reopening = body.getBoundingClientRect().height;
    unfolding.play();
    await unfolding.finished;
    await new Promise((resolve) => setTimeout(resolve, 450));
    const opened = body.getBoundingClientRect().height;
    return { before, beforeNext, started, mid, closed, reopenTarget, reopening, opened };
  });

  expect(motion).not.toBeNull();
  expect(motion!.before).toBeGreaterThan(160);
  expect(motion!.started.target).toBe('0px');
  expect(motion!.started.duration === '0.38s' || motion!.started.duration === '380ms').toBe(true);
  expect(motion!.started.open).toBe('false');
  expect(motion!.mid.height).toBeLessThan(motion!.before * 0.92);
  expect(motion!.mid.height).toBeGreaterThan(motion!.before * 0.2);
  const shrunk = motion!.before - motion!.mid.height;
  const followed = motion!.beforeNext - motion!.mid.next;
  expect(Math.abs(followed - shrunk)).toBeLessThan(20);
  expect(motion!.closed.height).toBeLessThan(2);
  expect(motion!.closed.rows).toBe(0);
  expect(motion!.beforeNext - motion!.closed.next).toBeGreaterThan(motion!.before * 0.7);
  expect(motion!.reopenTarget).toBeGreaterThan(motion!.before * 0.8);
  expect(motion!.reopening).toBeGreaterThan(8);
  expect(motion!.reopening).toBeLessThan(motion!.before * 0.85);
  expect(motion!.opened).toBeGreaterThan(motion!.before * 0.9);
});

test('approving a field eases the row below instead of jumping it', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await openReview(page);
  const iban = row(page, 'iban');
  const motion = await iban.evaluate(async (item) => {
    const next = item.nextElementSibling as HTMLElement | null;
    const button = item.querySelector<HTMLButtonElement>('[data-testid="approve-change"]');
    if (!next || !button) return null;
    const before = next.getBoundingClientRect().top;
    const beforeHeight = item.getBoundingClientRect().height;
    button.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const earlyTop = next.getBoundingClientRect().top;
    const earlyHeight = item.getBoundingClientRect().height;
    const target = item.style.height;
    await new Promise((resolve) => setTimeout(resolve, 450));
    return {
      field: next.getAttribute('data-field'),
      before,
      beforeHeight,
      earlyTop,
      earlyHeight,
      target,
      endTop: next.getBoundingClientRect().top,
      endHeight: item.getBoundingClientRect().height,
      mark: item.getAttribute('data-row-mark'),
    };
  });

  expect(motion).not.toBeNull();
  expect(motion!.field).toBe('rohsStatus');
  expect(motion!.mark).toBe('approve');
  expect(motion!.target.endsWith('px')).toBe(true);
  const earlyShift = motion!.earlyTop - motion!.before;
  const endShift = motion!.endTop - motion!.before;
  expect(endShift).toBeGreaterThan(8);
  expect(earlyShift).toBeGreaterThan(-2);
  expect(earlyShift).toBeLessThan(endShift * 0.65);
  expect(motion!.endHeight).toBeGreaterThan(motion!.beforeHeight + 8);
  expect(motion!.earlyHeight).toBeLessThan(motion!.beforeHeight + (motion!.endHeight - motion!.beforeHeight) * 0.65);
});

test('approve and reject wash the row, then let it settle', async ({ page }) => {
  await openReview(page);
  const terms = row(page, 'paymentTermsDays');
  const approved = await terms.evaluate(async (item) => {
    item.querySelector<HTMLButtonElement>('[data-testid="approve-change"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 160));
    const mid = getComputedStyle(item).backgroundColor;
    await new Promise((resolve) => setTimeout(resolve, 900));
    const end = getComputedStyle(item).backgroundColor;
    return { mark: item.getAttribute('data-row-mark'), mid, end };
  });
  expect(approved.mark).toBe('approve');
  const mid = rgb(approved.mid);
  const end = rgb(approved.end);
  expect(mid).not.toBeNull();
  expect(mid![1]).toBeGreaterThan(mid![0]);
  expect(end === null || (end[0] === 0 && end[1] === 0 && end[2] === 0)).toBe(true);

  const legal = row(page, 'legalName');
  const rejected = await legal.evaluate(async (item) => {
    item.querySelector<HTMLButtonElement>('[data-testid="reject-change"]')?.click();
    await new Promise((resolve) => setTimeout(resolve, 160));
    return { mark: item.getAttribute('data-row-mark'), mid: getComputedStyle(item).backgroundColor };
  });
  expect(rejected.mark).toBe('reject');
  const wash = rgb(rejected.mid);
  expect(wash).not.toBeNull();
  expect(wash![0]).toBeGreaterThan(wash![1]);
});

test('a supplier shows done only when nothing is left to review', async ({ page }) => {
  await openReview(page);
  const group = page.getByTestId('supplier-group').first();
  await expect(group.getByTestId('supplier-done')).toHaveCount(0);

  await group.getByRole('button', { name: 'Approve all', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Approve all', exact: true }).click();
  await expect(group.getByTestId('supplier-done')).toHaveCount(0);

  await page.getByRole('radio', { name: 'Head of procurement' }).click();
  await group.getByRole('button', { name: 'Approve all', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Approve all', exact: true }).click();
  await expect(group.getByTestId('supplier-done')).toBeVisible();
  await expect(group.getByTestId('supplier-done')).toHaveText(/\S/);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('shows the settled approval immediately', async ({ page }) => {
    await openReview(page);
    const iban = row(page, 'iban');
    await iban.getByTestId('approve-change').click();

    const oldValue = iban.getByTestId('old-value');
    await expect(oldValue).toHaveClass(/review-strike/);
    const strike = await oldValue.evaluate((element) => {
      const style = getComputedStyle(element, '::after');
      return { animationName: style.animationName, transform: style.transform };
    });
    expect(strike.animationName).toBe('none');
    expect(strike.transform === 'none' || strike.transform.startsWith('matrix(1,')).toBe(true);

    const flash = iban.getByTestId('value-flash');
    await expect(flash).toBeAttached();
    await expect.poll(async () => flash.evaluate((element) => getComputedStyle(element).opacity)).toBe('0');

    await expect(iban.getByTestId('approval-fill')).toHaveAttribute('style', /width:\s*50%/);

    const terms = row(page, 'paymentTermsDays');
    await terms.getByTestId('reject-change').click();
    await expect(terms).toHaveAttribute('data-row-mark', 'reject');
    await expect
      .poll(async () => terms.evaluate((item) => getComputedStyle(item).backgroundColor))
      .toMatch(/rgba?\(0,\s*0,\s*0,\s*0\)|transparent/);

    const folded = await page.getByTestId('supplier-group').first().evaluate(async (section) => {
      const body = section.querySelector<HTMLElement>('[data-testid="supplier-body"]');
      const toggle = section.querySelector<HTMLButtonElement>('[data-testid="supplier-toggle"]');
      const next = section.nextElementSibling as HTMLElement | null;
      if (!body || !toggle || !next) return null;
      const beforeNext = next.getBoundingClientRect().top;
      toggle.click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return {
        height: body.getBoundingClientRect().height,
        rows: body.querySelectorAll('[data-testid="review-row"]').length,
        duration: getComputedStyle(body).transitionDuration,
        next: next.getBoundingClientRect().top,
        beforeNext,
      };
    });
    expect(folded).not.toBeNull();
    expect(folded!.height).toBeLessThan(2);
    expect(folded!.rows).toBe(0);
    expect(Number.parseFloat(folded!.duration)).toBeLessThan(0.05);
    expect(folded!.beforeNext - folded!.next).toBeGreaterThan(80);
  });
});
