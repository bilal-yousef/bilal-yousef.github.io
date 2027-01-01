/* Writeup page: the clock runs through the attack as you read, and screenshots can be enlarged. */
import { copy } from './copy.js';
import { still } from './motion.js';
import { prints } from './ridges.js';
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
prints();
addEventListener('resize', prints);
for (const b of $$('.ev button')) b.onclick = () => copy(b, $('pre', b.closest('.ev')).textContent);

/* ---- timeline ---- */
const rail = $('.rail.times');
if (rail) {
  const events = $$('.text section[data-at]'),
    items = $$('li', rail),
    at = events.map((e) => +e.dataset.at);
  const seconds = $('.clock', rail).textContent.split(':').length > 2,
    two = (n) => String(Math.floor(n)).padStart(2, '0');
  const clock = (s) => [(s / 3600) % 24, (s / 60) % 60, ...(seconds ? [s % 60] : [])].map(two).join(':');
  const track = () => {
    const line = innerHeight * 0.42,
      tops = events.map((e) => e.getBoundingClientRect().top + 50),
      end = events.length - 1;
    let i = -1;
    while (i < end && tops[i + 1] <= line) i++;
    const k = Math.max(0, i),
      part = i < 0 || k === end ? 0 : clamp((line - tops[k]) / (tops[k + 1] - tops[k]));
    const y = items[k].offsetTop + (k < end ? (items[k + 1].offsetTop - items[k].offsetTop) * part : 0);
    $('.clock', rail).textContent = clock(Math.round(at[k] + (k < end ? (at[k + 1] - at[k]) * part : 0)));
    $('.what', rail).textContent = $('a span', items[k]).textContent;
    rail.style.setProperty('--y', `${y}px`);
    rail.style.setProperty('--p', (k + part) / end);
    items.forEach((item, n) => {
      item.classList.toggle('past', n <= i);
      n === k ? $('a', item).setAttribute('aria-current', 'true') : $('a', item).removeAttribute('aria-current');
    });
  };
  track();
  addEventListener('scroll', track, { passive: true });
  addEventListener('resize', track);
  // Pictures that load late move the sections, so the line has to be worked out again.
  new ResizeObserver(track).observe($('.text'));
  rail.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const target = document.getElementById(link.hash.slice(1));
    history.replaceState(null, '', link.hash);
    scrollTo({ top: target.getBoundingClientRect().top + scrollY - innerHeight * 0.3, behavior: still ? 'instant' : 'smooth' });
  });
}

/* ---- screenshots: click to enlarge, click again to zoom in, drag to move ---- */
const zoom = $('#zoom'),
  shots = $$('.shot button');
if (shots.length) {
  const pan = $('.pan', zoom),
    pic = $('img', pan),
    isBig = () => pan.classList.contains('big');
  let cur = 0,
    dragged = false;
  const size = (big, e) => {
    const r = pic.getBoundingClientRect();
    const fx = e ? clamp((e.clientX - r.left) / r.width) : 0.5,
      fy = e ? clamp((e.clientY - r.top) / r.height) : 0.5;
    pan.classList.toggle('big', big);
    pic.style.width = big ? `${Math.max(pic.naturalWidth, r.width * 1.75)}px` : '';
    $('.zin', zoom).textContent = big ? 'Fit' : 'Zoom in';
    if (!big) return;
    const w = pan.getBoundingClientRect();
    pan.scrollTo(
      pic.offsetLeft - pan.offsetLeft + pic.offsetWidth * fx - (e ? e.clientX - w.left : w.width / 2),
      pic.offsetTop - pan.offsetTop + pic.offsetHeight * fy - (e ? e.clientY - w.top : w.height / 2),
    );
  };
  const put = (i) => {
    cur = (i + shots.length) % shots.length;
    const small = $('img', shots[cur]),
      count = document.createElement('span');
    size(false);
    pic.src = small.currentSrc || small.src;
    pic.alt = small.alt;
    count.textContent = `${cur + 1} of ${shots.length}`;
    $('.zbar p', zoom).replaceChildren($('figcaption', shots[cur].parentNode).textContent, count);
  };
  const morph = (from, to, change) => {
    if (still || !document.startViewTransition) return change();
    const end = () => {
      from.style.viewTransitionName = to.style.viewTransitionName = '';
    };
    from.style.viewTransitionName = 'shot';
    const t = document.startViewTransition(() => {
      from.style.viewTransitionName = '';
      change();
      to.style.viewTransitionName = 'shot';
    });
    t.ready.catch(() => {});
    t.finished.then(end, end);
  };
  const shut = () => {
    if (!zoom.open) return;
    size(false);
    const small = $('img', shots[cur]),
      r = small.getBoundingClientRect();
    if (r.bottom < 90 || r.top > innerHeight - 40) small.scrollIntoView({ block: 'center', behavior: 'instant' });
    morph(pic, small, () => {
      zoom.close();
      shots[cur].focus({ preventScroll: true });
    });
  };
  shots.forEach((b, i) => {
    b.onclick = async () => {
      put(i);
      await pic.decode().catch(() => {});
      morph($('img', b), pic, () => zoom.showModal());
    };
  });
  $('.zprev', zoom).hidden = $('.znext', zoom).hidden = shots.length < 2;
  $('.zclose', zoom).onclick = shut;
  $('.zprev', zoom).onclick = () => put(cur - 1);
  $('.znext', zoom).onclick = () => put(cur + 1);
  $('.zin', zoom).onclick = () => size(!isBig());
  zoom.addEventListener('cancel', (e) => {
    e.preventDefault();
    shut();
  });
  zoom.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === '+' || e.key === '=') size(true);
    else if (e.key === '-') size(false);
    else if (step && isBig()) {
      e.preventDefault();
      pan.scrollBy(step[0] * 120, step[1] * 120);
    } else if (step?.[0]) {
      e.preventDefault();
      put(cur + step[0]);
    }
  });
  pan.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button || !isBig()) return;
    e.preventDefault();
    const { clientX: x, clientY: y } = e,
      { scrollLeft: l, scrollTop: t } = pan;
    const move = (m) => {
      if (Math.hypot(m.clientX - x, m.clientY - y) > 4) {
        dragged = true;
        pan.classList.add('drag');
      }
      pan.scrollTo(l - m.clientX + x, t - m.clientY + y);
    };
    const up = () => {
      pan.classList.remove('drag');
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  });
  pan.onclick = (e) => {
    if (dragged) {
      dragged = false;
      return;
    }
    e.target === pic ? size(!isBig(), e) : shut();
  };
}
