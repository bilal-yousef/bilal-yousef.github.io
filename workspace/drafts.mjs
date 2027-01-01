// Reads, checks, saves and copies the notes. Nothing here touches the network.
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, parse, resolve } from 'node:path';
import { parseFrontmatter } from '@astrojs/internal-helpers/frontmatter';
import sharp from 'sharp';
import { findInText } from '../scripts/check-content.mjs';
import * as obsidian from './obsidian.mjs';
import { PICTURES, TEMPLATES, hidden, home, prepare, repo, within } from './vault.mjs';

export { home, repo } from './vault.mjs';
export class Problem extends Error {}
prepare();

const sha = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
export const newId = () => randomBytes(4).toString('hex');
const keep = (path, data) => {
  writeFileSync(`${path}.new`, data);
  move(`${path}.new`, path); // so a crash never leaves half a file
};
/** Windows refuses to move a file while another program, such as a virus scanner, is just looking at it. */
const move = (from, to) => {
  for (let tries = 12; ; tries--) {
    try {
      return renameSync(from, to);
    } catch (error) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      if (!tries) throw new Problem('Another program is using that note right now. Try again in a moment.');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60);
    }
  }
};
const json = (name, other) => (existsSync(hidden(name)) ? JSON.parse(readFileSync(hidden(name), 'utf8')) : other);
const slash = (path) => path.replaceAll('\\', '/');
const plain = (name) => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

