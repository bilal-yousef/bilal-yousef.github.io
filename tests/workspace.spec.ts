// The writing workspace in a real browser, on a throwaway folder. "Obsidian" is a program that changes the files.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Axe from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const home = mkdtempSync(join(tmpdir(), 'workspace-')), port = 4420;
let server: ChildProcess, at = '';
const errors: string[] = [];
const file = (name: string) => join(home, name), note = (name: string) => readFileSync(file(`${name}.md`), 'utf8').replace(/^---[\s\S]*?\n---\n/, '');

test.use({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
test.beforeAll(async () => {
  const own = port + (test.info().parallelIndex % 20) * 2;
  at = `http://localhost:${own}/`;
  server = spawn(process.execPath, ['workspace/server.mjs'], { env: { ...process.env, WORKSPACE_HOME: home, WORKSPACE_PORT: String(own) } });
  server.stderr?.on('data', (d) => errors.push(String(d)));
  await new Promise<void>((done) => server.stdout?.on('data', (d) => /Drafts:/.test(String(d)) && done()));
});
test.afterAll(async () => {
  const closed = new Promise((done) => server.on('close', done));
  server.kill();
  await closed;
  rmSync(home, { recursive: true, force: true, maxRetries: 5 });
});
test.afterEach(() => expect(errors.splice(0)).toEqual([]));

/** A new note with this text. `¦` is the cursor, and `[[[` `]]]` are the two ends of a selection. */
async function write(page: Page, name: string, text: string) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/409 \(Conflict\)/.test(m.text()) && errors.push(m.text()));
  writeFileSync(file(`${name}.md`), `---\nplatform: Hack The Box\nstatus: active\n---\n`);
  await page.goto(at);
  await page.locator('.item', { hasText: name }).click();
  await expect(page.locator('#title')).toHaveValue(name);
  await set(page, text);
}
const set = (page: Page, text: string) =>
  page.evaluate((text) => {
    const { view } = (window as any).editor, a = text.indexOf('[[['), b = text.indexOf(']]]') - 3, c = text.indexOf('¦');
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text.replace('[[[', '').replace(']]]', '').replace('¦', '') }, selection: a > -1 ? { anchor: a, head: b } : { anchor: c } });
    view.focus();
  }, text);
const text = (page: Page) => page.evaluate(() => (window as any).editor.text as string);
const tool = (page: Page, name: string) => page.locator('.tools').getByRole('button', { name, exact: true }).click();
const saved = (page: Page) => expect(page.locator('#saved')).toHaveText(/^Saved/);
const pane = (page: Page) => page.frameLocator('#pane').locator('.text');

