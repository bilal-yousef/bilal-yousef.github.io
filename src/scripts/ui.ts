/* Behaviour shared by every page: menu, search, reveals, list layout, copy buttons, contact form. */
const one = <T extends Element>(q: string, root: ParentNode = document) => root.querySelector<T>(q);
const all = <T extends Element>(q: string, root: ParentNode = document) => [...root.querySelectorAll<T>(q)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const out = 'cubic-bezier(.2,.7,.2,1)';

/* Menu (phones) and search. Only one is open at a time. */
const nav = one<HTMLElement>('#menu')!;
const menuButton = one<HTMLButtonElement>('[aria-controls="menu"]')!;
const panel = one<HTMLElement>('#search')!;
const searchButton = one<HTMLButtonElement>('[aria-controls="search"]')!;
const input = one<HTMLInputElement>('input', panel)!;
const message = one<HTMLElement>('p', panel)!;
const results = one<HTMLUListElement>('ul', panel)!;

const setMenu = (open: boolean) => {
  nav.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', String(open));
};
const setSearch = (open: boolean) => {
  panel.classList.toggle('open', open);
  searchButton.setAttribute('aria-expanded', String(open));
  searchButton.setAttribute('aria-label', open ? 'Close search' : 'Search');
  if (open) {
    setMenu(false);
    void load();
    input.focus({ preventScroll: true });
  } else if (panel.contains(document.activeElement)) searchButton.focus({ preventScroll: true });
};
menuButton.addEventListener('click', () => {
  const open = !nav.classList.contains('open');
  if (open) setSearch(false);
  setMenu(open);
});
nav.addEventListener('click', (e) => (e.target as Element).closest('a') && setMenu(false));
searchButton.addEventListener('click', () => setSearch(!panel.classList.contains('open')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (panel.classList.contains('open')) setSearch(false);
    else if (nav.classList.contains('open')) {
      setMenu(false);
      menuButton.focus();
    }
  }
  const typing = (e.target as Element).closest?.('input, textarea, select, [contenteditable]');
  if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    setSearch(true);
  }
});

type Entry = { title: string; kind: string; url: string; icon?: string; short: string; text: string };
let index: Entry[] | undefined;
async function load() {
  if (index) return;
  try {
    index = (await (await fetch('/search.json')).json()) as Entry[];
    find();
  } catch {
    message.textContent = 'Search could not load. Check your connection and try again.';
  }
}
function find() {
  if (!index) return;
  const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  results.replaceChildren();
  if (!words.length) {
    message.textContent = 'Start typing to see results';
    return;
  }
  const hits = index.filter((e) => words.every((w) => e.text.includes(w)));
  message.textContent = hits.length
    ? `${hits.length} ${hits.length === 1 ? 'result' : 'results'}`
    : 'Nothing found. Try a tool, platform or issuer.';
  for (const hit of hits.slice(0, 8)) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = hit.url;
    const mark = document.createElement(hit.icon ? 'img' : 'i');
    if (mark instanceof HTMLImageElement) {
      mark.src = hit.icon!;
      mark.alt = '';
    } else {
      mark.textContent = hit.short;
      mark.setAttribute('aria-hidden', 'true');
    }
    const kind = document.createElement('small');
    kind.textContent = hit.kind;
    a.append(mark, hit.title, kind);
    a.addEventListener('click', () => setSearch(false));
    li.append(a);
    results.append(li);
  }
}
input.addEventListener('input', find);

/* List or grid, remembered */
const list = one<HTMLElement>('[data-list]');
if (list) {
  const buttons = all<HTMLButtonElement>('[data-view]');
  const apply = (view: string) => {
    list.classList.toggle('grid', view === 'grid');
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  };
  try {
    apply(localStorage.getItem('view') === 'grid' ? 'grid' : 'list');
  } catch {}
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      const view = b.dataset.view!;
      try {
        localStorage.setItem('view', view);
      } catch {}
      if (still || !document.startViewTransition) return apply(view);
      const rows = all<HTMLElement>('.row', list);
      rows.forEach((r, i) => (r.style.viewTransitionName = `row-${i}`));
      document.documentElement.classList.add('switching');
      void document.startViewTransition(() => apply(view)).finished.finally(() => {
        rows.forEach((r) => (r.style.viewTransitionName = ''));
        document.documentElement.classList.remove('switching');
      });
    }),
  );
}

