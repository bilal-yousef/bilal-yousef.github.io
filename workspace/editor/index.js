// The writing field of the workspace: Markdown as Obsidian writes it, with a tool for everything.
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, startCompletion } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentLess, indentMore } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Annotation, EditorState, Prec } from '@codemirror/state';
import { Decoration, EditorView, MatchDecorator, ViewPlugin, drawSelection, dropCursor, keymap, placeholder } from '@codemirror/view';
import { Tag, tags as t } from '@lezer/highlight';
import { blockAt, codeColours } from './code.js';
import { fromCells } from './tables.js';
import * as tools from './tools.js';
import { toolbar } from './toolbar.js';

/* ---- what Obsidian adds to Markdown ---- */
const lit = Tag.define(), note = Tag.define();
const Lit = { resolve: 'Lit', mark: 'LitMark' };
const obsidian = {
  defineNodes: [{ name: 'Lit', style: { 'Lit/...': lit } }, { name: 'LitMark', style: t.processingInstruction }, { name: 'NoteLink', style: note }],
  parseInline: [
    {
      name: 'Lit',
      after: 'Emphasis',
      parse(cx, next, pos) {
        if (next !== 61 || cx.char(pos + 1) !== 61) return -1;
        const before = cx.slice(Math.max(cx.offset, pos - 1), pos), after = cx.slice(pos + 2, pos + 3);
        return cx.addDelimiter(Lit, pos, pos + 2, !!after && !/\s/.test(after), !!before && !/\s/.test(before));
      },
    },
    {
      name: 'NoteLink',
      before: 'Link',
      parse(cx, next, pos) {
        const found = (next === 91 || next === 33) && cx.slice(pos, cx.end).match(/^!?\[\[[^\]\n]+\]\]/);
        return found ? cx.addElement(cx.elt('NoteLink', pos, pos + found[0].length)) : -1;
      },
    },
  ],
};
/** Private remarks look private. They may run over several lines. */
const hush = Decoration.mark({ class: 'cm-private' });
const remarks = (view) => {
  const found = [];
  for (const m of view.state.doc.toString().matchAll(/%%[\s\S]*?(?:%%|$)/g)) if (m[0].length > 2 && !tools.inCodeAt(view.state, m.index + 1)) found.push(hush.range(m.index, m.index + m[0].length));
  return Decoration.set(found);
};
const privately = ViewPlugin.fromClass(class {
  constructor(view) {
    this.decorations = remarks(view);
  }
  update(u) {
    if (u.docChanged || u.viewportChanged) this.decorations = remarks(u.view);
  }
}, { decorations: (p) => p.decorations });
const lineClass = (regexp, name) => {
  const maker = new MatchDecorator({ regexp, decorate: (add, from, to, m, view) => add(view.state.doc.lineAt(from).from, view.state.doc.lineAt(from).from, name(m)) });
  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.decorations = maker.createDeco(view);
    }
    update(u) {
      this.decorations = maker.updateDeco(u, this.decorations);
    }
  }, { decorations: (p) => p.decorations });
};
const calloutLines = lineClass(/^(?:>\s?)+\[!([\w-]+)\].*$/gm, () => Decoration.line({ class: 'cm-callout' }));
const tableLines = lineClass(/^(?:>\s?)*\s*\|.*$/gm, () => Decoration.line({ class: 'cm-tablerow' }));

const look = HighlightStyle.define([
  { tag: t.heading1, class: 'cm-h1' }, { tag: t.heading2, class: 'cm-h2' }, { tag: [t.heading3, t.heading4, t.heading5, t.heading6], class: 'cm-h3' },
  { tag: t.strong, class: 'cm-strong' }, { tag: t.emphasis, class: 'cm-em' }, { tag: t.strikethrough, class: 'cm-strike' }, { tag: lit, class: 'cm-lit' },
  { tag: t.monospace, class: 'cm-mono' }, { tag: [t.link, note], class: 'cm-a' }, { tag: t.url, class: 'cm-quiet' },
  { tag: [t.processingInstruction, t.contentSeparator, t.labelName], class: 'cm-quiet' }, { tag: t.quote, class: 'cm-quote' },
]);

