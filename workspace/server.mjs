// The writing workspace. It runs only on this computer and answers only this computer's own browser.
//   npm run workspace
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { rolldown } from 'rolldown';
import * as drafts from './drafts.mjs';
import * as languages from './languages.mjs';
import * as site from './site.mjs';
import { obsidian, openInObsidian } from './vault.mjs';

const PORT = Number(process.env.WORKSPACE_PORT ?? 4330), PREVIEW = PORT + 1;
const here = `http://localhost:${PORT}`, key = drafts.key();
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml', '.pdf': 'application/pdf' };
/** Evidence often contains hostile code. Nothing typed or pasted can run or load anything. */
const policy = (style = '') => `default-src 'none'; script-src 'self'; style-src 'self'${style}; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`;
const safe = {
  'Content-Security-Policy': policy(),
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};
const files = {
  '/': 'workspace/ui/index.html', '/pane.html': 'workspace/ui/pane.html', '/app.js': 'workspace/ui/app.js', '/app.css': 'workspace/ui/app.css',
  '/site.css': 'src/styles/site.css', '/icon.png': 'public/icon.png', '/icon.webp': 'public/icon.webp',
  '/fonts/archivo-latin.woff2': 'public/fonts/archivo-latin.woff2', '/fonts/jetbrains-mono-latin.woff2': 'public/fonts/jetbrains-mono-latin.woff2',
};

/** The editor is put together from its parts once, when the workspace starts. */
const editor = rolldown({ input: join(drafts.repo, 'workspace/editor/index.js'), platform: 'browser', logLevel: 'silent' }).then(async (bundle) => {
  const { output } = await bundle.generate({ format: 'esm', codeSplitting: false });
  return output[0].code;
});

const body = (req, limit) =>
  new Promise((done, fail) => {
    const parts = [];
    let size = 0;
    req.on('data', (d) => {
      size += d.length;
      if (size > limit) {
        fail(new drafts.Problem('That file is too large. The limit is 40 MB.'));
        req.destroy();
      } else parts.push(d);
    });
    req.on('end', () => done(Buffer.concat(parts)));
    req.on('error', fail);
  });
const json = async (req) => JSON.parse((await body(req, 5e6)).toString('utf8') || '{}');

let copied = drafts.backup();
const overview = async () => ({ notes: drafts.list(), pictures: drafts.pictures(), backup: copied, obsidian: await obsidian(), turn });
const open = async (id) => {
  const { files, lines, body: _, ...draft } = drafts.read(id), full = { ...draft, files, lines, body: _ };
  return { draft, checks: drafts.checks(full), page: await site.render(full), url: site.pageUrl(full), spare: site.spare().filter((s) => s.platform.toLowerCase() === draft.platform.toLowerCase()) };
};

/** Counts up with every change in the vault. Pages wait for the next number, so what is typed in Obsidian shows here at once. */
let turn = 1;
const waiting = new Set();
const changed = () => {
  turn++;
  for (const go of waiting) go();
  clearTimeout(changed.copy);
  changed.copy = setTimeout(() => (copied = drafts.backup()), 1500);
};
const next = (seen, req) =>
  new Promise((done) => {
    const go = () => {
      clearTimeout(timer);
      waiting.delete(go);
      done();
    };
    const timer = setTimeout(go, 25_000);
    if (seen !== turn) return go();
    waiting.add(go);
    req.on('close', go);
  });

/** Everything the page can ask for: "METHOD /path/:id". */
const api = {
  'GET /state': async () => ({ ...(await overview()), job: site.job }),
  'GET /wait': async (seen, req) => {
    await next(+seen, req);
    return overview();
  },
  'GET /languages': () => languages.menu,
  'GET /job': () => site.job,
  'POST /new': async (_, req) => ({ id: drafts.create(await json(req)) }),
  'GET /draft': (id) => open(id),
  'PUT /draft': async (id, req) => {
    const { base, ...sent } = await json(req);
    drafts.save(id, base, sent);
    copied = drafts.backup();
    return { ...(await open(id)), ...(await overview()) };
  },
  'POST /picture': async (_, req, query) => ({ file: await drafts.addPicture(query.get('name') ?? '', await body(req, 4e7)) }),
  'POST /delete': (id) => {
    copied = drafts.backup(id);
    drafts.remove(id);
  },
  'POST /obsidian': (id) => openInObsidian(join(drafts.home, drafts.read(id).path)),
  'POST /preview': async (id) => ({ url: `http://localhost:${PREVIEW}${await site.preview(id)}` }),
  'POST /publish': async (id, req) => site.publish(id, await json(req)),
  'POST /unpublish': (id) => site.unpublish(id),
  'POST /return': (slug) => site.bringBack(slug),
  'POST /seal': async (id, req) => site.seal(id, await json(req)),
  'POST /unseal': (id) => site.unseal(id),
  'POST /choose': async () => ({ folder: await site.chooseFolder() }),
  'POST /backup': async (_, req) => {
    copied = drafts.setBackup((await json(req)).folder);
    return { backup: copied };
  },
  'GET /history': () => drafts.history(),
  'GET /copy': (id, _, query) => ({ text: drafts.look(id, query.get('version')) }),
  'POST /restore': async (id, req) => drafts.restore(id, (await json(req)).version),
};