test('every button writes its Markdown, and takes it away again', async ({ page }) => {
  await write(page, 'Buttons', 'a¦');
  for (const [name, mark] of [['Bold', '**'], ['Italic', '*'], ['Strikethrough', '~~'], ['Highlight', '=='], ['Code in a sentence', '`'], ['Private remark, never online', '%%']]) {
    await set(page, 'one [[[two words]]] three');
    await tool(page, name);
    expect(await text(page), name).toBe(`one ${mark}two words${mark} three`);
    await tool(page, name);
    expect(await text(page), name).toBe('one two words three');
  }
  await set(page, 'one **[[[two]]]** three');
  await tool(page, 'Italic');
  expect(await text(page)).toBe('one ***two*** three');
  await tool(page, 'Bold');
  expect(await text(page)).toBe('one *two* three');
  for (const [name, want] of [['List', '- a\n- b'], ['Numbered list', '1. a\n2. b'], ['Task list', '- [ ] a\n- [ ] b'], ['Quote', '> a\n> b']]) {
    await set(page, '[[[a\nb]]]');
    await tool(page, name);
    expect(await text(page), name).toBe(want);
  }
  await set(page, '- a¦');
  await page.keyboard.press('Control+l');
  await page.keyboard.press('Control+l');
  expect(await text(page)).toBe('- [x] a');
  await set(page, 'see [[[this]]]');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('https://a.b');
  expect(await text(page)).toBe('see [this](https://a.b)');
  await set(page, 'fact¦\n');
  await tool(page, 'Footnote');
  await page.keyboard.type('Source.');
  expect(await text(page)).toBe('fact[^1]\n\n[^1]: Source.');
  await set(page, 'x [[[y]]]');
  await page.keyboard.press('Control+b');
  await page.keyboard.press('Control+z');
  expect(await text(page)).toBe('x y');
  await set(page, 'Intro\n¦');
  await tool(page, 'Headings');
  await page.getByRole('button', { name: 'Section' }).click();
  await page.keyboard.type('10:25:41 Go');
  await tool(page, 'Callout box');
  await expect(page.locator('.menu:popover-open')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await tool(page, 'Callout box');
  await page.getByRole('button', { name: 'Warning' }).click();
  await page.keyboard.type('Careful');
  expect(await text(page)).toContain('Intro\n## 10:25:41 Go\n\n> [!warning] Careful\n> Text');
  await saved(page);
  await expect(pane(page).locator('.callout[data-kind=warning] .head')).toHaveText('Careful');
  await expect(pane(page).locator('h2 .time, h2 time, h2').first()).toContainText('10:25:41');
});

test('a table is made, filled, lined up and changed', async ({ page }) => {
  await write(page, 'Tables', 'Before¦');
  await tool(page, 'Table');
  await page.getByRole('button', { name: '2 columns, 2 rows' }).hover();
  await expect(page.locator('.menu:popover-open p')).toHaveText('2 columns, 2 rows');
  await page.getByRole('button', { name: '2 columns, 2 rows' }).click();
  for (const [i, word] of ['Time', 'Source', '10:24', 'Sysmon', '9:10', 'Security log'].entries()) {
    if (i) await page.keyboard.press('Tab');
    await page.keyboard.type(word);
  }
  await page.keyboard.press('Tab');
  await page.keyboard.type('11:00');
  const strip = (name: string) => page.locator('.strip').getByRole('button', { name, exact: true }).click();
  await strip('Right');
  await strip('Sort');
  expect(await text(page)).toBe('Before\n\n|  Time | Source       |\n| ----: | ------------ |\n|  9:10 | Security log |\n| 10:24 | Sysmon       |\n| 11:00 |              |\n');
  await strip('Add column');
  await page.keyboard.type('New');
  await strip('Delete row');
  await strip('Delete column');
  await saved(page);
  await expect(pane(page).locator('td')).toHaveText(['9:10', 'Security log', '10:24', 'Sysmon']);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('After');
  expect(await text(page)).toMatch(/\| 10:24 \| Sysmon {7}\|\n\nAfter$/);
  await expect(page.locator('.strip')).toHaveText(/^\d+ words$/);
  // A table copied from Excel or a website
  await set(page, 'Copied\n\n¦');
  await page.evaluate(() => navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob(['a\tb\n1\t2'], { type: 'text/plain' }), 'text/html': new Blob(['<table><tr><th>a</th><th>b|c</th></tr><tr><td>1</td><td>2</td></tr></table>'], { type: 'text/html' }) })]));
  await page.keyboard.press('Control+v');
  expect(await text(page)).toContain('| a   | b\\|c |\n| --- | ---- |\n| 1   | 2    |');
});

test('code is coloured by its language, here and on the page', async ({ page }) => {
  await write(page, 'Code', '[[[import re\ndef find(a):\n    return re.search("x", a)  # done]]]');
  await tool(page, 'Code block');
  await expect(page.locator('.menu:popover-open .list button').first()).toHaveText(/Python.*Looks like this/);
  await page.keyboard.press('Enter');
  expect(await text(page)).toBe('```python\nimport re\ndef find(a):\n    return re.search("x", a)  # done\n```\n');
  await saved(page);
  const colours = (root: ReturnType<typeof pane>) => root.evaluateAll((all) => [...new Set(all.map((e) => getComputedStyle(e).color))].sort());
  const there = await colours(pane(page).locator('.ev .line span[style]')), here = await colours(page.locator('.cm-code span[style]') as any);
  expect(here.length).toBeGreaterThan(5);
  expect(there).toEqual(expect.arrayContaining(here));
  await expect(pane(page).locator('figcaption')).toContainText('Python');
  // another language, a label, lit words
  await page.locator('.strip').getByRole('button', { name: 'Python' }).click();
  await page.keyboard.type('kql');
  await page.keyboard.press('Enter');
  expect(await text(page)).toMatch(/^```kusto\n/);
  await page.locator('.strip').getByRole('button', { name: 'Label' }).click();
  await page.keyboard.type('Hunting');
  await page.evaluate(() => {
    const { view } = (window as any).editor, a = view.state.doc.toString().indexOf('search');
    view.dispatch({ selection: { anchor: a, head: a + 6 } });
  });
  await page.locator('.strip').getByRole('button', { name: 'Light up' }).click();
  expect(await text(page)).toMatch(/^```kusto title="Hunting" mark="search"\n/);
  await saved(page);
  await expect(pane(page).locator('.ev mark')).toHaveText('search');
  await expect(pane(page).locator('figcaption')).toHaveText(/Hunting\s*KQL/);
  await set(page, '```json\n{"id":12345678901234567890,"a":[1]}¦\n```');
  await page.locator('.strip').getByRole('button', { name: 'Tidy' }).click();
  expect(await text(page)).toBe('```json\n{\n  "id": 12345678901234567890,\n  "a": [\n    1\n  ]\n}\n```');
});

