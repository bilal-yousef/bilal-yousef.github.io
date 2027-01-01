// How plain writing becomes a page. The website and the workspace preview both use this, so they always match.
import { satteri } from '@astrojs/markdown-satteri';
import { bundledLanguagesInfo } from 'shiki/langs';
import suricata from '../grammars/suricata.json' with { type: 'json' };
import theme from '../grammars/theme.json' with { type: 'json' };
import yara from '../grammars/yara.json' with { type: 'json' };

const el = (tagName, properties, ...children) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });
const stroke = { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'aria-hidden': 'true' };

/** Grammars that the colouring library does not have. */
export const extra = [yara, suricata];
/** Short names people use, and what they are coloured as. */
export const alias = { kql: 'kusto', spl: 'splunk', 'splunk-spl': 'splunk', nasm: 'asm', sigma: 'yaml', ps: 'powershell', snort: 'suricata', evtx: 'xml', registry: 'reg', plain: 'text', txt: 'text', output: 'text' };
export const languages = {
  ...Object.fromEntries(bundledLanguagesInfo.flatMap((l) => [l.id, ...(l.aliases ?? [])].map((id) => [id, l.name]))),
  ...{ bash: 'Bash', sh: 'Shell', kusto: 'KQL', kql: 'KQL', splunk: 'Splunk', spl: 'Splunk', sigma: 'Sigma rule', yara: 'YARA rule', suricata: 'Suricata rule', snort: 'Snort rule', reg: 'Registry', registry: 'Registry', evtx: 'Event XML', log: 'Log', bat: 'Batch', batch: 'Batch', cmd: 'Batch', 'splunk-spl': 'Splunk', asm: 'Assembly', nasm: 'Assembly' },
};
/** The name shown on a code block. Plain text has none. */
export const languageName = (lang = '') => (['text', 'plaintext', 'plain', 'txt', 'output', ''].includes(lang) ? '' : (languages[lang] ?? lang));

/**
 * Evidence blocks: ```text title="Security, event 4688" {2} mark="powershell.exe"
 * The title becomes the label, {2} lights a line, each mark lights those words.
 */
const evidence = {
  name: 'evidence',
  preprocess(code, options) {
    const raw = this.options.meta?.__raw ?? '';
    options.decorations ??= [];
    for (const [, want] of raw.matchAll(/mark="([^"]+)"/g))
      for (let at = code.indexOf(want); at > -1; at = code.indexOf(want, at + want.length))
        options.decorations.push({ start: at, end: at + want.length, tagName: 'mark', properties: {} });
  },
  line(node, n) {
    const spec = (this.options.meta?.__raw ?? '').match(/\{([\d,\s-]+)\}/)?.[1];
    const hit = spec?.split(',').some((part) => {
      const [from, to = from] = part.split('-').map(Number);
      return n >= from && n <= to;
    });
    if (hit) this.addClassToHast(node, 'hl');
  },
  root(root) {
    const pre = root.children[0];
    // Astro replaces a language it does not know with plain text, and keeps what was written in data-language.
    const language = languageName(this.options.lang);
    const title = (this.options.meta?.__raw ?? '').match(/title="([^"]+)"/)?.[1];
    Object.assign(pre.properties, { tabindex: '0', role: 'region', 'aria-label': title ?? (language || 'Output') });
    delete pre.properties.style;
    root.children = [el('figure', { class: 'ev' }, el('figcaption', {}, el('span', {}, text(title ?? (language || 'Output'))), ...(title && language ? [el('small', {}, text(language))] : []), el('button', { type: 'button' }, text('Copy'))), pre)];
  },
};

/** A picture alone on a line becomes a screenshot that can be enlarged. ![What it shows](file.webp "Caption") */
const screenshots = {
  name: 'screenshots',
  element: {
    filter: ['p'],
    visit(node, ctx) {
      const inside = node.children.filter((c) => c.type !== 'text' || c.value.trim());
      if (inside.length !== 1 || inside[0].tagName !== 'img') return;
      const { title, ...props } = inside[0].properties;
      const caption = title || props.alt || 'Screenshot';
      ctx.replaceNode(
        node,
        el(
          'figure',
          { class: 'shot' },
          el(
            'button',
            { type: 'button', 'aria-label': `Enlarge: ${caption}` },
            el('img', props),
            el('svg', { viewBox: '0 0 18 18', ...stroke }, el('path', { d: 'M11 2h5v5M16 2l-5.5 5.5M7 16H2v-5M2 16l5.5-5.5' })),
          ),
          el('figcaption', {}, text(caption)),
        ),
      );
    },
  },
};

