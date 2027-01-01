// Turns a note into a page: the live preview, a full preview of the real page, and publishing through git.
import { execFile, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { markdown, story } from '../src/lib/markdown.mjs';
import { site } from '../src/site.config.ts';
import * as drafts from './drafts.mjs';
import { hidden } from './vault.mjs';

const { repo, Problem } = drafts;
const live = process.env.WORKSPACE_LIVE ?? site.url;
const WRITEUPS = 'src/content/writeups', SEALED = 'src/content/sealed.json';
const today = () => new Date().toLocaleDateString('sv'); // 2027-01-31

/* ---- live preview ---- */
const renderer = markdown.processor.createRenderer({ syntaxHighlight: { type: 'shiki' }, shikiConfig: markdown.shikiConfig, smartypants: false, gfm: true });
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Notes show their own pictures: each name on the page leads back to the file in the vault. */
export async function render({ title, summary, body, files }) {
  const { code } = await (await renderer).render(body, {}), from = new Map([...files].map(([path, file]) => [file, path]));
  const local = code.replace(/<img __ASTRO_IMAGE_="([^"]*)"[^>]*>/g, (_, json) => {
    const { src, alt = '' } = JSON.parse(json.replace(/&#x22;|&#34;|&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&#x3C;|&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x26;|&#38;|&amp;/g, '&'));
    const path = from.get(decodeURI(src).replace(/^\.\//, ''));
    return path ? `<img src="/pictures/${esc(path.split('/').map(encodeURIComponent).join('/'))}?${drafts.pictureSum(path)}" alt="${esc(alt)}">` : '';
  });
  return { title, summary, body: story(local).body };
}

/* ---- running things, one after the other ---- */
const run = (cmd, args, { env, timeout = 120_000 } = {}) =>
  new Promise((done, fail) => {
    execFile(cmd, args, { cwd: repo, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', NO_COLOR: '1', ...env }, timeout, maxBuffer: 2 ** 26, windowsHide: true }, (error, out, err) =>
      error ? fail(Object.assign(new Error(`${err}\n${out}`.trim()), { command: `${cmd} ${args[0]}` })) : done(out.trim()),
    );
  });
const git = (...args) => run('git', args);
const node = (args, env) => run(process.execPath, args, { env });
const build = (env) => node([join(repo, 'node_modules/astro/bin/astro.mjs'), 'build'], env);
let queue = Promise.resolve();
const inTurn = (work) => (queue = queue.then(work, work));

/* ---- the real page, built privately ---- */
export const previewRoot = hidden('preview', 'dist');
export const preview = (id) =>
  inTurn(async () => {
    const draft = drafts.read(id), content = hidden('preview', 'content');
    rmSync(content, { recursive: true, force: true });
    mkdirSync(join(content, 'writeups'), { recursive: true });
    for (const name of ['sealed.json', 'competitions.json']) cpSync(join(repo, 'src/content', name), join(content, name));
    // Half-finished notes can be looked at too.
    const shown = { ...draft, title: (draft.title || 'Untitled').slice(0, 80), summary: (draft.summary || 'No summary yet.').slice(0, 200), platform: draft.platform || 'No platform yet', status: draft.status === 'active' ? 'own-lab' : draft.status };
    await drafts.writeEntry(shown, join(content, 'writeups', 'draft'), { published: draft.published || today() });
    try {
      await build({ CONTENT: content });
    } catch (error) {
      throw new Problem(`The page could not be built. ${reason(error)}`);
    }
    return '/writeups/draft/';
  });
const reason = (error) => error.message.split('\n').map((l) => l.trim()).filter((l) => l && !/^\d\d:\d\d|^at |node:internal|deprecated|WARN|^Location:/.test(l)).slice(-6).join(' ').slice(0, 400);

/* ---- publishing ---- */
const sealedList = () => JSON.parse(readFileSync(join(repo, SEALED), 'utf8'));
const writeSealed = (list) => writeFileSync(join(repo, SEALED), `${JSON.stringify(list, null, 2)}\n`);
/** Sealed cards on the site that no note here belongs to. */
export const spare = () => {
  const taken = new Set(drafts.sealedCards());
  return sealedList().filter((s) => !taken.has(s.id));
};
/** What is on the site is decided by the site, for example after publishing from another computer. */
function settle() {
  const sealed = new Set(sealedList().map((s) => s.id));
  drafts.settle((slug) => existsSync(join(repo, WRITEUPS, slug, 'index.md')), (card) => sealed.has(card));
}
export const start = () => {
  settle();
  drafts.adopt();
};

/** The website project has to be exactly what is online, so that publishing sends this one change and nothing else. */
async function ready() {
  if ((await git('branch', '--show-current')) !== 'main') throw new Problem('The website project is on another branch. Switch it back to main first.');
  if (!/@users\.noreply\.github\.com$/.test(await git('config', 'user.email').catch(() => ''))) throw new Problem('Git would publish your private email address with this change. Set the GitHub noreply address first.');
  if (await git('status', '--porcelain')) throw new Problem('The website project has other changes that are not online yet. Publish or undo those first.');
  try {
    await git('fetch', '--quiet', 'origin', 'main');
  } catch {
    throw new Problem('GitHub cannot be reached. Check your connection and try again. Nothing was changed.');
  }
  if (+(await git('rev-list', '--count', 'origin/main..HEAD'))) throw new Problem('The website project has other changes that are not online yet. Publish or undo those first.');
  await git('merge', '--quiet', '--ff-only', 'origin/main');
  settle();
}

export let job = { state: 'idle' };
const step = (text) => (job = { ...job, state: 'working', text });
async function send({ id, paths, message, change, after }) {
  step('Checking the website project');
  await ready();
  const before = await git('rev-parse', 'HEAD');
  const undo = async () => {
    // Takes back this change only. Nothing else in the project is touched.
    if ((await git('rev-parse', 'HEAD')) !== before) await git('reset', '--quiet', '--soft', before);
    for (const path of paths) {
      await git('reset', '--quiet', '--', path);
      const was = await git('ls-tree', '-r', '--name-only', before, '--', path);
      if (path !== SEALED) rmSync(join(repo, path), { recursive: true, force: true });
      if (was) await git('checkout', '--quiet', before, '--', path);
    }
  };
  try {
    await change();
    step('Checking for private data');
    await node(['scripts/check-content.mjs']);
    step('Building the site');
    await build();
    await node(['scripts/check-dist.mjs']);
    step('Sending it to GitHub');
    await git('add', '--all', '--', ...paths);
    await git('commit', '--quiet', '-m', message, '--', ...paths);
  } catch (error) {
    await undo();
    throw error instanceof Problem ? error : new Problem(`Nothing was published. ${reason(error)}`);
  }
  const sha = await git('rev-parse', 'HEAD');
  try {
    await git('push', '--quiet', 'origin', `${sha}:refs/heads/main`);
  } catch (error) {
    // A lost connection can hide that it did arrive.
    await git('fetch', '--quiet', 'origin', 'main').catch(() => {});
    if ((await git('rev-parse', 'origin/main')) !== sha) {
      await undo();
      throw new Problem(`GitHub did not accept it, so nothing was published. ${reason(error)}`);
    }
  }
  after();
  drafts.backup();
  return sha;
}
/** The site says which version it is, so "online" is only said once it is true. */
async function watchLive(sha, done) {
  step('Waiting for GitHub to put it online, usually a minute');
  for (const end = Date.now() + 6 * 60_000; Date.now() < end; await new Promise((r) => setTimeout(r, 4000))) {
    const shown = await fetch(`${live}/build.txt?${sha.slice(0, 8)}${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) }).then((r) => (r.ok ? r.text() : ''), () => '');
    if (shown.trim() === sha) return (job = { ...job, state: 'done', ...done });
  }
  job = { ...job, state: 'slow', text: 'It was sent, but it is not online yet. GitHub may be busy, or a check failed there.', url: `${site.links.GitHub}/${new URL(site.url).host}/actions` };
}
const change = (id, work) => {
  if (job.state === 'working') throw new Problem('Something is being published already. Wait for it to finish.');
  job = { state: 'working', id, text: 'Starting' };
  inTurn(async () => {
    try {
      const { done, ...rest } = work(drafts.read(id));
      const sha = await send({ id, ...rest });
      watchLive(sha, done).catch(() => (job = { ...job, state: 'slow', text: 'It was sent, but the site could not be checked.', url: live }));
    } catch (error) {
      job = { state: 'failed', id, text: error instanceof Problem ? error.message : `Nothing was published. ${reason(error)}` };
    }
  });
};

const plain = (title) => title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
export function address(draft) {
  if (draft.slug) return draft.slug;
  const taken = new Set(drafts.list().filter((d) => d.id !== draft.id).map((d) => d.slug)), base = plain(draft.title) || `writeup-${draft.id}`;
  let slug = base;
  for (let n = 2; taken.has(slug) || existsSync(join(repo, WRITEUPS, slug)); n++) slug = `${base}-${n}`;
  return slug;
}
export const pageUrl = (draft) => `${live}/writeups/${address(draft)}/`;

export const publish = (id, { opens } = {}) =>
  change(id, (draft) => {
    const open = drafts.checks(draft).filter((c) => !c.ok);
    if (open.length) throw new Problem(`Not ready yet: ${open.map((c) => c.label).join(', ')}.`);
    const slug = address(draft), path = `${WRITEUPS}/${slug}`;
    const first = !draft.online, published = (!first && draft.published) || today();
    // The sealed card of this case goes away in the same step.
    const card = draft.sealed || (spare().some((s) => s.id === opens) ? opens : '');
    return {
      paths: card ? [path, SEALED] : [path],
      message: `${first ? 'Add' : 'Update'} ${draft.kind}: ${draft.title}`,
      async change() {
        rmSync(join(repo, path), { recursive: true, force: true });
        await drafts.writeEntry(draft, join(repo, path), { published, updated: !first && today() !== published && today() });
        if (card) writeSealed(sealedList().filter((s) => s.id !== card));
      },
      after: () => drafts.markOnline(id, { slug, published, sealed: '' }, draft),
      done: { text: first ? 'It is online.' : 'The update is online.', url: `${live}/writeups/${slug}/` },
    };
  });
export const unpublish = (id) =>
  change(id, (draft) => {
    if (!draft.online) throw new Problem('This one is not online.');
    const path = `${WRITEUPS}/${draft.slug}`;
    return {
      paths: [path],
      message: `Remove ${draft.kind}: ${draft.title}`,
      change: () => rmSync(join(repo, path), { recursive: true }),
      after: () => drafts.know(id, { online: '' }),
      done: { text: 'It is off the site. Your note is still here.', url: live },
    };
  });
/** A note was deleted while its page is still online: the page is written back as a note. */
export const bringBack = (slug) => {
  drafts.adopt(slug);
  settle();
};

/** Only the platform goes online, never the name of the lab. */
export const seal = (id, { use } = {}) => {
  const draft = drafts.read(id);
  if (draft.sealed || draft.online) throw new Problem('This one is already on the site.');
  if (use) {
    if (!spare().some((s) => s.id === use)) throw new Problem('That card belongs to another note.');
    drafts.know(id, { sealed: use });
    job = { state: 'done', id, text: 'That card now belongs to this note. Nothing had to change on the site.' };
    return;
  }
  const card = drafts.newId();
  change(id, () => ({
    paths: [SEALED],
    message: 'Add a sealed case',
    change: () => writeSealed([...sealedList(), { id: card, platform: draft.platform }]),
    after: () => drafts.know(id, { sealed: card }),
    done: { text: 'The sealed card is online.', url: `${live}/#writeups` },
  }));
};
export const unseal = (id) =>
  change(id, (draft) => {
    if (!draft.sealed) throw new Problem('This one has no sealed card.');
    return {
      paths: [SEALED],
      message: 'Remove a sealed case',
      change: () => writeSealed(sealedList().filter((s) => s.id !== draft.sealed)),
      after: () => drafts.know(id, { sealed: '' }),
      done: { text: 'The sealed card is off the site.', url: `${live}/#writeups` },
    };
  });

/** The normal Windows "choose a folder" window. */
export const chooseFolder = () =>
  new Promise((done) => {
    const script = `[Console]::OutputEncoding=[Text.Encoding]::UTF8;Add-Type -AssemblyName System.Windows.Forms;$top=New-Object Windows.Forms.Form -Property @{TopMost=$true;ShowInTaskbar=$false;Opacity=0;StartPosition='CenterScreen'};$top.Show();$top.Activate();$d=New-Object Windows.Forms.FolderBrowserDialog -Property @{Description='Folder for the backup copies'};if($d.ShowDialog($top) -eq 'OK'){$d.SelectedPath};$top.Close()`;
    const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', script], { windowsHide: true });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.on('error', () => done(''));
    child.on('close', () => done(out.trim()));
  });
