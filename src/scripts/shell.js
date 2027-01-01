/* On every page: background, header, search. */
import { background } from './background.js';
import { each, motion, pause, refresh, still } from './motion.js';
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];

export const back = background($('#ridge'), $('#ash'), still);
each((dt, run, fresh) => {
  if (run || fresh) back.frame(run ? dt : 0);
});
for (const event of ['scroll', 'resize']) addEventListener(event, refresh, { passive: true });

/* ---- header ---- */
const burger = $('.burger'),
  toggle = $('.motion');
const menu = (open) => {
  $('#menu').classList.toggle('open', open);
  burger.setAttribute('aria-expanded', open);
};
burger.onclick = () => menu(burger.getAttribute('aria-expanded') !== 'true');
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.top')) menu(false);
});
$('#menu').addEventListener('click', (e) => {
  if (e.target.closest('a')) menu(false);
});
const label = (off) => {
  const words = off ? 'Play motion' : 'Pause motion';
  toggle.setAttribute('aria-pressed', off);
  toggle.setAttribute('aria-label', words);
  toggle.title = $('span', toggle).textContent = words;
};
label(motion.paused);
motion.onpause.push(label);
toggle.onclick = () => pause(!motion.paused);

/* ---- search ---- */
const box = $('#find'),
  input = $('input', box),
  list = $('ul', box),
  note = $('p', box);
let index = null;
const show = () => {
  const typed = input.value.trim().toLowerCase();
  note.textContent = '';
  list.replaceChildren();
  if (!index) return;
  const hits = index.filter((e) => typed.split(/\s+/).every((word) => e.words.includes(word))).slice(0, 8);
  for (const { title, kind, url } of hits) {
    const item = document.createElement('li'),
      link = document.createElement('a');
    const name = document.createElement('b'),
      type = document.createElement('span');
    name.textContent = title;
    type.textContent = kind;
    link.href = url;
    link.append(name, type);
    item.append(link);
    list.append(item);
  }
  if (!hits.length) note.textContent = 'Nothing found. Try a platform or a certificate.';
};
const open = async () => {
  menu(false);
  input.value = '';
  show();
  box.showModal();
  input.focus();
  if (index) return;
  try {
    index = await (await fetch('/search.json')).json();
    show();
  } catch {
    note.textContent = 'Search could not load. Check your connection.';
  }
};
$('.find').onclick = open;
input.oninput = show;
box.onclick = (e) => {
  if (e.target === box || e.target.closest('a')) box.close();
};
$('form button', box).onclick = () => box.close();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') menu(false);
  if (e.key !== '/' || e.ctrlKey || e.metaKey || $('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  e.preventDefault();
  open();
});
box.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const all = [input, ...$$('li a', box)],
    i = all.indexOf(document.activeElement);
  all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
});
$('form', box).addEventListener('submit', (e) => {
  e.preventDefault();
  if (input.value.trim()) $('li a', box)?.click();
});
