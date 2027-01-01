/* Home: the figure gathers, watches, vanishes when clicked and falls into the covers on scroll. */
import { figure } from './figure.js';
import { each, motion, refresh, running, still, visit } from './motion.js';
import { points, prints } from './ridges.js';
import { back } from './shell.js';
import { swarm } from './swarm.js';
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];

/* ---- scrambled names on the sealed cases. The real names are not on the page. ---- */
const HEX = '0123456789ABCDEF',
  any = () => HEX[(Math.random() * 16) | 0];
const codes = $$('.seal b').map((e, i) => ({ e, t: Array.from({ length: 11 + ((i * 3) % 5) }, any) }));
const scramble = () => {
  for (const c of codes) {
    c.t[(Math.random() * c.t.length) | 0] = any();
    c.e.textContent = c.t.join('');
  }
};
scramble();

/* ---- header: which section is in view ---- */
const links = $$('#menu a'),
  sections = $$('main section[id]');
const spy = () => {
  let on = '';
  for (const s of sections) if (s.getBoundingClientRect().top < innerHeight * 0.38) on = s.id;
  if (scrollY + innerHeight > document.documentElement.scrollHeight - 4) on = sections.at(-1).id;
  for (const l of links) {
    const here = l.getAttribute('href') === (on ? `/#${on}` : '/');
    here ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current');
  }
};
spy();
addEventListener('scroll', spy, { passive: true });

/* ---- the cover you click becomes the top of the writeup, and shrinks back when you return ---- */
const lead = (move, url) => {
  const cover = $$('.card').find((card) => card.href === url)?.querySelector('canvas, img');
  if (cover) cover.style.viewTransitionName = 'cover';
  const end = () => {
    if (cover) cover.style.viewTransitionName = '';
  };
  // A quick second click cuts it short, which is fine.
  move.ready.catch(() => {});
  move.finished.then(end, end);
};
addEventListener('pageswap', (e) => {
  if (e.viewTransition) lead(e.viewTransition, e.activation?.entry?.url);
});
addEventListener('pagereveal', (e) => {
  if (e.viewTransition) lead(e.viewTransition, window.navigation?.activation?.from?.url?.split('#')[0]);
});

/* ---- the figure ---- */
prints();
await document.fonts.load('700 36px "JetBrains Mono"').catch(() => {});
const canvas = $('#figure'),
  G = figure(canvas, still),
  W = await swarm($('#fx'), $('.art'), '/figure.png');
// Characters fall into the writeup covers. Before the first writeup is out, they fall into the sealed cases.
const landing = () => {
  const covers = $$('.card canvas');
  return (covers.length ? covers : $$('.seal canvas')).map((el) => ({ el, pts: points(el) }));
};
const layout = () => W.layout(landing(), !still);
layout();
back.S.source = () => {
  const q = canvas.getBoundingClientRect();
  return W.phase !== 'in' && q.width && q.bottom > 0 && q.top < innerHeight
    ? { x: q.left + q.width * 0.62, y: q.top + q.height * 0.15, w: q.width * 0.2, h: q.height * 0.6 }
    : null;
};
if (running() && !visit.get('seen') && scrollY < innerHeight / 2) W.enter();
else W.hold();
visit.set('seen', '1');
motion.onpause.push(() => {
  if (W.phase === 'in') W.hold();
});

let need = true,
  seen = true,
  tick = 0,
  resized;
new IntersectionObserver(([e]) => {
  seen = e.isIntersecting;
}).observe(canvas);
addEventListener('resize', () => {
  clearTimeout(resized);
  resized = setTimeout(() => {
    need = true;
    if (W.phase === 'hold') W.hold();
    prints();
    layout();
    refresh();
  }, 120);
});
each((dt, run) => {
  if (run && (tick += dt) > 0.14) {
    tick = 0;
    scramble();
  }
  const fall = W.frame(dt, run, run);
  if (!G || W.phase === 'in' || !(seen || need)) return;
  const was = G.S.fall;
  G.S.fall = fall;
  if (run) G.step(dt);
  else if (!need && was === fall) return;
  if (!G.draw()) return;
  canvas.classList.add('on');
  W.release();
  need = false;
});

canvas.addEventListener('click', () => {
  if (W.phase === 'in' || !running()) return;
  G?.vanish();
  back.burst();
});
document.documentElement.dataset.ready = '1';