const tables = {
  name: 'tables',
  element: {
    filter: ['table'],
    visit: (node, ctx) => ctx.replaceNode(node, el('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Table' }, node)),
  },
};

const links = {
  name: 'links',
  element: {
    filter: ['a'],
    visit(node, ctx) {
      if (!/^https?:/.test(node.properties.href ?? '')) return;
      ctx.setProperty(node, 'target', '_blank');
      ctx.setProperty(node, 'rel', 'noopener noreferrer');
    },
  },
};

/* ---- the parts of Markdown that Obsidian adds ---- */
/** ==lit words== may hold other formatting, so the two ends can sit in different pieces of text. */
const highlights = {
  name: 'highlights',
  element: {
    filter: ['p', 'li', 'td', 'th', 'h2', 'h3', 'h4'],
    visit(node, ctx) {
      if (!node.children.some((c) => c.type === 'text' && c.value.includes('=='))) return;
      const done = [];
      let open = null; // what was collected since an opening ==
      for (const child of node.children) {
        if (child.type !== 'text') {
          (open ?? done).push(child);
          continue;
        }
        child.value.split(/(==)/).forEach((piece, i, all) => {
          if (piece !== '==') return piece && (open ?? done).push(text(piece));
          const before = all[i - 1] ?? '', after = all[i + 1] ?? '';
          if (open && !/\s$/.test(before)) {
            done.push(el('mark', {}, ...open));
            open = null;
          } else if (!open && !/^\s/.test(after) && !/[=!<>\w]$/.test(before)) open = [];
          else (open ?? done).push(text('=='));
        });
      }
      if (open) done.push(text('=='), ...open);
      if (done.some((c) => c.tagName === 'mark')) ctx.replaceNode(node, el(node.tagName, node.properties, ...done));
    },
  },
};

/** > [!warning] Title   becomes a marked box. A minus behind it, [!warning]-, folds it. */
const KINDS = { note: 'note', info: 'note', abstract: 'note', summary: 'note', tldr: 'note', todo: 'note', example: 'note', quote: 'note', cite: 'note', tip: 'tip', hint: 'tip', important: 'tip', success: 'tip', check: 'tip', done: 'tip', question: 'question', help: 'question', faq: 'question', warning: 'warning', caution: 'warning', attention: 'warning', danger: 'danger', error: 'danger', bug: 'danger', failure: 'danger', fail: 'danger', missing: 'danger' };
const SIGNS = {
  note: 'M9 8v5M9 5.2v.1M9 1.8a7.2 7.2 0 1 0 0 14.4A7.2 7.2 0 0 0 9 1.8z',
  tip: 'M5 9.4l2.7 2.7L13 6.6M9 1.8a7.2 7.2 0 1 0 0 14.4A7.2 7.2 0 0 0 9 1.8z',
  question: 'M6.9 7a2.1 2.1 0 1 1 3 1.9c-.6.3-.9.7-.9 1.3M9 12.7v.1M9 1.8a7.2 7.2 0 1 0 0 14.4A7.2 7.2 0 0 0 9 1.8z',
  warning: 'M9 7v3.6M9 13v.1M9 2.2L1.8 15.3h14.4z',
  danger: 'M6.4 6.4l5.2 5.2M11.6 6.4l-5.2 5.2M9 1.8a7.2 7.2 0 1 0 0 14.4A7.2 7.2 0 0 0 9 1.8z',
};
const callouts = {
  name: 'callouts',
  element: {
    filter: ['blockquote'],
    visit(node, ctx) {
      const body = node.children.filter((c) => c.type !== 'text' || c.value.trim());
      const [first, ...rest] = body, start = first?.tagName === 'p' && first.children[0];
      const [all, type, fold] = (start?.type === 'text' && start.value.match(/^\[!([\w-]+)\]([+-]?)[ \t]*/)) || [];
      if (!all) return;
      // The title ends at the first line break. What follows in the same paragraph is already the text.
      const title = [], lines = [];
      let inTitle = true;
      for (const [i, child] of first.children.entries()) {
        const value = child.type === 'text' ? (i ? child.value : child.value.slice(all.length)) : null;
        const at = inTitle && value !== null ? value.indexOf('\n') : -1;
        if (at > -1 || child.tagName === 'br') {
          if (value?.slice(0, at)) title.push(text(value.slice(0, at)));
          if (value?.slice(at + 1)) lines.push(text(value.slice(at + 1)));
          if (!inTitle) lines.push(child);
          inTitle = false;
        } else if (value !== '') (inTitle ? title : lines).push(value === null ? child : text(value));
      }
      const kind = KINDS[type.toLowerCase()] ?? 'note';
      const head = [el('svg', { viewBox: '0 0 18 18', ...stroke }, el('path', { d: SIGNS[kind] })), el('span', {}, ...(title.length ? title : [text(type[0].toUpperCase() + type.slice(1).toLowerCase())]))];
      const inner = [...(lines.length ? [el('p', {}, ...lines)] : []), ...rest], props = { class: 'callout', 'data-kind': kind };
      ctx.replaceNode(node, fold ? el('details', fold === '+' ? { ...props, open: true } : props, el('summary', {}, ...head), ...inner) : el('div', props, el('p', { class: 'head' }, ...head), ...inner));
    },
  },
};

