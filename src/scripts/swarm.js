/* Log characters: they gather into him when the page opens, then fall into the covers on scroll. */
import { GOLD } from './ridges.js';
const HEX = '0123456789ABCDEF',
  R = Math.random,
  TW = 20,
  TH = 32,
  CW = 5,
  CH = 8;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export async function swarm(cv, art, src) {
  const cx = cv.getContext('2d'),
    im = new Image();
  im.src = src;
  await im.decode();
  const mc = document.createElement('canvas');
  mc.width = im.width;
  mc.height = im.height;
  const mx = mc.getContext('2d', { willReadFrequently: true });
  mx.drawImage(im, 0, 0);
  const map = mx.getImageData(0, 0, im.width, im.height).data;
  // brightness and glow at a point: x from the middle and y from the top, both in figure heights
  const look = (x, y) => {
    const u = clamp((x / 1 + 0.5) * im.width - 0.5, 0, im.width - 1.001),
      v = clamp(y * im.height - 0.5, 0, im.height - 1.001),
      i = u | 0,
      j = v | 0,
      f = u - i,
      g = v - j;
    const at = (a, b, k) => map[((j + b) * im.width + i + a) * 4 + k],
      mix = (k) => ((at(0, 0, k) * (1 - f) + at(1, 0, k) * f) * (1 - g) + (at(0, 1, k) * (1 - f) + at(1, 1, k) * f) * g) / 255;
    return x < -0.5 || x > 0.5 ? [0, 0] : [mix(0), mix(1)];
  };
  const atlas = document.createElement('canvas');
  atlas.width = TW * 16;
  atlas.height = TH * 2;
  const paint = () => {
    const a = atlas.getContext('2d');
    a.clearRect(0, 0, atlas.width, atlas.height);
    a.font = `700 26px "JetBrains Mono",Consolas,monospace`;
    a.textAlign = 'center';
    a.textBaseline = 'middle';
    ['#f5f2ea', GOLD].forEach((c, r) => {
      a.fillStyle = c;
      [...HEX].forEach((h, i) => a.fillText(h, i * TW + TW / 2, r * TH + TH / 2 + 1));
    });
  };
  let W = 0,
    H = 0,
    D = 1,
    cells = [],
    aw = 0,
    ah = 0,
    phase = 'idle',
    t = 0,
    fade = 1,
    drops = [],
    covers = [],
    shown = false,
    clean = true,
    at = 0;
  const size = () => {
    const w = innerWidth,
      h = innerHeight,
      d = Math.min(2, devicePixelRatio || 1);
    if (w === W && h === H && d === D) return;
    W = w;
    H = h;
    D = d;
    cv.width = W * D;
    cv.height = H * D;
  };
  const build = () => {
    const r = art.getBoundingClientRect();
    aw = r.width;
    ah = r.height;
    cells = [];
    if (!aw) return;
    for (let y = 0; y < ah / CH; y++)
      for (let x = 0; x < aw / CW; x++) {
        const px = (x + 0.5) * CW,
          py = ah - (y + 0.5) * CH,
          [l, g] = look((px - aw / 2) / ah, py / ah),
          b = Math.max(ss(0.05, 0.8, l), g * 0.9);
        if (b < 0.06 || R() < ss(0.5, 0.98, px / aw + 0.13) * 0.92) continue;
        const eye = g > 0.3 && py / ah > 0.4 && py / ah < 0.5 && Math.abs(px - aw / 2) < ah * 0.22;
        cells.push({ x: px, y: py, a: Math.min(1, 0.1 + 1.3 * b), b, c: g > 0.32 || R() < 0.012 ? 1 : 0, eye, h: (R() * 16) | 0, s: R() });
      }
  };
  const put = (c, x, y, k, a) => {
    if (x < -12 || y < -16 || x > W + 12 || y > H + 16 || a < 0.02) return;
    cx.globalAlpha = a;
    const w = CW * k,
      h = CH * k;
    cx.drawImage(atlas, c.h * TW, c.c * TH, TW, TH, x - w / 2, y - h / 2, w, h);
  };
  const show = (on, z) => {
    if (on !== shown) {
      shown = on;
      cv.style.display = on ? 'block' : 'none';
    }
    if (on && cv.style.zIndex !== z) cv.style.zIndex = z;
  };
  const wipe = () => {
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.setTransform(D, 0, 0, D, 0, 0);
  };
  const enter = () => {
    size();
    build();
    t = 0;
    fade = 1;
    phase = 'in';
    for (const c of cells) {
      c.sx = R() * W * 1.1 - W * 0.05;
      c.sy = R() * H * 1.1 - H * 0.05;
      c.vx = 8 + R() * 30;
      c.vy = -6 - R() * 26;
      c.n = (R() - 0.5) * 260;
      c.d = 0.25 + 0.75 * (1 - c.y / ah) * 0.9 + R() * 0.45;
      c.len = 0.85 + R() * 0.5;
    }
  };
  const hold = () => {
    size();
    if (!cells.length || art.getBoundingClientRect().width !== aw) build();
    fade = 1;
    phase = 'hold';
  };
  const release = () => {
    if (phase === 'hold') phase = 'out';
  };

  /* scroll: each cover has a pattern of points, and every point is fed by one cell of the figure */
  const layout = (list, on) => {
    size();
    build();
    covers = [];
    drops = [];
    if (!on || !cells.length) return;
    const a = art.getBoundingClientRect(),
      pool = cells.filter((c) => c.b > 0.12);
    list.forEach(({ el, pts }) => {
      const r = el.getBoundingClientRect(),
        top = r.top + scrollY,
        end = top + r.height / 2 - H * 0.56;
      const was = el._p;
      const o = { el, top, end, from: Math.max(12, end - 460), rest: top < H - 60, p: was ?? 0 };
      if (o.end - o.from < 120) return;
      covers.push(o);
      for (const [x, y] of pts) {
        const c = pool[(R() * pool.length) | 0],
          q = 0.65 * (0.55 * R() + 0.45 * (1 - c.y / ah)); // the cloak leaves first
        drops.push({
          o,
          h: (R() * 16) | 0,
          c: R() < 0.16 ? 1 : 0,
          sx: a.left + c.x,
          sy: a.top + scrollY + c.y,
          tx: r.left + x,
          ty: top + y,
          d: q,
          n: (R() - 0.5) * 150,
          s: R(),
        });
      }
    });
  };
  const frame = (dt, run, lively) => {
    const now = performance.now(),
      gone = Math.min(0.3, (now - at) / 1000);
    at = now;
    size();
    t += dt;
    let busy = false;
    if (phase !== 'idle') {
      wipe();
      clean = false;
      busy = true;
      show(true, '-1');
      const a = art.getBoundingClientRect();
      let left = 0;
      if (phase === 'out') {
        fade = run ? fade - dt * 2.4 : 0;
        if (fade <= 0) phase = 'idle';
      }
      for (const c of cells) {
        if (run && R() < dt * 2) c.h = (R() * 16) | 0;
        if (phase !== 'in') {
          put(c, a.left + c.x, a.top + c.y, 1, c.a * fade);
          continue;
        }
        if (c.eye) {
          const g = ss(2.15, 2.5, t);
          if (t < 2.55) left++;
          put(c, a.left + c.x, a.top + c.y, 1 + (1 - g) * 1.5, c.a * g);
          continue;
        }
        const p = clamp((t - c.d) / c.len),
          e = p < 0.5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2,
          m = Math.min(t, c.d + 0.3);
        if (p < 1) left++;
        const x0 = c.sx + c.vx * m,
          y0 = c.sy + c.vy * m,
          x1 = a.left + c.x,
          y1 = a.top + c.y,
          w = Math.sin(Math.PI * e) * c.n;
        put(c, x0 + (x1 - x0) * e, y0 + (y1 - y0) * e + w * 0.5, 1.9 - 0.9 * e, ss(0, 0.35, t) * (0.14 + 0.2 * c.s) * (1 - e) + c.a * e);
      }
      if (phase === 'in' && !left) phase = 'hold';
    }
    let moving = false;
    for (const o of covers) {
      const want = lively ? clamp((scrollY - o.from) / (o.end - o.from)) : 1,
        was = o.p;
      o.p += (want - o.p) * (1 - Math.exp(-gone * 8));
      if (Math.abs(want - o.p) < 0.002 || !run) o.p = want;
      o.el._p = o.p;
      o.l = ss(0.84, 1, o.p);
      const op = lively && !o.rest ? 0.06 + 0.94 * o.l : 1;
      if (o.op !== op) {
        o.op = op;
        o.el.style.opacity = op;
      }
      if (o.p > 0.002 && o.p < 0.999 && lively) moving = true;
    }
    if (moving && phase === 'idle') {
      wipe();
      clean = false;
      busy = true;
      show(true, '2');
      const sy = scrollY;
      for (const d of drops) {
        const P = d.o.p;
        if (P <= 0 || P >= 0.999) continue;
        const p = clamp((P - d.d) / 0.35);
        if (p <= 0) continue;
        if (R() < dt * 3) d.h = (R() * 16) | 0;
        const e = p * p * (3 - 2 * p),
          x = d.sx + (d.tx - d.sx) * e + Math.sin(Math.PI * p) * d.n,
          y = d.sy + (d.ty - d.sy) * p ** 1.7;
        put(d, x, y - sy, 1 + 0.65 * e, Math.min(1, p * 9) * (0.5 + 0.4 * d.s) * (1 - d.o.l));
      }
    }
    if (!busy && !clean) {
      wipe();
      clean = true;
    }
    if (!busy) show(false);
    // how much of him has left: matches the order in which the cells above leave
    return lively && covers.length ? clamp(covers[0].p / 0.65) : 0;
  };
  paint();
  return {
    enter,
    hold,
    release,
    layout,
    frame,
    get phase() {
      return phase;
    },
    get count() {
      return [cells.length, drops.length];
    },
  };
}
