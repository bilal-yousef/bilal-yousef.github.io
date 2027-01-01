// Markdown tables as rows and cells. Text in, text out, so it can be tested without a browser.
const RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const split = (line) => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|\s*$/, '').split(/(?<!\\)\|/).map((c) => c.trim());
const width = (s) => [...s].length;

/** The table around a place in the text, or nothing. Works inside quotes and callouts too. */
export function tableAt(text, pos) {
  const lines = text.split('\n');
  let n = 0, start = 0;
  for (; n < lines.length - 1 && start + lines[n].length < pos; n++) start += lines[n].length + 1;
  const row = (i) => i >= 0 && i < lines.length && lines[i].includes('|');
  if (!row(n)) return;
  let first = n, last = n;
  while (row(first - 1)) first--;
  while (row(last + 1)) last++;
  const quote = lines[first].match(/^[ \t]*(?:>[ \t]?)*/)[0], bare = lines.slice(first, last + 1).map((l) => (l.startsWith(quote.trimEnd()) ? l.slice(Math.min(quote.length, l.match(/^[ \t>]*/)[0].length)) : l));
  if (!RULE.test(bare[1] ?? '') || !bare[1].includes('-')) return;
  const align = split(bare[1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /^-+:$/.test(c) ? 'right' : /^:/.test(c) ? 'left' : ''));
  const size = Math.max(align.length, split(bare[0]).length), fill = (r) => Array.from({ length: size }, (_, i) => r[i] ?? '');
  const from = lines.slice(0, first).reduce((sum, l) => sum + l.length + 1, 0), at = lines[n].slice(0, pos - start);
  const col = Math.min(size - 1, Math.max(0, (at.match(/(?<!\\)\|/g) ?? []).length - (bare[n - first].trim().startsWith('|') ? 1 : 0)));
  return {
    from, to: from + lines.slice(first, last + 1).join('\n').length, quote, align: fill(align),
    rows: [bare[0], ...bare.slice(2)].map((l) => fill(split(l))),
    row: n === first ? 0 : Math.max(0, n - first - 1), col,
  };
}
/** Writes the table with straight columns. `spot` is where a cell's text starts and ends in it. */
export function write({ rows, align, quote = '' }) {
  const wide = align.map((_, c) => Math.max(3, ...rows.map((r) => width(r[c])))), lines = [], spots = [];
  let at = 0;
  const add = (line) => {
    lines.push(quote + line);
    at += quote.length + line.length + 1;
  };
  for (const [i, r] of rows.entries()) {
    let line = '|';
    spots.push(r.map((cell, c) => {
      const free = wide[c] - width(cell), before = align[c] === 'right' ? free : align[c] === 'center' ? Math.floor(free / 2) : 0;
      const from = at + quote.length + line.length + 1 + before;
      line += ` ${' '.repeat(before)}${cell}${' '.repeat(free - before)} |`;
      return [from, from + cell.length];
    }));
    add(line);
    if (!i) add(`|${align.map((a, c) => ` ${a === 'left' || a === 'center' ? ':' : '-'}${'-'.repeat(wide[c] - 2)}${a === 'right' || a === 'center' ? ':' : '-'} |`).join('')}`);
  }
  return { text: lines.join('\n'), spot: (row, col) => spots[row][col] };
}
const empty = (n) => Array(n).fill('');
export const blank = (cols, rows) => ({ rows: Array.from({ length: rows + 1 }, () => empty(cols)), align: empty(cols), row: 0, col: 0 });

/** Each one changes the table in place. `row` and `col` are where the cursor goes. */
export const actions = {
  next(t) {
    if (++t.col < t.align.length) return;
    t.col = 0;
    if (++t.row === t.rows.length) t.rows.push(empty(t.align.length));
  },
  previous(t) {
    if (--t.col >= 0) return;
    t.col = t.row ? t.align.length - 1 : 0;
    t.row = Math.max(0, t.row - 1);
  },
  below(t) {
    if (++t.row === t.rows.length) t.rows.push(empty(t.align.length));
  },
  addRow: (t) => t.rows.splice(++t.row, 0, empty(t.align.length)),
  addColumn(t) {
    t.col++;
    t.align.splice(t.col, 0, '');
    for (const r of t.rows) r.splice(t.col, 0, '');
  },
  removeRow(t) {
    // The first row is the heading. Without it there is no table, so the next row moves up.
    if (t.rows.length < 2) return false;
    t.rows.splice(t.row, 1);
    t.row = Math.min(t.row, t.rows.length - 1);
  },
  removeColumn(t) {
    if (t.align.length < 2) return false;
    t.align.splice(t.col, 1);
    for (const r of t.rows) r.splice(t.col, 1);
    t.col = Math.min(t.col, t.align.length - 1);
  },
  left: (t) => void (t.align[t.col] = 'left'),
  center: (t) => void (t.align[t.col] = 'center'),
  right: (t) => void (t.align[t.col] = 'right'),
  sort(t) {
    const [head, ...rest] = t.rows, by = new Intl.Collator('en', { numeric: true }).compare, sorted = [...rest].sort((a, b) => by(a[t.col], b[t.col]));
    t.rows = [head, ...(sorted.every((r, i) => r === rest[i]) ? sorted.reverse() : sorted)];
  },
};

/** A table copied from Excel, a website or an event viewer. */
export function fromCells(cells) {
  const size = Math.max(...cells.map((r) => r.length)), clean = (c) => c.replace(/\s+/g, ' ').trim().replace(/(?<!\\)\|/g, '\\|');
  return { rows: cells.map((r) => Array.from({ length: size }, (_, i) => clean(r[i] ?? ''))), align: empty(size) };
}