/* ---- what is in the vault ---- */
function walk(folder = '', found = { notes: [], files: [] }) {
  for (const item of readdirSync(join(home, folder), { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    const path = folder ? `${folder}/${item.name}` : item.name;
    if (item.isDirectory()) walk(path, found);
    else if (item.isFile() && /\.md$/i.test(item.name) && folder.split('/')[0] !== TEMPLATES) found.notes.push(path);
    else if (item.isFile()) found.files.push(path);
  }
  return found;
}
const memory = new Map();
const readNote = (path) => {
  const full = join(home, path), { mtimeNs, mtimeMs, size, ino } = statSync(full, { bigint: true }), tag = `${mtimeNs} ${size} ${ino}`;
  if (memory.get(path)?.tag !== tag) {
    const file = readFileSync(full, 'utf8');
    memory.set(path, { tag, file, hash: sha(file), ino: String(ino), edited: new Date(Number(mtimeMs)).toISOString() });
  }
  return memory.get(path);
};

/**
 * What the workspace knows about a note (is it online, were its pictures checked) is kept apart from the note.
 * A note that was renamed or moved in Obsidian is recognised again by its file, or by its text.
 */
const records = json('notes.json', {});
const store = () => keep(hidden('notes.json'), JSON.stringify(records, null, 1));
let files = [];
export function scan() {
  const found = walk(), left = new Set(found.notes), before = JSON.stringify(records);
  files = found.files;
  const lost = [];
  for (const [id, r] of Object.entries(records)) left.delete(r.path) || lost.push(id);
  for (const path of left) {
    const now = readNote(path), id = lost.find((i) => records[i].ino === now.ino) ?? lost.find((i) => records[i].hash === now.hash && now.file.trim().length > 20) ?? newId();
    lost.splice(lost.indexOf(id), lost.includes(id) ? 1 : 0);
    records[id] = { ...records[id], path };
  }
  for (const id of lost) records[id].online || records[id].sealed ? (records[id].gone = true) : delete records[id];
  for (const r of Object.values(records)) {
    if (lost.some((id) => records[id] === r)) continue;
    const { ino, hash } = readNote(r.path);
    Object.assign(r, { ino, hash });
    delete r.gone;
  }
  if (JSON.stringify(records) !== before) store();
}
const record = (id) => {
  if (!Object.hasOwn(records, id)) throw new Problem('That note is not here any more.');
  return records[id];
};
const here = (id) => {
  const r = record(id);
  if (!existsSync(join(home, r.path))) throw new Problem('That note is not here any more.');
  return r;
};

/* ---- pictures: found by name like Obsidian does, and cleaned on the way out ---- */
export const pictures = () => files.filter((f) => obsidian.PICTURE.test(f));
const find = (ref, from = '') => {
  const want = slash(ref).replace(/^\.?\//, '').toLowerCase(), near = slash(join(dirname(from), want)).toLowerCase(), all = pictures();
  return all.find((f) => f.toLowerCase() === want) ?? all.find((f) => f.toLowerCase() === near) ?? all.find((f) => f.toLowerCase().endsWith(`/${want}`) || basename(f).toLowerCase() === basename(want));
};
const sums = new Map();
export const pictureSum = (path) => {
  const { size, mtimeMs } = statSync(join(home, path)), tag = `${path} ${size} ${mtimeMs}`;
  if (!sums.has(tag)) sums.set(tag, sha(readFileSync(join(home, path))));
  return sums.get(tag);
};
/** Re-saved without camera, location and author details. The picture in the vault stays as it is. */
const clean = async (bytes) => {
  try {
    return await sharp(bytes).rotate().resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 92, smartSubsample: true }).toBuffer();
  } catch {
    throw new Problem('That file is not a picture this workspace can read. Use PNG, JPG or WebP.');
  }
};
export async function cleaned(path) {
  if (!pictures().includes(path)) throw new Problem('That picture is not here.');
  const ready = hidden('pictures', `${pictureSum(path)}.webp`);
  if (!existsSync(ready)) {
    const bytes = await clean(readFileSync(join(home, path)));
    mkdirSync(hidden('pictures'), { recursive: true });
    keep(ready, bytes);
  }
  return ready;
}
const SIGNS = /[\\/:*?"<>|#^[\]\u0000-\u001f]+/g;
const free = (folder, name, ext, own) => {
  const safe = name.replace(SIGNS, ' ').replace(/\s+/g, ' ').slice(0, 90).replace(/^[. ]+|[. ]+$/g, '') || 'Untitled';
  const base = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? `${safe} note` : safe;
  for (let n = 1; ; n++) {
    const path = slash(join(folder, `${base}${n > 1 ? ` ${n}` : ''}${ext}`));
    if (path === own || path.toLowerCase() === own?.toLowerCase() || !existsSync(join(home, path))) return path;
  }
};
export async function addPicture(name, bytes) {
  const path = free(PICTURES, parse(name).name || 'Screenshot', '.webp');
  writeFileSync(join(home, path), await clean(bytes));
  scan();
  return basename(path);
}

/* ---- one note ---- */
const STATUS = { active: 'Lab is retired', retired: 'Lab is retired', public: 'Public material', 'own-lab': 'Your own lab', coursework: 'Coursework' };
const words = (value) => (Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []).map((v) => String(v ?? '').trim()).filter(Boolean);
const one = (value) => (value === undefined || value === null || typeof value === 'object' ? '' : String(value).trim());
const technique = (line) => {
  const [, id, name] = line.match(/^(T\d{4}(?:\.\d{3})?)[\s:,-]+(.+)$/i) ?? [];
  return id ? { id: id.toUpperCase(), name } : { wrong: line };
};
/** The summary is the first paragraph, and the rest is the writeup. */
function parts(text) {
  const clean = text.trim(), title = clean.match(/^# +(.+)(?:\n|$)/);
  let body = title ? clean.slice(title[0].length).trim() : clean, summary = '';
  const first = body.split(/\n\s*\n|\n(?=#|```|~~~|!\[|> |[-*+] |\d+[.)] |\|)/)[0];
  if (first && !/^(#|```|~~~|!\[|> ?|[-*+] |\||\d+[.)] |\*Missing)/.test(first)) {
    summary = first.replace(/\[\^[^\]]+\]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]|==|~~/g, '').replace(/\s+/g, ' ').trim();
    body = body.slice(first.length).trim();
  }
  return { title: title?.[1].trim(), summary, body };
}
export function read(id) {
  const r = here(id), now = readNote(r.path), { text, values, broken } = obsidian.open(now.file.replaceAll('\r\n', '\n'));
  const used = new Map(); // one name per picture on the site
  const nameFor = (ref) => {
    const path = find(ref, r.path);
    if (!path) return '';
    if (!used.has(path)) {
      const base = plain(parse(path).name).replace(/^(cover|icon|index)$/, 'picture') || 'picture', taken = new Set(used.values());
      let file = `${base}.webp`;
      for (let n = 2; taken.has(file); n++) file = `${base}-${n}.webp`;
      used.set(path, file);
    }
    return used.get(path);
  };
  const page = (name) => {
    const other = Object.values(records).find((o) => o.online && !o.gone && parse(o.path).name.toLowerCase() === name.split('/').pop().toLowerCase());
    return other && `/writeups/${other.slug}/`;
  };
  const shown = obsidian.toSite(text, { picture: nameFor, page }), found = parts(obsidian.layout(shown.body));
  const wanted = one(values.cover).replace(/^!?\[\[|(\|[^\]]*)?\]\]$/g, ''), cover = wanted && find(wanted, r.path);
  const status = plain(one(values.status) || 'active'), name = parse(r.path).name;
  const draft = {
    id, text, path: r.path, hash: now.hash, edited: now.edited, broken,
    title: found.title ?? (one(values.title) || (/^Untitled( \d+)?$/.test(name) ? '' : name)),
    ownTitle: found.title !== undefined, // written in the text itself
    summary: one(values.summary) || found.summary,
    body: one(values.summary) && found.summary ? `${found.summary}\n\n${found.body}` : found.body,
    lines: shown.body, pictures: shown.pictures, problems: shown.problems, files: used,
    kind: one(values.type).toLowerCase() === 'report' ? 'report' : 'writeup',
    platform: one(values.platform).slice(0, 40), status: status in STATUS ? status : 'active', unknown: status in STATUS ? '' : one(values.status),
    team: words(values.team), techniques: words(Array.isArray(values.techniques) ? values.techniques : one(values.techniques).split('\n')), cover, lostCover: wanted && !cover ? wanted : '',
    slug: r.slug ?? '', published: r.published ?? '', online: r.online ?? '', sealed: r.sealed ?? '', agreed: r.agreed ?? '', seen: r.seen ?? '',
  };
  return { ...draft, changed: !!draft.online && draft.online !== fingerprint(draft) };
}
const pictureList = (draft) => [...draft.files.keys(), ...(draft.cover ? [draft.cover] : [])].map((p) => `${p} ${pictureSum(p)}`).sort().join('\n');
/** Changes when anything a reader would see changes. A private comment does not. */
const fingerprint = (d) => sha(JSON.stringify([d.title, d.summary, d.body.trim(), d.kind, d.platform, d.status, d.team, d.techniques, pictureList(d)]));

/* ---- what still has to be true before a note may go online ---- */
const LIMITS = { title: 80, summary: 200 };
export function checks(d) {
  const long = Object.entries(LIMITS).filter(([k, n]) => d[k].length > n).map(([k, n]) => `The ${k} has ${d[k].length} letters. The limit is ${n}.`);
  const text = [!d.title && 'Give it a title.', d.summary.length < 40 && 'Start the text with one or two sentences. They become the summary.', !d.body && 'There is nothing after the summary yet.', !d.platform && 'Fill in the platform.', ...long, d.broken && 'The properties at the top of the note cannot be read.', ...d.techniques.map(technique).filter((t) => t.wrong).map((t) => `"${t.wrong}" should look like T1059.001 PowerShell.`)];
  const secret = [...findInText(d.lines), ...findInText([d.title, d.summary, d.platform, d.team.join(' '), d.techniques.join(' ')].join(' ')).map((f) => f.replace(/^line 1/, 'details'))].map((f) => f[0].toUpperCase() + f.slice(1));
  const lost = [...d.pictures.filter((p) => !p.file).map((p) => `${p.ref} is not in the drafts folder.`), d.lostCover && `The cover ${d.lostCover} is not in the drafts folder.`, ...d.problems];
  const bare = d.pictures.filter((p) => p.file && !p.caption).map((p) => `${p.ref} has no caption.`);
  const list = [
    { label: 'Title, summary and text', problems: text },
    { label: STATUS[d.status], problems: [d.unknown ? `The status "${d.unknown}" is not known. Use active, retired, public, own-lab or coursework.` : d.status === 'active' && 'Active labs stay private.'] },
    { label: 'No private data in the text', problems: secret },
  ];
  if (d.pictures.length || d.cover || lost.some(Boolean)) list.push({ label: 'Every picture is here and has a caption', problems: [...lost, ...bare] });
  if (d.files.size || d.cover) list.push({ label: 'You looked at every picture for names and flags', tick: 'seen', problems: d.seen === sha(pictureList(d)) ? [] : [' '] });
  if (d.team.length) list.push({ label: 'Teammates agreed to be named', tick: 'agreed', problems: d.agreed === d.team.join() ? [] : [' '] });
  return list.map((c) => ({ ...c, problems: c.problems.filter(Boolean) })).map((c) => ({ ...c, ok: !c.problems.length }));
}

/* ---- saving ---- */
/** Written beside the vault first, so a crash in the middle never leaves half a note. */
const put = (path, file) => {
  writeFileSync(hidden('saving.md'), file);
  try {
    renameSync(hidden('saving.md'), join(home, path));
  } catch {
    writeFileSync(join(home, path), file); // another program is just reading it
  }
};
export const know = (id, details) => {
  Object.assign(record(id), details);
  store();
};
/** `sent` is what went online. Anything typed since then counts as a change. */
export const markOnline = (id, details, sent = read(id)) => know(id, { ...details, online: fingerprint(sent) });
export const list = () => {
  scan();
  return Object.entries(records)
    .map(([id, r]) => {
      if (r.gone) return { id, title: r.title || parse(r.path).name, name: parse(r.path).name, gone: true, online: !!r.online, slug: r.slug ?? '', platform: '', edited: '' };
      const d = read(id);
      r.title = d.title;
      return { id, title: d.title || parse(r.path).name, name: parse(r.path).name, platform: d.platform, online: !!d.online, changed: d.changed, sealed: !!d.sealed, slug: d.slug, edited: d.edited };
    })
    .filter((d) => !d.gone || d.online)
    .sort((a, b) => b.edited.localeCompare(a.edited));
};
/** Every sealed card that belongs to a note. */
export const sealedCards = () => Object.values(records).filter((r) => r.sealed && !r.gone).map((r) => r.sealed);
/** What the site says counts: a page or a card that is not there any more is not online. */
export function settle(hasPage, hasCard) {
  scan();
  for (const [id, r] of Object.entries(records)) {
    const there = !!r.slug && hasPage(r.slug);
    if (r.online && !there) know(id, { online: '' });
    if (!r.online && there) know(id, { online: 'other version' });
    if (r.sealed && !hasCard(r.sealed)) know(id, { sealed: '' });
  }
  scan();
}
const byPath = (path) => Object.keys(records).find((id) => records[id].path === path);
export function create({ name = '', text = '', ...properties } = {}) {
  const path = free('', name, '.md');
  put(path, obsidian.change('', { text, type: 'writeup', platform: 'Hack The Box', status: 'active', team: [], techniques: [], ...properties }));
  scan();
  return byPath(path);
}
function rename(id, title) {
  const r = here(id), path = free(slash(dirname(r.path)).replace(/^\.$/, ''), title, '.md', r.path);
  if (path === r.path) return;
  const old = parse(r.path).name, name = parse(path).name;
  move(join(home, r.path), join(home, path));
  know(id, { path });
  // Links in other notes keep working, as they would after a rename in Obsidian.
  for (const other of Object.values(records)) {
    if (other.gone || other.path === path) continue;
    const { file } = readNote(other.path), linked = obsidian.outsideCode(file, (part) => part.replace(/\[\[([^\]|#\\]+)/g, (all, to) => (to.trim().toLowerCase() === old.toLowerCase() ? `[[${name}` : all)), (x) => x);
    if (linked !== file) put(other.path, linked);
  }
}
const clock = () => new Date().toLocaleString('sv').replaceAll(':', '.'); // 2027-01-31 14.35.20
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** `base` is the version the page started from, so writing here and in Obsidian at once never loses either text. */
export function save(id, base, sent) {
  const r = here(id), now = readNote(r.path), draft = read(id);
  if (base !== now.hash) {
    if (!sent.force) throw Object.assign(new Problem('This note was changed somewhere else at the same time.'), { twice: true });
    put(free(dirname(r.path), `${parse(r.path).name} (other version ${clock().slice(11, 16)})`, '.md'), now.file);
  }
  const change = {};
  if (sent.kind !== undefined && sent.kind !== draft.kind) change.type = sent.kind === 'report' ? 'report' : 'writeup';
  if (sent.status !== undefined && sent.status !== (draft.unknown || draft.status) && sent.status in STATUS) change.status = sent.status;
  if (sent.platform !== undefined && sent.platform.trim() !== draft.platform) change.platform = sent.platform.trim().slice(0, 40);
  if (sent.team && !same(words(sent.team), draft.team)) change.team = words(sent.team).slice(0, 12);
  if (sent.techniques && !same(words(sent.techniques), draft.techniques)) change.techniques = words(sent.techniques);
  if (sent.cover !== undefined) change.cover = sent.cover ? `[[${sent.cover}]]` : undefined;
  if (sent.title !== undefined && !draft.ownTitle && sent.title.trim() !== draft.title) {
    const title = sent.title.replace(/\s+/g, ' ').trim();
    rename(id, title);
    const shown = parse(r.path).name; // a file name cannot hold everything a title can
    change.title = title && title !== shown ? title : undefined;
  }
  if (draft.broken && Object.keys(change).length) throw new Problem('The properties at the top of this note cannot be read. Repair them in Obsidian first.');
  const old = now.file.replaceAll('\r\n', '\n'), file = obsidian.change(old, { ...(sent.text !== undefined && { text: sent.text.replaceAll('\r', '') }), ...change });
  if (file !== old) put(r.path, now.file.includes('\r\n') ? file.replaceAll('\n', '\r\n') : file);
  scan();
  const next = read(id);
  if (sent.seen !== undefined) know(id, { seen: sent.seen ? sha(pictureList(next)) : '' });
  if (sent.agreed !== undefined) know(id, { agreed: sent.agreed ? next.team.join() : '' }); // a new name needs a new yes
  return read(id);
}
export function remove(id) {
  const r = here(id);
  if (r.online || r.sealed) throw new Problem('Take it off the site first, then delete it.');
  mkdirSync(hidden('deleted'), { recursive: true });
  move(join(home, r.path), hidden('deleted', `${parse(r.path).name} ${clock()}.md`)); // kept, also without a backup folder
  scan();
}

/* ---- from note to the files the website is built from ---- */
export function entry(d, { published, updated }) {
  const front = { title: d.title, summary: d.summary, kind: d.kind, platform: d.platform, status: d.status, published, ...(updated && { updated }), draft: false, sanitized: true, team: d.team, attack: d.techniques.map(technique).filter((t) => t.id) };
  return `---\n${Object.entries(front).map(([k, v]) => `${k}: ${/^(published|updated)$/.test(k) ? v : JSON.stringify(v)}`).join('\n')}\n---\n\n${d.body.trim()}\n`;
}
export async function writeEntry(d, target, dates) {
  const ready = await Promise.all([...d.files, ...(d.cover ? [[d.cover, 'cover.webp']] : [])].map(async ([path, file]) => [await cleaned(path), file]));
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'index.md'), entry(d, dates));
  for (const [from, file] of ready) copyFileSync(from, join(target, file));
}
/** Writeups that are on the site but have no note here, for example on a new computer. */
export function adopt(only) {
  const site = join(repo, 'src/content/writeups');
  if (!existsSync(site)) return;
  const known = new Set(Object.values(records).filter((r) => !only || !r.gone).map((r) => r.slug));
  for (const slug of readdirSync(site)) {
    const path = join(site, slug, 'index.md');
    if ((only && slug !== only) || known.has(slug) || !existsSync(path)) continue;
    const { frontmatter: f, content } = parseFrontmatter(readFileSync(path, 'utf8')), shots = readdirSync(join(site, slug)).filter((p) => obsidian.PICTURE.test(p));
    const text = `${f.summary}\n\n${obsidian.unlayout(content.trim()).replace(/!\[([^\]]*)\]\(\.\/([a-z0-9-]+\.webp)\)/g, (_, c, p) => `![[${PICTURES}/${slug}/${p}|${c}]]`)}\n`, cover = shots.find((p) => p.startsWith('cover.'));
    const name = f.title.replace(SIGNS, ' ').replace(/\s+/g, ' ').trim();
    const same = Object.entries(records).find(([id, r]) => !r.gone && !r.slug && read(id).title === f.title);
    if (same && !only) {
      know(same[0], { slug, published: new Date(f.published).toISOString().slice(0, 10), online: 'other version' });
      continue;
    }
    for (const p of shots) {
      mkdirSync(join(home, PICTURES, slug), { recursive: true });
      copyFileSync(join(site, slug, p), join(home, PICTURES, slug, p));
    }
    const id = create({ name, text, ...(name !== f.title && { title: f.title }), type: f.kind ?? 'writeup', platform: f.platform, status: f.status, team: f.team ?? [], techniques: (f.attack ?? []).map((t) => `${t.id} ${t.name}`), ...(cover && { cover: `[[${PICTURES}/${slug}/${cover}]]` }) });
    for (const [old, r] of Object.entries(records)) if (r.gone && r.slug === slug) delete records[old]; // the new note takes its place
    know(id, { slug, published: new Date(f.published).toISOString().slice(0, 10) });
    const d = read(id);
    markOnline(id, { seen: sha(pictureList(d)), agreed: d.team.join() });
  }
}

/* ---- backup: every save is copied to a folder of your choice, older copies are kept ---- */
const options = () => json('settings.json', {});
/** The page keeps its key when the program restarts, so an open page can go on saving. */
export const key = () => {
  if (!options().key) keep(hidden('settings.json'), JSON.stringify({ ...options(), key: randomBytes(24).toString('hex') }, null, 2));
  return options().key;
};
const copies = () => options().backup && join(options().backup, 'Writeup drafts backup');
const COPY = /^\d{4}-\d\d-\d\d \d\d\.\d\d(\.\d\d)?( kept)?\.md$/, ID = /^[0-9a-f]{8}$/, LARGE = 50 * 2 ** 20;
/** Copies from the same five minutes belong together. */
const span = (file) => `${file.slice(0, 14)}${Math.floor(+file.slice(14, 16) / 5)}`;
const versions = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => COPY.test(f)).sort() : []);
let last = null;
export function setBackup(folder) {
  const path = resolve(String(folder));
  if (!existsSync(path) || !statSync(path).isDirectory()) throw new Problem('That folder does not exist.');
  if (within(path, repo)) throw new Problem('That folder is inside the public website project. Choose another one.');
  if (within(path, home)) throw new Problem('That folder is inside your drafts folder, so it would not be a second copy. Choose another one.');
  keep(hidden('settings.json'), JSON.stringify({ ...options(), backup: path }, null, 2));
  return backup();
}
/** `keeping` names a note whose copy later ones never replace, for the moment before a restore or a delete. */
export function backup(keeping) {
  const root = copies();
  if (!root) return { folder: '' };
  const state = { folder: options().backup, sameDrive: parse(root).root.toLowerCase() === parse(home).root.toLowerCase() };
  try {
    if (!existsSync(options().backup)) throw new Error('not plugged in');
    scan();
    for (const [id, r] of Object.entries(records)) {
      if (r.gone) continue;
      const to = join(root, id), now = readNote(r.path).file, newest = versions(to).at(-1), apart = id === keeping, file = `${clock()}${apart ? ' kept' : ''}.md`;
      if (!apart && newest && readFileSync(join(to, newest), 'utf8') === now) continue;
      mkdirSync(to, { recursive: true });
      writeFileSync(join(to, 'name.txt'), r.path);
      keep(join(to, file), now);
      // While writing, one copy per five minutes is enough, unless dropping the last one would lose a good part of the text.
      const spare = newest && newest !== file && !apart && !newest.includes('kept') && span(newest) === span(file);
      if (spare && statSync(join(to, newest)).size <= Buffer.byteLength(now) + 200) rmSync(join(to, newest));
    }
    for (const path of files) {
      const from = join(home, path), to = join(root, 'Files', path), { size, mtimeMs } = statSync(from);
      if (size > LARGE) {
        state.large = (state.large ?? 0) + 1;
        continue;
      }
      if (existsSync(to) && statSync(to).size === size && statSync(to).mtimeMs >= mtimeMs) continue;
      mkdirSync(dirname(to), { recursive: true });
      keep(to, readFileSync(from));
    }
    last = new Date().toISOString();
    return { ...state, last };
  } catch {
    return { ...state, missing: true };
  }
}
export function history() {
  const root = copies();
  if (!root || !existsSync(root)) throw new Problem('The backup folder is not available. Is the drive plugged in?');
  return readdirSync(root).filter((id) => ID.test(id)).map((id) => {
    const all = versions(join(root, id)).reverse(), path = existsSync(join(root, id, 'name.txt')) ? readFileSync(join(root, id, 'name.txt'), 'utf8') : 'Untitled.md';
    return all.length && { id, here: Object.hasOwn(records, id) && !records[id].gone, title: parse(path).name, versions: all.map((f) => f.slice(0, -3)) };
  }).filter(Boolean).sort((a, b) => b.versions[0].localeCompare(a.versions[0]));
}
const copyOf = (id, version) => {
  const path = join(copies() ?? '', id, `${version}.md`);
  if (!copies() || !ID.test(id) || !COPY.test(`${version}.md`) || !existsSync(path)) throw new Problem('That copy is not in the backup folder any more.');
  return readFileSync(path, 'utf8');
};
export const look = (id, version) => copyOf(id, version);
/** Brings an older copy back. What was there before is kept as a copy of its own first. */
export function restore(id, version) {
  const old = copyOf(id, version), root = copies();
  // Pictures that were deleted since then come back too.
  const stored = (folder = '') => (existsSync(join(root, 'Files', folder)) ? readdirSync(join(root, 'Files', folder), { withFileTypes: true }) : []).flatMap((f) => (f.isDirectory() ? stored(join(folder, f.name)) : [join(folder, f.name)]));
  for (const file of stored()) {
    if (!obsidian.PICTURE.test(file) || !old.includes(basename(file, extname(file))) || existsSync(join(home, file))) continue;
    mkdirSync(join(home, dirname(file)), { recursive: true });
    copyFileSync(join(root, 'Files', file), join(home, file));
  }
  if (Object.hasOwn(records, id) && !records[id].gone) {
    backup(id);
    put(records[id].path, old);
  } else {
    const path = free('', parse(readFileSync(join(root, id, 'name.txt'), 'utf8')).name, '.md');
    put(path, old);
    records[id] = { ...records[id], path };
  }
  scan();
  backup();
}

/** Calls back shortly after anything in the vault changed, also when Obsidian did it. */
export function watchVault(changed) {
  let timer;
  const watcher = watch(home, { recursive: true }, (_, file) => {
    if (!file || /^\.(workspace|obsidian|trash)/.test(file)) return;
    clearTimeout(timer);
    timer = setTimeout(changed, 120);
  });
  watcher.on('error', () => {});
}
scan();