/** - [x] done   becomes a drawn box. A real checkbox would promise that it can be clicked. */
const tasks = {
  name: 'tasks',
  element: {
    filter: ['input'],
    visit: (node, ctx) => ctx.replaceNode(node, el('span', { class: 'box', role: 'img', 'aria-label': node.properties.checked ? 'Done:' : 'To do:', ...(node.properties.checked && { 'data-done': '' }) })),
  },
};

/** Pasted HTML is shown as text and never run. Evidence often contains someone else's code. */
const noHtml = {
  name: 'no-html',
  html(node, ctx) {
    if (/^<!--[\s\S]*-->$/.test(node.value.trim())) return ctx.removeNode(node);
    const shown = { type: 'text', value: node.value };
    ctx.replaceNode(node, ctx.parent(node)?.type === 'root' ? { type: 'paragraph', children: [shown] } : shown);
  },
};

export const markdown = {
  processor: satteri({ mdastPlugins: [noHtml], hastPlugins: [callouts, highlights, tasks, screenshots, tables, links], features: { gfm: { footnotes: { label: 'Notes' } } } }),
  smartypants: false, // would turn --flags into dashes
  shikiConfig: { theme, langs: extra, langAlias: alias, transformers: [evidence] },
};

/* ---- the attack timeline ---- */
const TIME = /^(?:(\d{4}-\d{2}-\d{2})\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s+(.+)$/s;
const two = (n) => String(n).padStart(2, '0');
const plain = (html) => html.replace(/<[^>]+>/g, '');

const gap = (s) => {
  const parts = [
    [Math.floor(s / 86400), 'd'],
    [Math.floor(s / 3600) % 24, 'h'],
    [Math.floor(s / 60) % 60, 'min'],
    [s % 60, 's'],
  ];
  return parts
    .filter(([n]) => n)
    .slice(0, 2)
    .map(([n, unit]) => `${n} ${unit}`)
    .join(' ');
};

/**
 * Splits a rendered page at its headings. A heading that starts with a time becomes an event:
 * ## 10:25:41 A hidden PowerShell starts      or, for cases that run over days:  ## 2026-03-01 10:25 ...
 */
export function story(html) {
  const headings = [];
  let last = null;
  const body = html
    .replace(/<section data-footnotes[^>]*>([\s\S]*)<\/section>\s*$/, '$1')
    .split(/(?=<h2[ >])/)
    .map((part) => {
      const head = part.match(/^<h2(?:[^>]*? id="([^"]*)")?[^>]*>([\s\S]*?)<\/h2>/);
      if (!head) return part.trim() && `<section>${part}</section>`;
      const [all, id, inner] = head;
      const time = inner.trim().match(TIME);
      const rest = part.slice(all.length);
      if (!time) {
        headings.push({ id, label: plain(inner) });
        return `<section id="${id}"><h2>${inner}</h2>${rest}</section>`;
      }
      const [, date, h, m, s, label] = time;
      const clock = [h, m, ...(s ? [s] : [])].map((n) => two(+n)).join(':');
      let at = (date ? Date.parse(date) / 1000 : Math.floor((last?.at ?? 0) / 86400) * 86400) + h * 3600 + m * 60 + +(s ?? 0);
      if (!date && last && at < last.at) at += 86400; // past midnight
      if (last) last.gap = gap(at - last.at) && `${gap(at - last.at)} later`;
      last = { id, label: plain(label), at, clock, date };
      headings.push(last);
      return `<section id="${id}" data-at="${at}"><h2><time>${date ? `${date} ` : ''}${clock}</time>${label}</h2>${rest}</section>`;
    })
    .join('');
  const events = headings.filter((e) => e.at !== undefined);
  return { body, headings, events: events.length > 1 ? events : [] };
}
