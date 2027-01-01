// The buttons over the text, their menus, and the line under the text that changes with the place of the cursor.
import * as tools from './tools.js';
import { blockAt } from './code.js';

const ICONS = {
  heading: 'M7 12h10M7 5v14M17 5v14M15 19h4M15 5h4M5 19h4M5 5h4',
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM13 12h1a3.5 3.5 0 0 1 0 7H7v-7',
  italic: 'M11 5h6M7 19h6M14 5l-4 14',
  strike: 'M5 12h14M16 6.5A4 2 0 0 0 12 5h-1a3.5 3.5 0 0 0 0 7h2a3.5 3.5 0 0 1 0 7h-1.5a4 2 0 0 1-4-1.5',
  light: 'M3 19h4L17.5 8.5a2.83 2.83 0 1 0-4-4L3 15v4M12.5 5.500l4 4M4.5 13.500l4 4M21 15v4h-8l4-4z',
  code: 'M7 8l-4 4 4 4M17 8l4 4-4 4M14 4l-4 16',
  link: 'M9 15l6-6M11 6l.46-.54a5 5 0 0 1 7.07 7.080L18 13M13 18l-.4.530a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.070L6 11',
  picture: 'M15 8h.01M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 16l5-5c.93-.89 2.07-.89 3 0l5 5M14 14l1-1c.93-.89 2.07-.89 3 0l3 3',
  footnote: 'M5 7l8 10M5 17l8-10M17 6l2-1.500V11',
  bullets: 'M9 6h11M9 12h11M9 18h11M5 6v.01M5 12v.01M5 18v.01',
  numbers: 'M11 6h9M11 12h9M12 18h8M4 16a2 2 0 1 1 4 0c0 .6-.5 1-1 1.500L4 20h4M6 10V4L4 6',
  todo: 'M3.5 5.500L5 7l2.5-2.500M3.5 11.500L5 13l2.5-2.500M3.5 17.500L5 19l2.5-2.500M11 6h9M11 12h9M11 18h9',
  quote: 'M6 15h15M21 19H6M15 11h6M21 7h-6M9 9h1a1 1 0 1 1-1 1V7.500a2 2 0 0 1 2-2M3 9h1a1 1 0 1 1-1 1V7.500a2 2 0 0 1 2-2',
  callout: 'M12 8h.01M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM11 12h1v4h1',
  divider: 'M4 12h16M8 6h8M8 18h8',
  private: 'M10.59 10.590a2 2 0 0 0 2.82 2.820M16.68 16.670A8.7 8.7 0 0 1 12 18c-3.6 0-6.6-2-9-6 1.27-2.12 2.71-3.68 4.32-4.670M9.18 6.180A8.9 8.9 0 0 1 12 6c3.6 0 6.6 2 9 6-.67 1.11-1.38 2.07-2.14 2.870M3 3l18 18',
};
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
const icon = (name) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
};
const shown = (key) => key.replace('Mod', 'Ctrl').split('-').map((k) => k[0].toUpperCase() + k.slice(1)).join('+');

/** A small menu under a button. Esc or a click elsewhere closes it, and the text gets the cursor back. */
function menu(button, fill, view) {
  const box = el('div', { className: 'menu' });
  box.popover = 'auto';
  button.after(box);
  button.popoverTargetElement = box;
  button.setAttribute('aria-haspopup', 'true');
  button.setAttribute('aria-expanded', 'false');
  const close = () => box.hidePopover();
  box.addEventListener('beforetoggle', (e) => {
    // The text takes the cursor back itself. The browser would put it at the very start and forget the chosen words.
    if (e.newState !== 'open') return void (box.contains(document.activeElement) && view().focus());
    box.replaceChildren(...fill(close));
    (box.querySelector('[tabindex="0"]') ?? box.querySelector('input, button')).autofocus = true;
    const { left, bottom } = button.getBoundingClientRect();
    Object.assign(box.style, { left: `${Math.max(8, Math.min(left, innerWidth - 268))}px`, top: `${bottom + 6}px`, maxHeight: `${innerHeight - bottom - 20}px` });
  });
  box.addEventListener('toggle', (e) => button.setAttribute('aria-expanded', String(e.newState === 'open')));
  box.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || box.querySelector('.grid')) return;
    e.preventDefault();
    const all = [...box.querySelectorAll('input, button')];
    all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
  });
}
const items = (list, view) => (close) => list.map(([name, run, className]) => el('button', { type: 'button', className: className ?? '', textContent: name, onclick: () => (close(), run(view())) }));

