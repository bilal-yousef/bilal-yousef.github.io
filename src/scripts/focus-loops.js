/*
 * Four small loops, one per focus card. Each draws what the work looks like:
 * order (incident response), recover (forensics), threshold (detection), firewall (network).
 */
const T = Math.PI * 2;
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const eio = (m) => (m < 0.5 ? 4 * m * m * m : 1 - Math.pow(2 - 2 * m, 3) / 2);
const eo = (m) => 1 - Math.pow(1 - m, 3);
const mix = (p, q, t) => 'rgb(' + p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',') + ')';
let sd = 4242;
const rnd = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const R = Array.from({ length: 240 }, rnd);
const fr = (x) => {
  const y = Math.sin(x * 12.9898) * 43758.5453;
  return y - Math.floor(y);
};

export function focusLoops(canvases) {
  let D = 1;
  const mini = canvases.map((c) => ({ c, g: c.getContext('2d'), k: c.dataset.loop, w: 0, h: 0, on: true }));
  function mdraw(m, t) {
    const g = m.g,
      w = m.w,
      h = m.h;
    g.setTransform(D, 0, 0, D, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    if (m.k === 'order') {
      const N = 8,
        p = t % 6800,
        q = p < 1300 ? 0 : p < 2900 ? (p - 1300) / 1600 : p < 6000 ? 1 : 1 - (p - 6000) / 800,
        l = w * 0.17,
        X = [],
        Y = [];
      for (let i = 0; i < N; i++) {
        const e = eio(clamp(q * 1.5 - i * 0.07)),
          a = R[i * 7] * (w - l - 40) + 20,
          b = 20 + (i / (N - 1)) * (w - l - 40);
        X[i] = a + (b - a) * e;
        Y[i] = 17 + (i * (h - 34)) / (N - 1);
        g.fillStyle = e > 0.97 ? '#AE86FF' : '#51309E';
        g.fillRect(X[i], Y[i] - 2.5, l, 5);
      }
      const z = p > 2900 && p < 6000 ? clamp((p - 2900) / 1100) * (N - 1) : 0;
      if (z > 0) {
        g.strokeStyle = g.fillStyle = '#F5F3F9';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(X[0], Y[0]);
        for (let i = 1; i < N && i - 1 < z; i++) {
          const f = Math.min(1, z - i + 1);
          g.lineTo(X[i - 1] + (X[i] - X[i - 1]) * f, Y[i - 1] + (Y[i] - Y[i - 1]) * f);
        }
        g.stroke();
        for (let i = 0; i <= z && i < N; i++) {
          g.beginPath();
          g.arc(X[i], Y[i], 3.6, 0, T);
          g.fill();
        }
      }
    } else if (m.k === 'recover') {
      const s = 13,
        cs = Math.floor((w - 24) / s),
        rs = Math.floor((h - 18) / s),
        a = (w - cs * s + 3) / 2,
        b = (h - rs * s + 3) / 2,
        p = t % 5800,
        hd = (p / 3900) * cs,
        f = p > 5200 ? 1 - (p - 5200) / 600 : 1;
      for (let c = 0; c < cs; c++)
        for (let r = 0; r < rs; r++) {
          const v = R[(c * 37 + r * 11) % 240],
            d = hd - c,
            x = a + c * s,
            y = b + r * s;
          if (v > 0.92) {
            if (d > 0) {
              g.globalAlpha = f;
              g.fillStyle = '#F5F3F9';
              g.fillRect(x, y, 10, 10);
              g.globalAlpha = 1;
            } else {
              g.strokeStyle = '#8E889B';
              g.lineWidth = 1;
              g.strokeRect(x + 0.5, y + 0.5, 9, 9);
            }
          } else {
            const k = d > 0 && d < 6 ? 1 - d / 6 : 0;
            g.fillStyle = mix([29, 13, 64], [174, 134, 255], Math.min(1, k * 0.85 + (v > 0.55 ? 0.2 : 0)));
            g.fillRect(x, y, 10, 10);
          }
        }
      if (hd < cs) {
        g.fillStyle = '#F5F3F9';
        g.fillRect(a + hd * s, b - 5, 2, rs * s + 7);
      }
    } else if (m.k === 'threshold') {
      const bw = 9,
        sc = t * 0.034,
        a = Math.floor(sc / bw),
        H2 = h - 22,
        ty = h - 0.6 * H2;
      for (let i = 0; i <= w / bw + 1; i++) {
        const id = a + i,
          x = i * bw - (sc % bw),
          sp = id % 19 === 7,
          v = sp ? 0.92 : 0.1 + fr(id) * 0.4,
          y = h - v * H2;
        g.fillStyle = sp ? '#AE86FF' : '#51309E';
        g.fillRect(x, y, 6, h - y);
        if (sp) {
          g.fillStyle = '#F5F3F9';
          g.fillRect(x, y, 6, ty - y);
          const z = (w - 24 - x) / 34;
          if (z > 0 && z < 1.3) {
            g.globalAlpha = 1 - z / 1.3;
            g.strokeStyle = '#D2BBFF';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(x + 3, y + 4, 6 + z * 22, 0, T);
            g.stroke();
            g.globalAlpha = 1;
          }
        }
      }
      g.strokeStyle = '#D2BBFF';
      g.lineWidth = 1.5;
      g.setLineDash([5, 5]);
      g.beginPath();
      g.moveTo(0, ty);
      g.lineTo(w, ty);
      g.stroke();
      g.setLineDash([]);
    } else {
      const wx = w * 0.6,
        N = 13;
      g.fillStyle = '#8A5CF0';
      for (let y = 8; y < h - 8; y += 10) g.fillRect(wx, y, 3, 7);
      for (let i = 0; i < N; i++) {
        const y = 13 + (i * (h - 26)) / (N - 1),
          f = (t / (2800 + R[i] * 2600) + R[i + 40]) % 1;
        if (i % 3 !== 1) {
          g.fillStyle = '#AE86FF';
          g.fillRect(-18 + f * (w + 36), y - 2, 16, 4);
        } else {
          const b = clamp((f - 0.55) / 0.45),
            x = f < 0.55 ? -18 + (f / 0.55) * (wx + 1) : wx - 17 - eo(b) * 52;
          g.globalAlpha = 1 - b;
          g.fillStyle = '#F5F3F9';
          g.fillRect(x, y - 2, 16, 4);
          if (b > 0 && b < 0.5) {
            g.globalAlpha = 1 - b * 2;
            g.fillRect(wx - 1, y - 11, 5, 22);
          }
          g.globalAlpha = 1;
        }
      }
    }
  }

  const resize = () => {
    D = Math.min(2, window.devicePixelRatio || 1);
    mini.forEach((m) => {
      const r = m.c.getBoundingClientRect();
      m.w = r.width;
      m.h = r.height;
      m.c.width = Math.round(m.w * D);
      m.c.height = Math.round(m.h * D);
    });
  };
  resize();
  const seen = new IntersectionObserver((es) =>
    es.forEach((e) => {
      mini.find((m) => m.c === e.target).on = e.isIntersecting;
    }),
  );
  mini.forEach((m) => seen.observe(m.c));
  return {
    draw: (t, every) =>
      mini.forEach((m) => {
        if (every || m.on) mdraw(m, t);
      }),
    resize,
  };
}
