import { expect, test } from '@playwright/test';
import { watch } from './watch.ts';

const article = '/writeups/fixture-1/';

test('home: newest six writeups, competitions, drafts hidden', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.card')).toHaveCount(6);
  await expect(page.locator('.card img')).toHaveCount(1);
  await expect(page.locator('.res li')).toHaveCount(2);
  await expect(page.locator('#menu').getByRole('link', { name: 'Competitions' })).toBeVisible();
  await page.getByRole('link', { name: 'All 8 writeups' }).click();
  await expect(page.locator('.card')).toHaveCount(8);
  await expect(page.getByText('FIXTUREDRAFT')).toHaveCount(0);
  expect((await page.request.get('/writeups/fixture-draft/')).status()).toBe(404);
});

test('the clock runs through the attack while scrolling', async ({ page }) => {
  const errors = watch(page);
  await page.goto(article);
  const clock = page.locator('.clock'), here = page.locator('.rail a[aria-current]');
  await expect(clock).toHaveText('10:24:07');
  await expect(page.locator('.rail li')).toHaveCount(5);
  await page.locator('.rail').getByRole('link', { name: /A service is installed/ }).click();
  await expect(here).toContainText('A service is installed');
  await expect(clock).toHaveText(/^1\d:/);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await expect(clock).toHaveText('00:10:20');
  await expect(page.locator('.rail li.past')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('a case without times gets a plain contents list instead', async ({ page }) => {
  await page.goto('/writeups/fixture-4/');
  await expect(page.locator('.clock')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'On this page' }).getByRole('link')).toHaveText(['What happened', 'Detection']);
});

test('evidence: labels, highlights, copy, and pasted code never runs', async ({ browser }, info) => {
  const context = await browser.newContext({ baseURL: info.project.use.baseURL, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.goto(article);
  const first = page.locator('.ev').first();
  await expect(first.locator('figcaption')).toContainText('invoice.docm, Zone.Identifier stream');
  await expect(first.locator('mark')).toHaveText('ZoneId=3');
  await expect(page.locator('.hl')).toHaveCount(2);
  await first.getByRole('button', { name: 'Copy' }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r', '')).toBe('[ZoneTransfer]\nZoneId=3');
  await expect(page.locator('.text')).toContainText("<script>document.title = 'FIXTURE broke out'</script>");
  await expect(page).not.toHaveTitle(/broke out/);
  await expect(page.getByRole('link', { name: 'T1059.001' })).toHaveAttribute('href', 'https://attack.mitre.org/techniques/T1059/001/');
  await context.close();
});

test('on a phone: evidence is readable and the timeline becomes a bar', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await page.goto(article);
  const lines = page.locator('.ev .line');
  for (const line of await lines.all()) if ((await line.textContent())?.trim()) await expect(line).toBeVisible();
  expect(await lines.count()).toBeGreaterThan(4);
  await expect(page.locator('.rail .line')).toBeHidden();
  await expect(page.locator('.clock')).toBeVisible();
  await context.close();
});

test('screenshots enlarge, zoom, move and close', async ({ page }) => {
  await page.goto(article);
  const box = page.locator('#zoom'), pan = page.locator('.pan'), open = page.getByRole('button', { name: 'Enlarge: Process tree on WS-07' });
  await open.scrollIntoViewIfNeeded();
  await open.click();
  await expect(box).toBeVisible();
  await expect(box.locator('.zbar p')).toHaveText('Process tree on WS-071 of 2');
  await page.keyboard.press('ArrowRight');
  await expect(box.locator('.zbar p')).toHaveText('Forwarded copy on the log server2 of 2');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(pan).toHaveClass(/big/);
  const at = () => pan.evaluate((e) => e.scrollLeft);
  const before = await at();
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(600, 420, { steps: 4 });
  await page.mouse.up();
  expect(await at()).toBeGreaterThan(before);
  await expect(pan).toHaveClass(/big/);
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(page.getByRole('button', { name: 'Enlarge: Forwarded copy on the log server' })).toBeFocused();
});

test('back from a writeup returns to the same place', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.card').nth(4);
  await card.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await card.click();
  await expect(page).toHaveURL(/\/writeups\/fixture-/);
  await page.goBack();
  await expect(page.locator('.card')).toHaveCount(6);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before - 80);
});

test('search finds a writeup by technique and a competition by name', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('/');
  const box = page.getByRole('textbox', { name: 'Search the site' });
  await box.fill('t1059.001');
  await expect(page.locator('#find li')).toHaveCount(1);
  await box.fill('4th');
  await expect(page.locator('#find li')).toHaveText(['FIXTURE event oneCompetition']);
});
