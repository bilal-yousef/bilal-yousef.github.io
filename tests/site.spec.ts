import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const widths = [320, 375, 640, 768, 1280]; // 640 is also 1280 at 200% zoom

/** Collects console errors, blocked resources and failed requests. */
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
  return errors;
};
const routes = (project: string) => [
  '/', '/writeups/', '/reports/', '/certs/', '/404.html',
  ...(project === 'full' ? ['/writeups/fixture-1/', '/writeups/fixture-2/', '/reports/fixture-2/'] : []),
];

for (const width of widths)
  test(`every page at ${width}px: accessible, no overflow, no errors`, async ({ browser }, info) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    const errors = watch(page);
    for (const route of routes(info.project.name)) {
      await page.goto(route, { waitUntil: 'load' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 120)} ${v.nodes[0]!.failureSummary?.slice(0, 200)}`), route).toEqual([]);
      const wide = await page.evaluate(() => [...document.querySelectorAll('main *, header *, footer *')].filter((e) => !e.closest('pre, .scroll, .hidden-text') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.outerHTML.slice(0, 80)));
      expect.soft(wide, `${route} overflow`).toEqual([]);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);
    }
    expect(errors).toEqual([]);
    await context.close();
  });

test('search opens from the icon, finds, and closes', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const box = page.getByRole('searchbox');
  await expect(box).toBeHidden();
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(box).toBeFocused();
  await box.fill('fortinet');
  await expect(page.locator('.search li')).toHaveCount(3);
  await box.fill('zzzz');
  await expect(page.locator('.search p')).toContainText('Nothing found');
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(page.getByRole('button', { name: 'Search' })).toBeFocused();
  await page.keyboard.press('/');
  await expect(box).toBeFocused();
  await box.fill('ccdl1');
  await page.locator('.search li a').click();
  await expect(page).toHaveURL(/\/certs\/#ccdl1$/);
  expect(errors).toEqual([]);
});

test('phone menu', async ({ page }) => {
  await page.goto('/certs/');
  await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/certs/');
  const link = page.locator('#menu').getByRole('link', { name: 'Writeups' });
  await expect(link).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await link.click();
  await expect(page).toHaveURL(/\/writeups\/$/);
});

test('opening animation runs all phases, and one button stops every loop', async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto('/');
  const canvas = page.locator('.hero canvas');
  const phases = await page.evaluate(async () => {
    const c = document.querySelector<HTMLElement>('.hero canvas')!;
    const seen = new Set<string>();
    const end = performance.now() + 22_000;
    while (performance.now() < end && seen.size < 6) {
      seen.add(c.dataset.phase!);
      await new Promise((r) => setTimeout(r, 100));
    }
    return [...seen].sort();
  });
  expect(phases).toEqual(['flat', 'hold', 'in', 'out', 'read', 'sweep']);
  await page.getByRole('button', { name: 'Pause animation' }).click();
  const shot = () => page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.toDataURL()).join().length + [...document.querySelectorAll('canvas')].map((c) => c.toDataURL()).join().slice(0, 9e5));
  const before = await shot();
  await page.waitForTimeout(400);
  expect(await shot()).toBe(before);
  await expect(page.locator('.mist i').first()).toHaveCSS('animation-play-state', 'paused');
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Play animation' }).click();
  await page.waitForTimeout(400);
  expect(await shot()).not.toBe(before);
});

test('opening stops off screen and stays light on a slow phone', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await page.goto('/');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(800);
  const long = await page.evaluate(() => new Promise<number>((done) => {
    let n = 0;
    new PerformanceObserver((l) => (n += l.getEntries().length)).observe({ type: 'longtask' });
    setTimeout(() => done(n), 6000);
  }));
  expect(long).toBeLessThanOrEqual(1);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const hero = () => page.evaluate(() => document.querySelector<HTMLCanvasElement>('.hero canvas')!.toDataURL());
  const before = await hero();
  await page.waitForTimeout(400);
  expect(await hero()).toBe(before);
  await context.close();
});

test('reduced motion shows the finished timeline and nothing moves', async ({ browser }, info) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.hero canvas')).toHaveAttribute('data-phase', 'read');
  await expect(page.getByRole('button', { name: 'Play animation' })).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await context.close();
});

test('works without JavaScript', async ({ browser }, info) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.cert')).toHaveCount(6);
  await expect(page.locator('.pause')).toBeHidden();
  await context.close();
});

test('contact form writes an email; links go where they should', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Subject').fill('Hello & hi');
  await page.getByRole('textbox', { name: 'Message' }).fill('Line one\nLine two');
  let target = '';
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  cdp.on('Page.frameRequestedNavigation', (e) => (target = e.url));
  await page.getByRole('button', { name: 'Write email' }).click();
  await expect(page.locator('form [role=status]')).toContainText('belalyousef65@gmail.com');
  await expect.poll(() => target).toMatch(/^mailto:belalyousef65@gmail\.com\?subject=Hello%20%26%20hi&body=Line%20one%0A?/);
  await expect(page.locator('#contact').getByRole('link', { name: 'Message me on Discord' })).toHaveAttribute('href', 'https://discord.com/users/1154728854955491378');
  await expect(page.locator('.cert .credly')).toHaveCount(1);
});

test('loads fast without layout jumps', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const shift = await page.evaluate(() => new Promise<number>((done) => {
    let sum = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (sum += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true });
    setTimeout(() => done(sum), 500);
  }));
  expect(shift).toBeLessThan(0.02);
});

test('keyboard: skip link first, visible focus on every stop', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  const total = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a[href], button, input, textarea')].filter((e) => e.checkVisibility({ visibilityProperty: true })).length);
  const missing: string[] = [];
  let stops = 1;
  for (; stops < total + 5; stops++) {
    await page.keyboard.press('Tab');
    const state = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      const s = getComputedStyle(e);
      return e === document.body ? null : { html: e.outerHTML.slice(0, 80), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 };
    });
    if (!state) break;
    if (!state.ring) missing.push(state.html);
  }
  expect(missing).toEqual([]);
  expect(stops).toBeGreaterThan(20);
});