/* Reveals: things start slightly faded, never hidden, and play once */
if (!still && 'IntersectionObserver' in window) {
  let k = 0;
  let previous = 0;
  const seen = new IntersectionObserver(
    (hits) => {
      const now = performance.now();
      if (now - previous > 120) k = 0;
      previous = now;
      for (const { isIntersecting, target } of hits) {
        if (!isIntersecting) continue;
        seen.unobserve(target);
        if (target.matches('.bar')) {
          target.animate(
            [
              { clipPath: 'inset(0 100% 0 0)' },
              { clipPath: 'inset(0 0 0 0)', offset: 0.45 },
              { clipPath: 'inset(0 0 0 0)', offset: 0.55 },
              { clipPath: 'inset(calc(100% - 3px) calc(100% - 52px) 0 0)' },
            ],
            { duration: 760, easing: 'cubic-bezier(.6,0,.2,1)', pseudoElement: '::after' },
          );
          continue;
        }
        if (target.matches('.ticks')) {
          [...target.children].forEach((t, i) =>
            t.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 220, delay: 120 + i * 70, easing: out, fill: 'backwards' }),
          );
          continue;
        }
        if (target.matches('.report pre code')) {
          all('.line', target).forEach((l, i) =>
            l.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 320, delay: 120 + i * 200, fill: 'backwards' }),
          );
          continue;
        }
        const delay = Math.min(k++, 6) * 60;
        target.animate([{ opacity: 0.2, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay, easing: out, fill: 'backwards' });
        one('.tile, .badge', target)?.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 420, delay: delay + 60, easing: out, fill: 'backwards' });
        if (target.matches('.report'))
          target.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 900, delay: 200, easing: out, fill: 'backwards', pseudoElement: '::before' });
      }
    },
    { threshold: 0.1 },
  );
  all('.bar, .row, .cert, .focus .card, .about > *, .contact > *, .report, .ticks, .report pre code').forEach((el) => seen.observe(el));
}

/* Copy buttons */
const copy = async (text: string, done: () => void) => {
  try {
    await navigator.clipboard.writeText(text);
    done();
  } catch {}
};
all<HTMLButtonElement>('[data-copy]').forEach((b) =>
  b.addEventListener('click', () =>
    copy(b.dataset.copy!, () => {
      const label = b.getAttribute('aria-label')!;
      b.classList.add('done');
      b.setAttribute('aria-label', 'Copied');
      setTimeout(() => {
        b.classList.remove('done');
        b.setAttribute('aria-label', label);
      }, 1600);
    }),
  ),
);
all<HTMLPreElement>('.prose pre.astro-code').forEach((pre) => {
  const box = document.createElement('div');
  box.className = 'code';
  const bar = document.createElement('header');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.addEventListener('click', () =>
    copy(one('code', pre)!.textContent!, () => {
      button.textContent = 'Copied';
      setTimeout(() => (button.textContent = 'Copy'), 1600);
    }),
  );
  bar.append(pre.dataset.label ?? 'code', button);
  pre.replaceWith(box);
  box.append(bar, pre);
});

/* Contact: opens the visitor's own mail app. Nothing is sent from this site. */
const form = one<HTMLFormElement>('[data-mail]');
form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const part = (name: string) => encodeURIComponent(String(data.get(name) ?? ''));
  location.href = `mailto:${form.dataset.mail}?subject=${part('subject')}&body=${part('message')}`;
  one('[role=status]', form)!.textContent = `If no mail app opened, write to ${form.dataset.mail}.`;
});

/* Current section in "On this page" */
const links = all<HTMLAnchorElement>('.toc a');
if (links.length) {
  const spy = new IntersectionObserver(
    (hits) =>
      hits.forEach((h) => {
        if (!h.isIntersecting) return;
        links.forEach((a) => (a.hash === `#${h.target.id}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
      }),
    { rootMargin: '-10% 0px -75%' },
  );
  links.forEach((a) => {
    const target = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (target) spy.observe(target);
  });
}

/* Back to top appears once the first screen is gone */
const toTop = one<HTMLElement>('.to-top')!;
const mark = document.createElement('div');
mark.style.cssText = 'position:absolute;top:900px;height:1px;width:1px';
document.body.append(mark);
new IntersectionObserver(([e]) => toTop.classList.toggle('show', !e!.isIntersecting && e!.boundingClientRect.top < 0)).observe(mark);