async function answer(req, res) {
  const url = new URL(req.url, here), path = decodeURIComponent(url.pathname);
  const reply = (status, data, type = 'application/json', more = {}) => res.writeHead(status, { ...safe, 'Content-Type': type, ...more, ...(type === 'font/woff2' && { 'Cache-Control': 'max-age=86400' }) }).end(type === 'application/json' ? JSON.stringify(data ?? {}) : data);
  // Other websites cannot use this, even if they guess the address.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host) || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)) return reply(403, 'Only for this computer.', 'text/plain');
  try {
    if (req.method === 'GET' && files[path]) {
      const data = await readFile(join(drafts.repo, files[path]));
      if (path !== '/') return reply(200, data, types[extname(files[path])]);
      const nonce = randomBytes(12).toString('base64'); // the editor adds its own styles, and only it may
      return reply(200, data.toString('utf8').replace('{{key}}', key).replace('{{nonce}}', nonce), types['.html'], { 'Content-Security-Policy': policy(` 'nonce-${nonce}'`) });
    }
    if (req.method === 'GET' && path === '/editor.js') return reply(200, await editor, types['.js']);
    const [, area, id = '', file = ''] = path.split('/');
    if (area === 'pictures' && req.method === 'GET') return reply(200, await readFile(await drafts.cleaned(path.slice('/pictures/'.length))), 'image/webp');
    if (area === 'lang' && req.method === 'GET') return reply(200, await languages.script(id.replace(/\.mjs$/, '')), types['.js'], { 'Cache-Control': 'max-age=3600' });
    if (area !== 'api') return reply(404, 'Not here.', 'text/plain');
    if (req.headers['x-key'] !== key) return reply(403, { error: 'Reload this page.' });
    const handler = api[`${req.method} /${id}`];
    return handler ? reply(200, await handler(file, req, url.searchParams)) : reply(404, { error: 'Not here.' });
  } catch (error) {
    if (error instanceof drafts.Problem) return reply(409, { error: error.message, twice: error.twice });
    console.error(error);
    return reply(500, { error: 'Something went wrong in the workspace. Your last saved text is safe.' });
  }
}

/** The preview is the real site with the draft in it. It has its own address, like the real one. */
const shown = async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, here).pathname)), file = join(site.previewRoot, /[\\/]$/.test(path) ? `${path}index.html` : path);
  const send = (status, data, ext) => res.writeHead(status, { 'Content-Type': types[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
  if (req.headers.host !== `localhost:${PREVIEW}`) return send(403, 'Only for this computer.', '.txt');
  try {
    send(200, await readFile(file), extname(file));
  } catch {
    send(404, existsSync(join(site.previewRoot, '404.html')) ? readFileSync(join(site.previewRoot, '404.html')) : 'Nothing built yet.', '.html');
  }
};

const browser = () => process.argv.includes('--open') && spawn('explorer.exe', [here], { detached: true, stdio: 'ignore' }).unref();
const server = createServer(answer);
server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.log(`The workspace is already running: ${here}`);
  browser();
});
server.listen(PORT, 'localhost', () => {
  site.start();
  copied = drafts.backup();
  drafts.watchVault(changed);
  setInterval(() => copied.missing && (copied = drafts.backup()), 30_000); // the drive was plugged in again
  createServer(shown).listen(PREVIEW, 'localhost');
  console.log(`Writing workspace: ${here}\nDrafts: ${drafts.home}\nClose this window to stop it.`);
  browser();
});
