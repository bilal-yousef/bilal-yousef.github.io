// Everything the toolbar, the shortcuts and the "/" menu can do to the text.
import { EditorSelection } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { blockAt, codeOf } from './code.js';
import { guess, tidy } from './snippets.js';
import { actions, blank, tableAt, write } from './tables.js';

const change = (view, changes, selection) => {
  view.dispatch({ changes, selection, scrollIntoView: true, userEvent: 'input' });
  view.focus();
  return true;
};

/* ---- around words ---- */
/** Puts marks around the chosen words, or around the word at the cursor. Used again, it takes them away. */
export const wrap = (open, close = open) => (view) => {
  const { state } = view;
  const same = (text) => (open === '*' ? /^(\*|\*{3})$/.test(text) : text.endsWith(open));
  const spec = state.changeByRange((range) => {
    let { from, to } = range;
    if (range.empty) ({ from, to } = state.wordAt(range.head) ?? range);
    while (from < to && /\s/.test(state.sliceDoc(from, from + 1))) from++;
    while (to > from && /\s/.test(state.sliceDoc(to - 1, to))) to--;
    const stars = open === '*' || open === '**', run = (dir) => {
      let n = 0;
      while (state.sliceDoc(dir < 0 ? from - n - 1 : to + n, dir < 0 ? from - n : to + n + 1) === '*') n++;
      return '*'.repeat(n);
    };
    const before = stars ? run(-1) : state.sliceDoc(Math.max(0, from - open.length), from), after = stars ? run(1) : state.sliceDoc(to, to + close.length);
    const n = open.length;
    if (same(before) && (stars ? same(after) : after === close)) return { changes: [{ from: from - n, to: from }, { from: to, to: to + close.length }], range: EditorSelection.range(from - n, to - n) };
    const text = state.sliceDoc(from, to);
    if (text.length > n + close.length && text.startsWith(open) && text.endsWith(close) && !(open === '*' && /^\*\*(?!\*)/.test(text))) return { changes: [{ from, to: from + n }, { from: to - close.length, to }], range: EditorSelection.range(from, to - n - close.length) };
    return { changes: [{ from, insert: open }, { from: to, insert: close }], range: range.empty && from === to ? EditorSelection.cursor(from + n) : EditorSelection.range(from + n, to + n) };
  });
  view.dispatch(state.update(spec, { scrollIntoView: true, userEvent: 'input' }));
  view.focus();
  return true;
};
export const link = (view) => {
  const { from, to } = view.state.selection.main, text = view.state.sliceDoc(from, to), address = /^(https?:\/\/|www\.)\S+$/.test(text);
  return address ? change(view, { from, to, insert: `[](${text})` }, { anchor: from + 1 }) : change(view, { from, to, insert: `[${text}](https://)` }, text ? { anchor: from + text.length + 3, head: from + text.length + 11 } : { anchor: from + 1 });
};
export const footnote = (view) => {
  const { doc, selection } = view.state, all = doc.toString(), pos = selection.main.to;
  let n = 1;
  while (all.includes(`[^${n}]`)) n++;
  const end = `${/\n\[\^\d+\]:.*\s*$/.test(all) ? (all.endsWith('\n') ? '' : '\n') : all.endsWith('\n\n') ? '' : all.endsWith('\n') ? '\n' : '\n\n'}[^${n}]: `, mark = `[^${n}]`;
  return change(view, [{ from: pos, insert: mark }, { from: doc.length, insert: end }], { anchor: doc.length + mark.length + end.length });
};