/* ---- suggestions while typing ---- */
const option = (label, run, detail) => ({ label, detail, apply: (view, _, from, to) => {
  view.dispatch({ changes: { from: from - 1, to } });
  run(view);
} });
const suggest = (given) => (cx) => {
  const line = cx.state.doc.lineAt(cx.pos), before = line.text.slice(0, cx.pos - line.from), after = line.text.slice(cx.pos - line.from);
  const fence = before.match(/^([\s>]*)(`{3,})([\w#+-]*)$/);
  if (fence) {
    const block = blockAt(cx.state), opens = block?.open.from === line.from;
    if (!opens) return null;
    return {
      from: cx.pos - fence[3].length,
      options: given.languages().map(({ id, name, more }, i) => ({
        label: id, detail: name, boost: more ? -50 : 50 - i,
        apply(view, _, from, to) {
          const close = block.closed ? '' : `\n${fence[1]}\n${fence[1]}${fence[2]}`;
          view.dispatch({ changes: { from, to, insert: id + close }, selection: { anchor: from + id.length + (close ? 1 + fence[1].length : 0) } });
        },
      })),
    };
  }
  if (tools.inCodeAt(cx.state, cx.pos)) return null;
  const ref = before.match(/(!?)\[\[([^\]|]*)$/);
  if (ref) {
    const picture = !!ref[1], list = picture ? given.pictures() : given.notes();
    return {
      from: cx.pos - ref[2].length,
      options: list.map((name) => ({
        label: name,
        apply(view, _, from, to) {
          const end = to + (after.startsWith(']]') ? 2 : 0), text = `${name}${picture ? '|' : ''}]]`;
          view.dispatch({ changes: { from, to: end, insert: text }, selection: { anchor: from + text.length - (picture ? 2 : 0) } });
        },
      })),
    };
  }
  const slash = before.match(/^\s*\/([\w ]*)$/);
  if (slash) return { from: cx.pos - slash[1].length, options: given.commands().map((c, i) => ({ ...option(c.name, c.run, c.detail), boost: 50 - i })) };
  return null;
};

/* ---- pasting ---- */
const paste = (given) => EditorView.domEventHandlers({
  paste(e, view) {
    const data = e.clipboardData, files = [...data.files].filter((f) => f.type.startsWith('image/')), text = data.getData('text/plain');
    // Text copied from Word also carries a picture of itself. The text is what is wanted then.
    if (files.length && !text) {
      given.pictureFiles(files);
      return e.preventDefault(), true;
    }
    const html = data.getData('text/html');
    if (!/<table/i.test(html) || blockAt(view.state)) return false;
    const page = new DOMParser().parseFromString(html, 'text/html'), all = page.querySelectorAll('table');
    // Only when the table is all there is. Otherwise the words around it would be lost.
    const rest = page.body.cloneNode(true);
    rest.querySelectorAll('table, style').forEach((x) => x.remove());
    const cells = [...(all[0]?.rows ?? [])].map((r) => [...r.cells].map((c) => c.textContent));
    if (all.length !== 1 || rest.textContent.trim() || cells.length < 2 || Math.max(...cells.map((r) => r.length)) < 2) return false;
    tools.insertTable(view, { ...fromCells(cells), row: 0, col: 0 });
    return e.preventDefault(), true;
  },
  dragover: (e, view) => void (e.dataTransfer.types.includes('Files') && (e.preventDefault(), view.dom.classList.add('over'))),
  dragleave: (_, view) => void view.dom.classList.remove('over'),
  drop(e, view) {
    view.dom.classList.remove('over');
    if (!e.dataTransfer.files.length) return false;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos !== null) view.dispatch({ selection: { anchor: pos } });
    given.pictureFiles([...e.dataTransfer.files]);
    return e.preventDefault(), true;
  },
});

const fromOutside = Annotation.define();
/**
 * `given` is what the page provides: changed(), moved(), pictureFiles(files), choosePicture(), and lists of notes, pictures and languages.
 */
export function createEditor({ parent, bar, strip, nonce, ...given }) {
  const commands = toolbar({ bar, strip, given, view: () => view });
  const keys = commands.filter((c) => c.key).map((c) => ({ key: c.key, run: (v) => (c.run(v), true), preventDefault: true }));
  const extensions = [
    EditorView.cspNonce.of(nonce),
    EditorState.phrases.of({ next: 'Next', previous: 'Previous', all: 'All', regexp: 'pattern', 'by word': 'whole word' }),
    history(), drawSelection(), dropCursor(), closeBrackets(), highlightSelectionMatches(), search({ top: true }), EditorView.lineWrapping,
    Prec.highest(EditorState.languageData.of(() => [{ closeBrackets: { brackets: ['(', '[', '{'] } }])),
    markdown({ base: markdownLanguage, extensions: [obsidian] }),
    syntaxHighlighting(look), codeColours, privately, calloutLines, tableLines,
    autocompletion({ override: [suggest({ ...given, commands: () => commands.filter((c) => c.slash) })], icons: false }),
    Prec.high(keymap.of([
      ...keys,
      { key: 'Tab', run: tools.table('next'), shift: tools.table('previous') },
      { key: 'Enter', run: tools.tableEnter },
    ])),
    keymap.of([...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, { key: 'Tab', run: indentMore, shift: indentLess }, ...defaultKeymap]),
    placeholder('One or two sentences about what happened. They become the summary.\n\nType / for tables, code, screenshots and everything else.'),
    EditorView.contentAttributes.of({ 'aria-label': 'Text', spellcheck: 'true', tabindex: '0' }),
    paste(given),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && !u.transactions.some((tr) => tr.annotation(fromOutside))) given.changed();
      if (u.docChanged || u.selectionSet) given.moved();
    }),
  ];
  const view = new EditorView({ parent, state: EditorState.create({ extensions }) });
  return {
    view,
    get text() {
      return view.state.doc.toString();
    },
    /** Another note: a fresh start, so Ctrl+Z never brings back the text of the one before. */
    open(text) {
      view.setState(EditorState.create({ doc: text, extensions }));
      given.moved();
    },
    /** The same note, changed in Obsidian. Only the part that differs is replaced, so the cursor stays where it was. */
    refresh(text) {
      const old = this.text;
      if (old === text) return;
      let a = 0, b = 0;
      while (a < old.length && a < text.length && old[a] === text[a]) a++;
      while (b < old.length - a && b < text.length - a && old.at(-1 - b) === text.at(-1 - b)) b++;
      view.dispatch({ changes: { from: a, to: old.length - b, insert: text.slice(a, text.length - b) }, annotations: fromOutside.of(true) });
    },
    jump(line) {
      const at = view.state.doc.line(Math.min(line, view.state.doc.lines));
      view.dispatch({ selection: { anchor: at.from, head: at.to }, effects: EditorView.scrollIntoView(at.from, { y: 'center' }) });
      view.focus();
    },
    pictures(names) {
      for (const name of names) tools.block(view, `![[${name}|]]`, name.length + 4);
    },
    /** How many events come before the cursor, for the preview to follow. */
    section: () => (view.state.sliceDoc(0, view.state.selection.main.head).replace(/```[\s\S]*?(```|$)/g, '').match(/^## /gm) ?? []).length,
    suggest: () => startCompletion(view),
  };
}
