import { expect, test } from '@playwright/test';

test('writeups: one list, no filters, drafts hidden', async ({ page }) => {
  await page.goto('/writeups/');
  await expect(page.locator('.row')).toHaveCount(12);
  await expect(page.getByText('FIXTUREDRAFT')).toHaveCount(0);
  await expect(page.locator('.row .tile img')).toHaveCount(2);
  expect((await page.request.get('/writeups/fixture-draft/')).status()).toBe(404);
});

test('list and grid, remembered after reload', async ({ page }) => {
  await page.goto('/writeups/');
  await page.getByRole('button', { name: 'Grid view' }).click();
  await expect(page.locator('[data-list]')).toHaveClass(/grid/);
  await page.reload();
  await expect(page.locator('[data-list]')).toHaveClass(/grid/);
  await expect(page.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');
});

test('home shows the newest writeups and reports', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#writeups .row')).toHaveCount(6);
  await expect(page.locator('.report')).toHaveCount(2);
});

test('article: code labels, highlights, copy, techniques, contents list', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:4402', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto('/reports/fixture-2/');
  await expect(page.locator('.code header').first()).toContainText('loader.yar');
  await expect(page.locator('.hl')).toHaveCount(2);
  await page.getByRole('button', { name: 'Copy', exact: true }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('rule Loader');
  await expect(page.getByRole('link', { name: 'T1547.001' })).toHaveAttribute('href', 'https://attack.mitre.org/techniques/T1547/001/');
  await expect(page.locator('.tlp')).toHaveText('TLP:CLEAR');
  const toc = page.locator('aside.toc');
  await toc.getByRole('link', { name: 'Techniques' }).click();
  await expect(page).toHaveURL(/#techniques$/);
  await context.close();
});

test('search finds a writeup by technique number', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('/');
  await page.getByRole('searchbox').fill('t1547.001');
  await expect(page.locator('.search p')).toHaveText('16 results');
});