/* ---- whole lines ---- */
const MARK = /^(\s*)((?:[-*+]|\d+[.)])(?: \[.\])? )?/;
const chosen = (state) => {
  const { from, to } = state.selection.main, a = state.doc.lineAt(from).number, b = state.doc.lineAt(to).number;
  return Array.from({ length: b - a + 1 }, (_, i) => state.doc.line(a + i));
};
const eachLine = (pattern, has, make) => (view) => {
  const lines = chosen(view.state), full = lines.filter((l) => l.text.trim() || lines.length === 1), off = full.every((l) => has.test(l.text));
  const changes = full.map((l, i) => {
    const [all, space] = l.text.match(pattern);
    return { from: l.from + space.length, to: l.from + all.length, insert: off ? '' : make(i) };
  });
  view.dispatch({ changes, scrollIntoView: true, userEvent: 'input' });
  // An empty line gets its mark in front of the cursor.
  const { main } = view.state.selection, line = view.state.doc.lineAt(main.head);
  if (main.empty && main.head < line.from + line.text.match(pattern)[0].length) view.dispatch({ selection: { anchor: line.from + line.text.match(pattern)[0].length } });
  view.focus();
  return true;
};
export const bullets = eachLine(MARK, /^\s*[-*+] (?!\[.\] )/, () => '- ');
export const numbers = eachLine(MARK, /^\s*\d+[.)] /, (i) => `${i + 1}. `);
export const todo = eachLine(MARK, /^\s*[-*+] \[.\] /, () => '- [ ] ');
export const quote = eachLine(/^()(> ?)?/, /^>/, () => '> ');
export const heading = (level) => eachLine(/^()(#{1,6} +)?/, new RegExp(`^#{${level}} `), () => `${'#'.repeat(level)} `);
/** Ticks a task, and makes one of a plain line. */
export const tick = (view) => {
  const lines = chosen(view.state).filter((l) => /^\s*[-*+] \[.\] /.test(l.text));
  if (!lines.length) return todo(view);
  const all = lines.every((l) => !/\[ \]/.test(l.text.match(/\[.\]/)[0]));
  return change(view, lines.map((l) => ({ from: l.from + l.text.indexOf('[') + 1, to: l.from + l.text.indexOf('[') + 2, insert: all ? ' ' : 'x' })));
};

/* ---- blocks on lines of their own ---- */
/** Selects `select` afterwards, or puts the cursor where `|` would be when it is a number. */
export function block(view, text, select = text.length) {
  const { doc, selection } = view.state, { from, to } = selection.main, before = doc.sliceString(0, from), after = doc.sliceString(to);
  const lead = !before.trim() ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n', tail = after.startsWith('\n\n') ? '' : !after.trim() ? (after ? '' : '\n') : after.startsWith('\n') ? '\n' : '\n\n';
  const at = from + lead.length, place = typeof select === 'number' ? { anchor: at + select } : { anchor: at + text.indexOf(select), head: at + text.indexOf(select) + select.length };
  return change(view, { from, to, insert: lead + text + tail }, place);
}
const selected = (view) => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to).replace(/^\n+|\s+$/g, '');
export const divider = (view) => block(view, '---', 3) && move(view, 2);
const move = (view, by) => {
  view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, view.state.selection.main.head + by) } });
  return true;
};
export const event = (view) => block(view, '## 10:25:41 What happened', '10:25:41');
export const callout = (kind) => (view) => {
  const text = selected(view);
  return block(view, `> [!${kind}] Title\n${(text || 'Text').split('\n').map((l) => `> ${l}`.trimEnd()).join('\n')}`, 'Title');
};
/** Longer than any row of backticks inside, so code can never end its own block. */
const fenceFor = (text) => '`'.repeat(Math.max(3, ...(text.match(/`+/g) ?? []).map((t) => t.length + 1)));
export const evidence = (view) => {
  const text = selected(view) || 'Paste the log lines here', fence = fenceFor(text);
  return block(view, `${fence}text title="Where this comes from"\n${text}\n${fence}`, 'Where this comes from');
};
/** Starts a code block, or changes the language of the one the cursor is in. */
export const code = (language) => (view) => {
  const here = blockAt(view.state);
  if (here) {
    const old = here.info?.text.match(/^[^\s{]*/)[0] ?? '', from = here.info?.from ?? here.markEnd;
    return change(view, { from, to: from + old.length, insert: language });
  }
  const text = selected(view), fence = fenceFor(text);
  return block(view, `${fence}${language}\n${text}\n${fence}`, fence.length + language.length + 1 + text.length);
};
/** The language the menu offers first. */
export const likely = (view) => {
  const here = blockAt(view.state);
  return guess(here ? codeOf(view.state, here).text : selected(view));
};
export const label = (view) => {
  const here = blockAt(view.state);
  if (!here) return false;
  const old = here.open.text.match(/title="([^"]*)"/), at = here.open.from + (old?.index ?? 0) + 7;
  if (old) return change(view, [], { anchor: at, head: at + old[1].length });
  const word = here.info?.text.match(/^[^\s{]*/)[0] ?? '', from = (here.info?.from ?? here.markEnd) + word.length, text = `${word ? '' : 'text'} title="Where this comes from"`;
  return change(view, { from, insert: text }, { anchor: from + text.length - 22, head: from + text.length - 1 });
};
/** Words light up by themselves. Several lines, or words with quote marks, light up as whole lines. */
export const light = (view) => {
  const here = blockAt(view.state), { from, to } = view.state.selection.main;
  if (!here) return wrap('==')(view);
  const word = view.state.selection.main.empty ? view.state.wordAt(from) : { from, to };
  if (!word || word.from <= here.open.to) return false;
  const text = view.state.sliceDoc(word.from, word.to), row = (p) => view.state.doc.lineAt(p).number - here.open.number, [a, b] = [row(word.from), row(word.to - (text.endsWith('\n') ? 1 : 0))];
  if (!text.trim()) return false;
  const mark = a === b && !text.includes('"') ? ` mark="${text.trim().replaceAll('\\', '\\\\')}"` : ` {${a === b ? a : `${a}-${b}`}}`, at = here.open.to, needs = here.info ? '' : 'text';
  if (here.open.text.includes(mark)) return change(view, { from: here.open.from + here.open.text.indexOf(mark), to: here.open.from + here.open.text.indexOf(mark) + mark.length });
  return change(view, { from: at, insert: needs + mark });
};
export const canTidy = (view) => {
  const here = blockAt(view.state), name = here?.info?.text.match(/^[^\s{]*/)[0].toLowerCase();
  return { json: 'json', jsonc: 'json', xml: 'xml', evtx: 'xml', html: 'xml' }[name];
};
export const tidyCode = (view) => {
  const here = blockAt(view.state), kind = canTidy(view);
  if (!here || !kind) return false;
  const { from, to, text } = codeOf(view.state, here), neat = tidy[kind](text);
  return neat === undefined ? false : change(view, { from, to, insert: neat }, { anchor: from });
};

/* ---- tables ---- */
export const tableHere = (state) => {
  const pos = state.selection.main.head;
  if (!state.doc.lineAt(pos).text.includes('|') || blockAt(state, pos)) return;
  return tableAt(state.doc.toString(), pos);
};
const put = (view, t) => {
  const { text, spot } = write(t), [a, b] = spot(t.row, t.col);
  return change(view, { from: t.from, to: t.to, insert: text }, { anchor: t.from + a, head: t.from + b });
};
export const table = (name) => (view) => {
  const t = tableHere(view.state);
  return !!t && actions[name](t) !== false && put(view, t);
};
/** Enter goes to the next row. In an empty last row it leaves the table. */
export const tableEnter = (view) => {
  const t = tableHere(view.state);
  if (!t || !view.state.selection.main.empty && t.row < 0) return false;
  if (t.row && t.row === t.rows.length - 1 && t.rows[t.row].every((c) => !c)) {
    t.rows.pop();
    const { text } = write(t), after = view.state.sliceDoc(t.to, t.to + 2), gap = after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    return change(view, { from: t.from, to: t.to, insert: text + gap }, { anchor: t.from + text.length + 2 });
  }
  actions.below(t);
  return put(view, t);
};
export const newTable = (cols, rows) => (view) => insertTable(view, blank(cols, rows));
export const insertTable = (view, t) => {
  const { text, spot } = write(t);
  return block(view, text, spot(0, 0)[0]);
};

export const inCodeAt = (state, pos) => !!blockAt(state, pos) || /^(InlineCode|CodeText|CodeMark)$/.test(syntaxTree(state).resolveInner(pos, 1).name);