test('typing opens suggestions for commands, languages, notes and pictures', async ({ page }) => {
  writeFileSync(file('Other case.md'), 'x');
  await write(page, 'Typing', '¦');
  const pick = async (typed: string, row: string) => {
    await page.keyboard.type(typed);
    await expect(page.locator('.cm-tooltip-autocomplete li[aria-selected]')).toContainText(row);
    await page.waitForTimeout(90); // it does not take a choice in the first moment, so fast typing is safe
    await page.keyboard.press('Enter');
  };
  await pick('/tab', 'Table');
  expect(await text(page)).toMatch(/^\| {5}\|/);
  await set(page, '¦');
  await pick('```pow', 'powershell');
  await page.keyboard.type('Get-Date');
  expect(await text(page)).toBe('```powershell\nGet-Date\n```');
  await set(page, 'See ¦');
  await pick('[[Oth', 'Other case');
  expect(await text(page)).toBe('See [[Other case]]');
  await set(page, "It's /a path and don't¦");
  await expect(page.locator('.cm-tooltip-autocomplete')).toHaveCount(0);
  await set(page, '- one¦');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  expect(await text(page)).toBe('- one\n- two');
  await page.keyboard.press('Control+f');
  await page.keyboard.type('two');
  await expect(page.locator('.cm-searchMatch')).toHaveCount(1);
});

test('what Obsidian changes shows here at once, and nothing is lost', async ({ page }) => {
  await write(page, 'Live', 'First line¦\n\nLast line');
  await saved(page);
  await expect.poll(() => note('Live')).toBe('First line\n\nLast line');
  writeFileSync(file('Live.md'), `---\nplatform: TryHackMe\nstatus: retired\ntags: [mine]\n---\nFirst line\n\nFrom Obsidian %%secret%%\n\nLast line`);
  await expect.poll(() => text(page)).toContain('From Obsidian');
  await expect(page.locator('#platform')).toHaveValue('TryHackMe');
  await expect(pane(page)).toContainText('From Obsidian');
  await expect(pane(page)).not.toContainText('secret');
  await page.keyboard.type(' goes on'); // the cursor is still where it was
  await expect.poll(() => note('Live')).toMatch(/^First line goes on\n\nFrom Obsidian/);
  expect(readFileSync(file('Live.md'), 'utf8')).toContain('tags: [mine]');
  // the same moment in both places
  await page.evaluate(() => (window as any).editor.view.dispatch({ changes: { from: 0, insert: 'Here. ' } }));
  writeFileSync(file('Live.md'), 'Written there.');
  await expect(page.locator('#ask')).toContainText('Changed in two places');
  await page.getByRole('button', { name: 'Keep this text' }).click();
  await expect.poll(() => note('Live')).toMatch(/^Here\. First line/);
  const other = readdirSync(home).find((f) => f.startsWith('Live (other'))!;
  expect(readFileSync(file(other), 'utf8')).toBe('Written there.');
  await page.locator('#title').fill('New: title');
  await page.keyboard.press('Enter');
  await expect.poll(() => readdirSync(home)).toContain('New title.md');
  await expect(page.locator('.item[aria-current]')).toContainText('New: title');
  rmSync(file('New title.md'));
  await expect(page.locator('#title')).not.toHaveValue('New: title');
});

test('screenshots are pasted, captioned and shown', async ({ page }) => {
  await write(page, 'Pictures', 'Text\n\n¦');
  await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 900, height: 500 });
    c.getContext('2d')!.fillRect(0, 0, 900, 500);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': await new Promise<Blob>((r) => c.toBlob((b) => r(b!))) })]);
  });
  await page.keyboard.press('Control+v');
  await expect.poll(() => text(page)).toContain('![[image.webp|]]');
  await expect(page.locator('#checks')).toContainText('image.webp has no caption.');
  await page.keyboard.type('Process tree');
  await saved(page);
  await expect(pane(page).locator('figcaption')).toHaveText('Process tree');
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('Before\nit\n'); // one new line is enough, as in Obsidian
  await saved(page);
  await expect.poll(() => pane(page).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(900);
  expect(readdirSync(file('Pictures'))).toContain('image.webp');
});

for (const width of [1440, 1000, 390])
  test(`the page is usable for everyone at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await write(page, `Width ${width}`, '## 10:24 Start\n\n| a | b |\n| - | - |\n| 1¦ | 2 |\n\n```powershell\n$a = "b"\n```\n\n> [!tip] T\n> ==x== [^1]\n\n[^1]: n');
    await saved(page);
    await expect(page.locator('.cm-code span[style]').first()).toBeVisible();
    const { violations } = await new Axe({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const strip = (await page.locator('.strip').boundingBox())!, field = (await page.locator('#text').boundingBox())!;
    expect(field.height).toBeGreaterThan(300);
    if (width === 1440) expect(await page.locator('.strip').evaluate((e) => e.scrollWidth - e.clientWidth), 'all table tools fit').toBe(0);
    expect(strip.y).toBeGreaterThanOrEqual(field.y + field.height - 1);
  });