/** Move over the squares to choose the size, like in Word. */
const sizes = (view) => (close) => {
  const COLS = 6, ROWS = 6, label = el('p', { textContent: '3 columns, 3 rows' }), grid = el('div', { className: 'grid' });
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => {
    const col = (i % COLS) + 1, row = Math.floor(i / COLS) + 1, cell = el('button', { type: 'button', ariaLabel: `${col} columns, ${row} rows`, tabIndex: -1 });
    cell.onfocus = cell.onmouseenter = () => {
      label.textContent = `${col} ${col > 1 ? 'columns' : 'column'}, ${row} ${row > 1 ? 'rows' : 'row'}`;
      cells.forEach((c, n) => c.classList.toggle('on', n % COLS < col && Math.floor(n / COLS) < row));
    };
    cell.onclick = () => (close(), tools.newTable(col, row)(view()));
    return cell;
  });
  grid.append(...cells);
  grid.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS }[e.key], now = cells.indexOf(document.activeElement);
    if (!step || !cells[now + step] || (Math.abs(step) === 1 && Math.floor((now + step) / COLS) !== Math.floor(now / COLS))) return;
    e.preventDefault();
    cells[now + step].focus();
  };
  cells[COLS * 2 + 2].tabIndex = 0;
  return [grid, label];
};
/** All languages, the likely one first. Typing narrows the list, Enter takes the first. */
const languages = (view, given) => (close) => {
  const field = el('input', { type: 'text', placeholder: 'Language', ariaLabel: 'Language', autocomplete: 'off', spellcheck: false }), list = el('div', { className: 'list' }), all = given.languages(), first = tools.likely(view());
  const take = (id) => (close(), tools.code(id)(view()));
  const fill = () => {
    const want = field.value.trim().toLowerCase(), fits = all.filter((l) => (want ? `${l.id} ${l.name}`.toLowerCase().includes(want) : !l.more));
    fits.sort((a, b) => (want ? +!`${a.name}`.toLowerCase().startsWith(want) - +!`${b.name}`.toLowerCase().startsWith(want) : +(b.id === first) - +(a.id === first)));
    list.replaceChildren(...fits.slice(0, 60).map((l) => el('button', { type: 'button', onclick: () => take(l.id) }, l.name, ...(!want && l.id === first && first !== 'text' ? [el('small', { textContent: 'Looks like this' })] : []))));
  };
  field.oninput = fill;
  field.onkeydown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    list.querySelector('button')?.click();
  };
  fill();
  return [field, list];
};

