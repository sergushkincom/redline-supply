import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

async function pastRightEdge(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((nodes) => {
    const width = document.documentElement.clientWidth;
    return nodes.filter((node) => node.getBoundingClientRect().right > width + 1).map((node) => (node.textContent ?? '').slice(0, 40));
  });
}

test('the report list sits above the report on a phone', async ({ page }) => {
  await page.goto('/reports/cbam');
  const list = page.getByTestId('report-list');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(list.getByRole('link')).toHaveCount(5);
  const listBox = (await list.boundingBox())!;
  const headingBox = (await heading.boundingBox())!;
  expect(listBox.y + listBox.height).toBeLessThanOrEqual(headingBox.y);
  expect(await pastRightEdge(page, '#content h1 ~ *, #content button, [data-testid="report-list"] a')).toEqual([]);

  await list.getByRole('link', { name: 'REACH' }).click();
  await expect(page).toHaveURL(/\/reports\/reach/);
  await expect(list.getByRole('link', { name: 'REACH' })).toHaveAttribute('aria-current', 'page');
});

test('suppliers are cards on a phone, with selection, sorting and pages', async ({ page }) => {
  await page.goto('/suppliers');
  const cards = page.getByTestId('grid-card');
  await expect(cards).toHaveCount(20);
  await expect(page.getByRole('table')).toHaveCount(0);
  expect(await pastRightEdge(page, '[data-testid="grid-cards"] *')).toEqual([]);

  await cards.first().getByRole('checkbox').check();
  await expect(cards.first().getByRole('checkbox')).toBeChecked();

  const names = () => cards.getByRole('link').allTextContents();
  await page.getByTestId('grid-cards').getByRole('combobox').selectOption('name');
  const ascending = await names();
  expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b)));

  await page.getByTestId('grid-cards').getByRole('button').first().click();
  expect(await names()).not.toEqual(ascending);
});

test('suppliers stay a table on a desktop, with the pages in view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/suppliers');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByTestId('grid-cards')).toBeHidden();
  const next = (await page.locator('#content button').last().boundingBox())!;
  expect(next.y + next.height).toBeLessThanOrEqual(900);
});
