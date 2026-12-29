import { expect, test } from '@playwright/test';

// The site is a static export. A request sent in the demo gets an id that only
// exists in this browser, so its pages are drawn from the address after load.
test('a request sent in the demo opens on its own address', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('redline-supply'));
  await page.goto('/requests?compose=1');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Send request' }).click();

  await page.waitForURL(/\/requests\/cmp_[a-z0-9]+$/);
  const url = new URL(page.url());
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('That page is not in this demo.')).toHaveCount(0);

  await page.goto(`${url.pathname}/responses`);
  await expect(page.getByRole('tab', { name: /Responses/ })).toBeVisible();

  await page.goto(`${url.pathname}/review`);
  await expect(page.getByTestId('finish-review')).toBeVisible();
});

test('an address outside the demo still says so', async ({ page }) => {
  await page.goto('/nowhere');
  await expect(page.getByText('That page is not in this demo.')).toBeVisible();
  await page.goto('/requests/cmp_missing/extra');
  await expect(page.getByText('That page is not in this demo.')).toBeVisible();
});

test('every regulation in the report list opens its report', async ({ page }) => {
  for (const name of ['CBAM', 'REACH', 'RoHS', 'EUDR', 'LkSG']) {
    await page.goto('/reports/cbam');
    await page.getByRole('link', { name, exact: true }).last().click();
    await expect(page).toHaveURL(new RegExp(`/reports/${name.toLowerCase()}$`));
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
    await expect(page).toHaveTitle(`${name} coverage · Redline Supply`);
  }
});

test('a report still responds after a row is opened', async ({ page }) => {
  await page.goto('/reports/cbam');
  const group = page.locator('tbody button[aria-expanded]').first();
  await group.click();
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  await group.click();
  await expect(group).toHaveAttribute('aria-expanded', 'false');
});

test('each screen has its own page title', async ({ page }) => {
  const titles: string[] = [];
  for (const path of ['/', '/suppliers', '/articles', '/requests', '/requests/cmp_rohs', '/requests/cmp_rohs/responses', '/requests/cmp_rohs/review', '/suppliers/s01', '/reports/cbam']) {
    await page.goto(path);
    await expect(page).toHaveTitle(/Redline Supply$/);
    titles.push(await page.title());
  }
  expect(new Set(titles).size).toBe(titles.length);
});

test('the tab title follows the language, also after moving on', async ({ page }) => {
  await page.goto('/suppliers');
  await expect(page).toHaveTitle('Suppliers · Redline Supply');
  await page.getByRole('button', { name: 'DE', exact: true }).click();
  await expect(page).toHaveTitle('Lieferanten · Redline Supply');
  await page.getByRole('navigation').getByRole('link', { name: 'Berichte' }).click();
  await expect(page).toHaveTitle('CBAM-Abdeckung · Redline Supply');
  await page.goto('/requests/cmp_rohs/review');
  await expect(page).toHaveTitle(/^Prüfung: .+ · Redline Supply$/);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page).toHaveTitle(/^Review: .+ · Redline Supply$/);
});

test('each screen has one main area and one first-level heading', async ({ page }) => {
  for (const path of ['/', '/suppliers', '/articles', '/requests', '/requests/cmp_rohs', '/requests/cmp_rohs/responses', '/requests/cmp_rohs/review', '/suppliers/s01', '/reports/cbam']) {
    await page.goto(path);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 }), path).toHaveCount(1);
  }
});