export function toolbar({ bar, strip, given, view }) {
  const kinds = [['Note', 'note'], ['Tip', 'tip'], ['Question', 'question'], ['Warning', 'warning'], ['Danger', 'danger']];
  const buttons = [
    { icon: 'heading', name: 'Headings', menu: items([['Section', tools.heading(2), 'cm-h2'], ['Smaller heading', tools.heading(3), 'cm-h3'], ['Smallest heading', tools.heading(4)]], view) },
    { icon: 'bold', name: 'Bold', key: 'Mod-b', run: tools.wrap('**') },
    { icon: 'italic', name: 'Italic', key: 'Mod-i', run: tools.wrap('*') },
    { icon: 'strike', name: 'Strikethrough', key: 'Mod-Shift-x', run: tools.wrap('~~') },
    { icon: 'light', name: 'Highlight', key: 'Mod-Shift-h', run: tools.light },
    { icon: 'code', name: 'Code in a sentence', key: 'Mod-e', run: tools.wrap('`') },
    { icon: 'private', name: 'Private remark, never online', key: 'Mod-/', run: tools.wrap('%%'), slash: 'Private remark', detail: 'Never goes online' },
    null,
    { icon: 'bullets', name: 'List', run: tools.bullets, slash: 'List' },
    { icon: 'numbers', name: 'Numbered list', run: tools.numbers, slash: 'Numbered list' },
    { icon: 'todo', name: 'Task list', key: 'Mod-l', run: tools.tick, slash: 'Task list' },
    { icon: 'quote', name: 'Quote', run: tools.quote, slash: 'Quote' },
    { icon: 'callout', name: 'Callout box', menu: items(kinds.map(([name, kind]) => [name, tools.callout(kind), `kind ${kind}`]), view) },
    { icon: 'divider', name: 'Dividing line', run: tools.divider, slash: 'Dividing line' },
    null,
    { icon: 'link', name: 'Link', key: 'Mod-k', run: tools.link, slash: 'Link' },
    { icon: 'picture', name: 'Screenshot', run: given.choosePicture, slash: 'Screenshot' },
    { icon: 'footnote', name: 'Footnote', run: tools.footnote, slash: 'Footnote' },
    null,
    { text: 'Table', name: 'Table', menu: sizes(view), id: 'table' },
    { text: 'Code', name: 'Code block', menu: languages(view, given), id: 'block' },
    { text: 'Event', name: 'Event on the timeline', run: tools.event },
    { text: 'Evidence', name: 'Evidence: log lines with a label', run: tools.evidence },
  ];
  const made = {};
  bar.append(...buttons.flatMap((b) => {
    if (!b) return [el('i')];
    const title = b.key ? `${b.name} (${shown(b.key)})` : b.name, button = el('button', { type: 'button', title, ariaLabel: b.name, className: b.text ? 'words' : '' }, b.text ?? icon(b.icon));
    button.onmousedown = (e) => e.preventDefault(); // the chosen words stay chosen
    if (b.id) made[b.id] = button;
    if (b.run) return (button.onclick = () => b.run(view())), [button];
    setTimeout(() => menu(button, b.menu, view));
    return [button];
  }));
  // One stop for the Tab key, then the arrows move along the buttons.
  const all = () => [...bar.querySelectorAll(':scope > button')];
  all().forEach((b, i) => (b.tabIndex = i ? -1 : 0));
  bar.addEventListener('keydown', (e) => {
    const list = all(), at = list.indexOf(document.activeElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    const next = list[(to + list.length) % list.length];
    list.forEach((b) => (b.tabIndex = b === next ? 0 : -1));
    next.focus();
  });

  /* ---- the line under the text ---- */
  const small = (name, run, title = '', label = name) => Object.assign(el('button', { type: 'button', textContent: name, title, ariaLabel: label }), { onmousedown: (e) => e.preventDefault(), onclick: () => run(view()) });
  const tableTools = [
    small('+ Row', tools.table('addRow'), 'Add a row below', 'Add row'), small('+ Column', tools.table('addColumn'), 'Add a column to the right', 'Add column'), small('\u2212 Row', tools.table('removeRow'), 'Delete this row', 'Delete row'), small('\u2212 Column', tools.table('removeColumn'), 'Delete this column', 'Delete column'), el('i'),
    small('Left', tools.table('left'), 'Line this column up on the left'), small('Center', tools.table('center'), 'Center this column'), small('Right', tools.table('right'), 'Line this column up on the right'), small('Sort', tools.table('sort'), 'Sort the rows by this column. Again turns the order around'),
  ];
  const language = small('', () => made.block.click(), 'Change the language'), neat = small('Tidy', tools.tidyCode, 'One thing per line. No value is changed');
  const codeTools = [language, small('Label', tools.label, 'The name shown over the block'), small('Light up', tools.light, 'Light up the chosen words or lines'), neat];
  const count = el('span');
  let state = '';
  const moved = given.moved;
  given.moved = () => {
    const now = view().state, block = blockAt(now), next = block ? 'code' : tools.tableHere(now) ? 'table' : 'text';
    if (next !== state) strip.replaceChildren(...(next === 'code' ? codeTools : next === 'table' ? tableTools : [count]));
    state = next;
    if (block) {
      const id = block.info?.text.match(/^[^\s{]*/)[0] || 'text';
      language.textContent = language.ariaLabel = given.languages().find((l) => l.id === id)?.name ?? id; // as it was written, when it is not in the list
      neat.hidden = !tools.canTidy(view());
    } else if (next === 'text') {
      const words = now.doc.toString().replace(/%%[\s\S]*?%%/g, '').match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu)?.length ?? 0;
      count.textContent = words ? `${words} ${words === 1 ? 'word' : 'words'}` : '';
    }
    moved();
  };

  return [
    ...buttons.filter((b) => b?.key || b?.slash).map((b) => ({ ...b, slash: !!b.slash, name: b.slash || b.name })),
    { name: 'Event', detail: 'A time on the timeline', run: tools.event, slash: true },
    { name: 'Evidence', detail: 'Log lines with a label', run: tools.evidence, slash: true },
    { name: 'Table', detail: '3 columns', run: tools.newTable(3, 2), slash: true, key: 'Mod-Alt-t' },
    { name: 'Code block', detail: 'Coloured by language', run: () => made.block.click(), slash: true, key: 'Mod-Alt-c' },
    { name: 'Section', detail: 'Heading', run: tools.heading(2), slash: true }, { name: 'Smaller heading', run: tools.heading(3), slash: true },
    ...kinds.map(([name, kind]) => ({ name: `${name} box`, run: tools.callout(kind), slash: true })),
  ];
}
