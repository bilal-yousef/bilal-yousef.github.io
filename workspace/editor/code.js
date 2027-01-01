// Colours code blocks by their language, with the same grammars and colours as the website.
import { syntaxTree } from '@codemirror/language';
import { StateEffect } from '@codemirror/state';
import { Decoration, ViewPlugin } from '@codemirror/view';
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';

let highlighter;
const loaded = new Map(); // what was written after the backticks → the name of its grammar
const arrived = StateEffect.define();
async function load(name, view) {
  loaded.set(name, '');
  try {
    highlighter ??= import('/lang/theme.mjs').then((theme) => createHighlighterCoreSync({ themes: [theme.default], langs: [], engine: createJavaScriptRegexEngine({ forgiving: true }) }));
    const [shiki, { default: grammar }] = await Promise.all([highlighter, import(`/lang/${encodeURIComponent(name)}.mjs`)]);
    highlighter = shiki;
    if (!grammar.length) return; // an unknown language stays plain, like on the site
    await shiki.loadLanguage(grammar);
    loaded.set(name, grammar.at(-1).name);
    view.dispatch({ effects: arrived.of(null) });
  } catch {
    loaded.delete(name); // the workspace program was not there. The next change tries again.
  }
}

const cache = new Map();
function colours(code, grammar) {
  const id = `${grammar}\n${code}`;
  let found = cache.get(id);
  if (!found) {
    found = [];
    let at = 0;
    for (const line of highlighter.codeToTokensBase(code, { lang: grammar, theme: 'evidence' })) {
      for (const { content, color, fontStyle } of line) {
        if (color && content.trim()) found.push([at, at + content.length, `color:${color}${fontStyle & 1 ? ';font-style:italic' : ''}`]);
        at += content.length;
      }
      at++;
    }
  }
  cache.delete(id);
  cache.set(id, found); // the newest at the end
  if (cache.size > 60) cache.delete(cache.keys().next().value);
  return found;
}

/** Every code block the cursor or the window touches: { from, to, info, text } */
export function blocks(state, from, to) {
  const found = [];
  syntaxTree(state).iterate({
    from, to,
    enter(node) {
      if (node.name !== 'FencedCode') return;
      const info = node.node.getChild('CodeInfo'), marks = node.node.getChildren('CodeMark'), open = state.doc.lineAt(node.from);
      const closed = marks.length > 1, last = state.doc.lineAt(node.to);
      found.push({ from: open.from, to: last.to, open, closed, info: info ? { from: info.from, to: info.to, text: state.sliceDoc(info.from, info.to) } : null, mark: state.sliceDoc(marks[0].from, marks[0].to), markEnd: marks[0].to, lines: [open.number + 1, closed ? last.number - 1 : last.number] });
      return false;
    },
  });
  return found;
}
export const blockAt = (state, pos = state.selection.main.head) => blocks(state, pos, pos).find((b) => b.from <= pos && b.to >= pos);
/** The code in it, without the marks of a quote around it. */
export const codeOf = (state, { lines: [a, b] }) => (b < a ? { from: 0, to: 0, text: '' } : { from: state.doc.line(a).from, to: state.doc.line(b).to, text: state.sliceDoc(state.doc.line(a).from, state.doc.line(b).to) });

const row = (name) => Decoration.line({ class: name, spellcheck: 'false' });
const rows = { first: row('cm-code cm-code-first'), middle: row('cm-code'), last: row('cm-code cm-code-last') };
function paint(view) {
  const list = [];
  for (const range of view.visibleRanges) {
    for (const block of blocks(view.state, range.from, range.to)) {
      const { doc } = view.state, end = doc.lineAt(block.to).number;
      for (let n = doc.lineAt(block.from).number; n <= end; n++) list.push(rows[n === block.open.number ? 'first' : n === end && block.closed ? 'last' : 'middle'].range(doc.line(n).from));
      const name = block.info?.text.split(/[\s{]/)[0].toLowerCase();
      if (!name || name === 'text') continue;
      if (!loaded.has(name)) load(name, view);
      const grammar = loaded.get(name), code = codeOf(view.state, block);
      if (!grammar || !code.text || code.text.length > 60_000) continue;
      for (const [from, to, style] of colours(code.text, grammar)) list.push(Decoration.mark({ attributes: { style } }).range(code.from + from, code.from + to));
    }
  }
  return Decoration.set(list, true);
}
export const codeColours = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = paint(view);
    }
    update(u) {
      if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state) || u.transactions.some((t) => t.effects.some((e) => e.is(arrived)))) this.decorations = paint(u.view);
    }
  },
  { decorations: (p) => p.decorations },
);
