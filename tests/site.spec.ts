import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { watch } from './watch.ts';

const widths = [320, 390, 640, 820, 1024, 1440]; // 640 is also 1280 at 200% zoom

const settled = (page: Page) => page.waitForSelector('#figure.on', { timeout: 20_000 });
const top = (page: Page, q: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().top, q);

for (const width of widths)
  test(`every page at ${width}px: accessible, no overflow, no errors`, async ({ browser }, info) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    const errors = watch(page);
    const routes = ['/', '/writeups/', '/certs/', '/404.html', ...(info.project.name === 'full' ? ['/writeups/fixture-1/', '/writeups/fixture-4/'] : [])];
    for (const route of routes) {
      await page.goto(route, { waitUntil: 'load' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 120)} ${v.nodes[0]!.failureSummary?.slice(0, 200)}`), route).toEqual([]);
      const wide = await page.evaluate(() => [...document.querySelectorAll('main *, header *')].filter((e) => !e.closest('pre, .scroll, .art') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.outerHTML.slice(0, 80)));
      expect.soft(wide, `${route} overflow`).toEqual([]);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
    }
    expect(errors).toEqual([]);
    await context.close();
  });

test('opening: characters gather, then he takes over, once per visit', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('#fx')!).display), { timeout: 15_000 }).toBe('block');
  await expect(page.locator('#figure')).not.toHaveClass(/on/);
  await settled(page);
  await page.reload();
  await settled(page);
  expect(errors).toEqual([]);
});

test('covers are dim until the characters land, then fully lit', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  const covers = page.locator('.card canvas').or(page.locator('.seal canvas')).first();
  const light = () => covers.evaluate((e) => +getComputedStyle(e).opacity);
  await expect.poll(light).toBeLessThan(0.2);
  await covers.evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' }));
  await expect.poll(light).toBe(1);
});

test('one button stops everything, and stays stopped on the next page', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  const button = page.locator('.motion');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(300);
  const shot = () => page.screenshot({ clip: { x: 0, y: 80, width: 1200, height: 600 } });
  await page.mouse.move(5, 5);
  const before = await shot();
  await page.waitForTimeout(500);
  expect((await shot()).equals(before)).toBe(true);
  await page.goto('/certs/');
  await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible();
  await page.getByRole('button', { name: 'Play motion' }).click();
  const moving = await shot();
  await page.waitForTimeout(500);
  expect((await shot()).equals(moving)).toBe(false);
});

test('click him and he vanishes, then comes back', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  const box = (await page.locator('.art').boundingBox())!;
  const clip = { x: box.x + box.width * 0.3, y: box.y + 120, width: box.width * 0.35, height: 300 };
  const light = async () => (await sharp(await page.screenshot({ clip })).greyscale().stats()).channels[0]!.mean;
  const before = await light();
  await page.locator('#figure').click();
  await expect.poll(light, { intervals: [100] }).toBeLessThan(before * 0.6);
  await expect.poll(light, { timeout: 8000 }).toBeGreaterThan(before * 0.85);
});

test('reduced motion: nothing moves and nothing is hidden', async ({ browser }, info) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await page.goto('/');
  await settled(page);
  await expect(page.locator('.motion')).toBeHidden();
  const before = await page.screenshot();
  await page.waitForTimeout(500);
  expect((await page.screenshot()).equals(before)).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll('.card canvas, .seal canvas')].every((e) => +getComputedStyle(e).opacity === 1))).toBe(true);
  await context.close();
});

test('header follows the page and jumps to sections', async ({ page }) => {
  await page.goto('/');
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.getByRole('link', { name: 'Certificates' }).click();
  await expect.poll(() => top(page, '#certificates')).toBeLessThan(120);
  await expect(menu.getByRole('link', { name: 'Certificates' })).toHaveAttribute('aria-current', 'true');
  await page.goto('/certs/');
  await menu.getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveURL(/\/#about$/);
  await expect.poll(() => top(page, '#about')).toBeLessThan(500);
});

test('search opens, finds, and closes', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const box = page.getByRole('textbox', { name: 'Search the site' });
  await expect(box).toBeHidden();
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(box).toBeFocused();
  await box.fill('fortinet');
  await expect(page.locator('#find li')).toHaveCount(3);
  await box.fill('zzzz');
  await expect(page.locator('#find p')).toContainText('Nothing found');
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await page.keyboard.press('/');
  await expect(box).toBeFocused();
  await box.fill('ccdl1');
  await expect(page.locator('#find li')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/certs\/#ccdl1$/);
  expect(errors).toEqual([]);
});

test('phone menu', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await page.goto('/certs/');
  const link = page.locator('#menu').getByRole('link', { name: 'Writeups' });
  await expect(link).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('link', { name: 'Download CV' })).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/#writeups$/);
  await context.close();
});

test('links go where they should, and the CV downloads', async ({ page }) => {
  await page.goto('/');
  for (const [name, href] of [['LinkedIn', 'https://www.linkedin.com/in/bilal-yousef-370021332'], ['GitHub', 'https://github.com/bilal-yousef'], ['Discord', 'https://discord.com/users/1154728854955491378'], ['Get in touch', 'mailto:belalyousef65@gmail.com']] as const)
    await expect(page.locator('.hero').getByRole('link', { name })).toHaveAttribute('href', href);
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download CV' }).click();
  expect((await download).suggestedFilename()).toBe('Bilal-Yousef-CV.pdf');
  await page.locator('.certs a').first().click();
  await expect(page).toHaveURL(/\/certs\/#ccdl1$/);
  await expect(page.locator('.proof')).toHaveCount(6);
  await expect(page.getByRole('link', { name: /on Credly/ })).toHaveCount(1);
});

test('works without JavaScript', async ({ browser }, info) => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 800 }, baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('#menu').getByRole('link', { name: 'Certificates' })).toBeVisible();
    await expect(page.locator('.certs a')).toHaveCount(6);
    await context.close();
  }
});

test('loads without layout jumps, and stays light on a slow phone', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto('/');
  await settled(page);
  const shift = await page.evaluate(() => new Promise<number>((done) => {
    let sum = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (sum += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
    setTimeout(() => done(sum), 500);
  }));
  expect(shift).toBeLessThan(0.02);
  await context.close();
});

test('keyboard: skip link first, visible focus on every stop', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  const missing: string[] = [];
  let stops = 1;
  for (; stops < 60; stops++) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement, s = getComputedStyle(e);
      return e === document.body ? null : { html: e.outerHTML.slice(0, 80), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 };
    });
    if (!state) break;
    if (!state.ring) missing.push(state.html);
  }
  expect(missing).toEqual([]);
  expect(stops).toBeGreaterThan(15);
});
