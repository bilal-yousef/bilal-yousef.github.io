// The private half: notes, the checklist and the backup. Runs in a throwaway folder.
// "Obsidian" here means what Obsidian does to the folder: writing, renaming, moving and deleting files.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import { parseFrontmatter } from '@astrojs/internal-helpers/frontmatter';
import sharp from 'sharp';
import { z } from 'astro/zod';
import { writeupSchema } from '../src/schemas.ts';
import { change, layout, toSite, unlayout } from '../workspace/obsidian.mjs';

const root = mkdtempSync(join(tmpdir(), 'workspace-'));
process.env.WORKSPACE_HOME = join(root, 'home');
const drafts = await import('../workspace/drafts.mjs');
after(() => rmSync(root, { recursive: true, force: true }));

const file = (path) => join(drafts.home, path);
const text = 'One long sentence about what happened, with `code` in it.\n\n## 10:25:41 First\n\nText.\n\n![[Process tree.png|Tree]]\n';
const picture = (color = '#345') => sharp({ create: { width: 40, height: 20, channels: 3, background: color } }).withExif({ IFD0: { Artist: 'Somebody' } }).png().toBuffer();
const write = (id, sent) => drafts.save(id, drafts.read(id).hash, sent);
const missing = (id) => drafts.checks(drafts.read(id)).filter((c) => !c.ok).map((c) => c.label);
const named = (name) => drafts.list().find((d) => d.name === name)?.id;

test('a note written in Obsidian is a draft here', async () => {
  writeFileSync(file('Pictures/Process tree.png'), await picture());
  writeFileSync(file('From Obsidian.md'), `---\nplatform: Hack The Box\nstatus: Retired\ntags: [private-tag]\ntechniques:\n  - T1059.001 PowerShell\n---\n${text}\n%% only for me %%\n`);
  const d = drafts.read(named('From Obsidian'));
  assert.equal(d.title, 'From Obsidian');
  assert.equal(d.summary, 'One long sentence about what happened, with code in it.');
  assert.ok(d.body.startsWith('## 10:25:41 First'));
  assert.ok(d.body.includes('![Tree](./process-tree.webp)'));
  assert.equal(d.status, 'retired');
  write(d.id, { seen: true });
  assert.deepEqual(missing(d.id), []);
  const target = join(root, 'entry');
  await drafts.writeEntry(drafts.read(d.id), target, { published: '2027-01-01', updated: '2027-02-01' });
  const page = readFileSync(join(target, 'index.md'), 'utf8'), { frontmatter } = parseFrontmatter(page);
  assert.deepEqual(writeupSchema(z.string()).parse(frontmatter).attack, [{ id: 'T1059.001', name: 'PowerShell' }]);
  assert.doesNotMatch(page, /only for me|private-tag/, 'comments and other properties stay private');
  assert.deepEqual(readdirSync(target).sort(), ['index.md', 'process-tree.webp']);
  assert.equal((await sharp(readFileSync(join(target, 'process-tree.webp'))).metadata()).exif, undefined, 'picture details are removed');
});

