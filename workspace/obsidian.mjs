// Obsidian writes a few things its own way. This turns a note into what the website understands.
// Every line stays on its own line, so "Line 12" means the same line in the note.
import { parseDocument } from 'yaml';

const blankLines = (text) => text.replace(/[^\n]/g, '');

/** Calls `plain` for everything that is not code. Comments are dropped here: what is inside %% %% must never go online. */
export function outsideCode(text, plain, comment = blankLines) {
  const next = /(?<=^|\n)([ \t>]*)(`{3,}|~{3,})[^\n]*|%%|<!--|`+/g;
  let out = '', from = 0, m;
  const upTo = (end, as = (x) => x) => {
    out += as(text.slice(from, end));
    from = next.lastIndex = end;
  };
  while ((m = next.exec(text))) {
    const at = m.index, after = at + m[0].length;
    if (at > from) upTo(at, plain);
    if (m[2]) {
      const close = new RegExp(`\\n[ \\t>]*${m[2][0]}{${m[2].length},}(?=[ \\t]*(?:\\n|$))`, 'g');
      close.lastIndex = after;
      const end = close.exec(text);
      upTo(end ? end.index + end[0].length : text.length);
    } else if (m[0] === '%%') {
      const end = text.indexOf('%%', after);
      upTo(end < 0 ? text.length : end + 2, comment);
    } else if (m[0] === '<!--') {
      const end = text.indexOf('-->', after);
      upTo(end < 0 ? after : end + 3, end < 0 ? plain : comment);
    } else {
      const close = new RegExp(`(?<!\`)\`{${m[0].length}}(?!\`)`, 'g');
      close.lastIndex = after;
      const end = close.exec(text), found = end && !/\n\s*\n/.test(text.slice(after, end.index));
      upTo(found ? end.index + end[0].length : after);
    }
  }
  return out + plain(text.slice(from));
}

const SIZE = /^\d+(x\d+)?$/;
export const PICTURE = /\.(png|jpe?g|webp|avif|gif|svg|tiff?)$/i;
/** ![[shot.png|Caption|400]]   or   ![Caption](shot.png "Caption") */
const EMBED = /!\[\[([^\]|#\\]+)(?:#[^\]|\\]*)?((?:\\?\|[^\]|\\]*)*)\]\]|!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"([^"]*)")?\s*\)/g;
const decode = (path) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};
/**
 * `picture(ref)` gives the file name a picture gets on the site, or nothing when it is not in the vault.
 * `page(name)` gives the address of another note when that note is online.
 */
export function toSite(text, { picture, page }) {
  const pictures = [], problems = [];
  const show = (ref, caption) => {
    const words = caption.trim().replace(/[[\]]/g, '');
    if (/^https?:/i.test(ref)) problems.push('A picture comes from another website. Save it here instead.');
    else if (!PICTURE.test(ref)) problems.push(`${ref} is not a picture, so the site cannot show it.`);
    else {
      const file = picture(ref);
      pictures.push({ ref, file, caption: words });
      if (file) return `![${words}](./${file})`;
    }
    return `*Missing: ${ref.replace(/[*_]/g, '')}*`;
  };
  const link = (name, words) => {
    const url = name && page(name);
    return url ? `[${words}](${url})` : words;
  };
  const body = outsideCode(text, (part) =>
    part
      .replace(EMBED, (_, ref, rest, alt, angled, path, title) =>
        ref
          ? show(ref.trim(), rest.split(/\\?\|/).filter((p) => p && !SIZE.test(p.trim()))[0] ?? '')
          : show(decode(angled ?? path), title || alt.split('|').filter((p) => !SIZE.test(p.trim()))[0] || ''),
      )
      .replace(/(?<!!)\[\[([^\]|#\\]*)(#[^\]|\\]*)?(?:\\?\|([^\]]*))?\]\]/g, (_, name, place, words) => link(name.trim(), words || name.trim() || place?.replace(/^#\^?/, '') || ''))
      .replace(/(?<!!)\[([^\]]+)\]\((?![a-z]+:|#|\/)([^)\s]+?)\.md(?:#[^)]*)?\)/gi, (_, words, name) => link(decode(name).split('/').pop(), words))
      .replace(/[ \t]\^[a-z0-9-]+[ \t]*$/gim, ''),
  );
  return { body, pictures, problems };
}

/** In Obsidian a new line is a new line, and a picture on its own line stands alone. Plain Markdown wants that said. */
export const layout = (text) =>
  outsideCode(text, (part) =>
    part
      .replace(/(?<=^|\n)(!\[[^\]\n]*\]\([^)\n]*\))[ \t]*(?=\n|$)/g, '\n$1\n')
      .replace(/[ \t]*\n(?=[ \t]*\S|$)/g, '  \n')
      .replace(/(?<=\n)[ \t]+(?=\n)/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/ +\n\n/g, '\n\n'),
  );
/** And back again, for a page that becomes a note. */
export const unlayout = (text) => outsideCode(text, (part) => part.replace(/ {2}\n/g, '\n'));

/* ---- the properties at the top of a note ---- */
const HEAD = /^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?---[ \t]*(?:\r?\n|$)/;
export function open(file) {
  const head = file.match(HEAD), doc = parseDocument(head?.[1] ?? ''), broken = doc.errors.length > 0;
  const values = broken ? {} : (doc.toJS() ?? {});
  return { text: file.slice(head?.[0].length ?? 0), values: typeof values === 'object' && !Array.isArray(values) ? values : {}, broken };
}
/** Changes only the given properties. Everything else in the note stays as it was typed. */
export function change(file, { text, ...changes }) {
  const head = file.match(HEAD), old = file.slice(head?.[0].length ?? 0), body = text ?? old;
  const list = Object.entries(changes);
  if (!list.length) return `${head?.[0] ?? ''}${body}`;
  const doc = parseDocument(head?.[1] ?? '');
  for (const [key, value] of list) value === undefined ? doc.delete(key) : doc.set(key, Array.isArray(value) ? doc.createNode(value, { flow: !value.length }) : value);
  const lines = doc.contents?.items?.length ? doc.toString({ lineWidth: 0 }) : '';
  return `---\n${lines}---\n${body}`;
}