test('saving here changes only what was changed', () => {
  writeFileSync(file('Kept.md'), '---\r\naliases: [x] # mine\r\nstatus: active\r\n---\r\nText\r\n');
  const id = named('Kept');
  write(id, { text: 'Other text\n', status: 'retired', platform: '' });
  assert.equal(readFileSync(file('Kept.md'), 'utf8'), '---\r\naliases: [ x ] # mine\r\nstatus: retired\r\n---\r\nOther text\r\n');
  writeFileSync(file('Broken.md'), '---\na: [\n---\nText\n');
  const broken = named('Broken');
  write(broken, { text: 'New text\n' });
  assert.match(readFileSync(file('Broken.md'), 'utf8'), /^---\na: \[\n---\nNew text/);
  assert.throws(() => write(broken, { status: 'retired' }), /cannot be read/);
});

test('a note that is renamed or moved in Obsidian keeps what is known about it', () => {
  const id = drafts.create({ name: 'Old name', text });
  drafts.know(id, { slug: 'old-name', online: 'x' });
  mkdirSync(file('Done'), { recursive: true });
  renameSync(file('Old name.md'), file('Done/New name.md'));
  drafts.list();
  assert.equal(drafts.read(id).slug, 'old-name');
  assert.equal(drafts.read(id).title, 'New name');
  rmSync(file('Done/New name.md'));
  assert.equal(drafts.list().find((d) => d.id === id).gone, true, 'a page that is online is never forgotten');
});

test('renaming here keeps links and odd titles', () => {
  const id = drafts.create({ name: 'Case one', text }), other = drafts.create({ name: 'Links', text: 'See [[Case one|this]] and `[[Case one]]` %%[[Case one]]%%' });
  write(id, { title: 'Case: "two"?' });
  const d = drafts.read(id);
  assert.equal(d.title, 'Case: "two"?');
  assert.equal(d.path, 'Case two.md');
  assert.equal(drafts.read(other).text, 'See [[Case two|this]] and `[[Case one]]` %%[[Case one]]%%');
  write(id, { title: 'CASE TWO' });
  assert.ok(readdirSync(drafts.home).includes('CASE TWO.md'));
});

test('a note cannot go online before every check passes', async () => {
  const id = drafts.create({ name: 'Checks', text: text.replace('Process tree.png', 'Later.png'), team: ['Ann'] });
  assert.deepEqual(missing(id), ['Lab is retired', 'Every picture is here and has a caption', 'Teammates agreed to be named']);
  const shot = await drafts.addPicture('Later.PNG', await picture('#456'));
  assert.equal(shot, 'Later.webp');
  write(id, { text: text.replace('Process tree.png', shot), status: 'retired', agreed: true });
  assert.deepEqual(missing(id), ['You looked at every picture for names and flags']);
  write(id, { seen: true });
  assert.deepEqual(missing(id), []);
  writeFileSync(file(`Pictures/${shot}`), await sharp(await picture('#fff')).webp().toBuffer());
  drafts.list();
  assert.deepEqual(missing(id), ['You looked at every picture for names and flags'], 'a changed picture needs a new look');
  write(id, { seen: true, text: `${drafts.read(id).text}\nSigned in as ${'123456' + '789'}` });
  assert.deepEqual(missing(id), ['No private data in the text']);
  write(id, { text: text.replace(/!\[\[.*/, `%% ${'123456' + '789'} %%\n\n![](https://example.com/a.png)`) });
  assert.deepEqual(missing(id), ['Every picture is here and has a caption'], 'comments stay here, so they may hold anything');
  writeFileSync(file('Checks.md'), change(readFileSync(file('Checks.md'), 'utf8'), { status: 'finished' }));
  assert.ok(missing(id).includes('Lab is retired'), 'an unknown status never counts as allowed');
});

test('writing in two places at once loses nothing', () => {
  const id = drafts.create({ name: 'Twice', text: 'Start' }), { hash } = drafts.read(id);
  writeFileSync(file('Twice.md'), 'From Obsidian');
  assert.throws(() => drafts.save(id, hash, { text: 'From here' }), (e) => e.twice);
  assert.equal(readFileSync(file('Twice.md'), 'utf8'), 'From Obsidian');
  drafts.save(id, hash, { text: 'From here', force: true });
  assert.match(drafts.read(id).text, /From here/);
  const other = readdirSync(drafts.home).find((f) => f.startsWith('Twice (other version'));
  assert.equal(readFileSync(file(other), 'utf8'), 'From Obsidian');
});

test('Obsidian writing becomes site writing, and code is left alone', () => {
  const known = { picture: (ref) => (ref === 'a.png' ? 'a.webp' : ''), page: (name) => name === 'Online' && '/writeups/online/' };
  const site = (t) => toSite(t, known);
  assert.equal(site('![[a.png|What it shows|300]]').body, '![What it shows](./a.webp)');
  assert.equal(site('| ![[a.png\\|Cap]] |').body, '| ![Cap](./a.webp) |');
  assert.equal(site('![Cap|200](a.png) [[Online|x]] [[Other|y]] [[#Part]] [z](Online.md)').body, '![Cap](./a.webp) [x](/writeups/online/) y Part [z](/writeups/online/)');
  const code = '```bat\nfor %%i in (*) do [[x]] ![[a.png]] <!-- -->\n```\n`%%i` ``a ` %%``';
  assert.equal(site(code).body, code);
  assert.equal(site('a %%b\nc%% d\n<!-- e -->f').body, 'a \n d\nf', 'lines keep their numbers');
  assert.equal(site('a %% never closed\n![[a.png]]').body.trim(), 'a');
  assert.equal(site('![[b.png]] ![[x.pdf]] ![](https://x.y/z.png)').problems.length, 2);
});

test('lines and pictures stand where they stand in Obsidian', () => {
  const typed = 'One\nTwo `a`\n`b` three\n![T](./t.webp)\nFour\n\n- a\n- b\n\n```text\nx\n![T](./t.webp)\n```\n> [!tip] T\n> Body';
  const out = layout(typed);
  assert.equal(out, 'One  \nTwo `a`  \n`b` three\n\n![T](./t.webp)\n\nFour\n\n- a  \n- b\n\n```text\nx\n![T](./t.webp)\n```  \n> [!tip] T  \n> Body');
  assert.equal(layout(out), out, 'twice is the same as once');
  assert.equal(layout(unlayout(out)), out);
});

test('the backup keeps older versions, survives a missing drive and brings notes back', async () => {
  const usb = join(root, 'usb');
  mkdirSync(usb);
  assert.throws(() => drafts.setBackup(drafts.repo), /public website/);
  assert.throws(() => drafts.setBackup(drafts.home), /drafts folder/);
  const shot = await drafts.addPicture('Saved.png', await picture());
  const id = drafts.create({ name: 'Backed up', text: `Old words.\n\n![[${shot}|S]]` });
  assert.ok(drafts.setBackup(usb).last);
  const copies = join(usb, 'Writeup drafts backup', id), notes = () => readdirSync(copies).filter((f) => f.endsWith('.md'));
  writeFileSync(join(copies, '2026-01-01 10.00.md'), readFileSync(join(copies, notes()[0])));
  write(id, { text: 'New words.' });
  rmSync(file(`Pictures/${shot}`));
  drafts.restore(id, '2026-01-01 10.00');
  assert.match(drafts.read(id).text, /Old words/);
  assert.ok(existsSync(file(`Pictures/${shot}`)), 'its pictures come back too');
  const all = () => notes().map((f) => readFileSync(join(copies, f), 'utf8')).join();
  assert.match(all(), /New words/, 'the text from before a restore is kept');
  renameSync(usb, `${usb}-away`);
  write(id, { text: 'Written offline.' });
  assert.equal(drafts.backup().missing, true);
  renameSync(`${usb}-away`, usb);
  drafts.backup();
  assert.match(all(), /Written offline/);
  drafts.remove(id);
  const gone = drafts.history().find((d) => d.id === id);
  assert.deepEqual([gone.here, gone.title], [false, 'Backed up']);
  drafts.restore(id, gone.versions[0]);
  assert.match(drafts.read(id).text, /Written offline/);
});

test('odd names never leave the drafts folder', async () => {
  for (const name of ['../settings.json', '.workspace/settings.json', '../../x.webp', 'Kept.md', '/etc/passwd']) await assert.rejects(drafts.cleaned(name), drafts.Problem);
  assert.throws(() => drafts.read('../../x'), drafts.Problem);
  assert.throws(() => drafts.look('../..', '2026-01-01 10.00'), drafts.Problem);
  for (const [name, path] of [['../../evil', 'evil.md'], ['CON', 'CON note.md'], ['a/b\\c', 'a b c.md']]) assert.equal(drafts.read(drafts.create({ name })).path, path);
});
