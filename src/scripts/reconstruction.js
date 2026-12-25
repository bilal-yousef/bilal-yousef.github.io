import { scenarios } from '../data/scenarios.ts';

/*
 * The opening animation: 24 hours of log activity gather into a dial, a hand
 * finds five linked events, and the dial unrolls into the incident's timeline.
 * Plain Canvas 2D. Phases: in, sweep, hold, flat, read, out, and round again.
 */
const T = Math.PI * 2;
const J = 144,
  K = 6,
  NT = J * K; // ten-minute marks, sources, marks in total
const LN = ['Memory', 'Registry', 'Prefetch', 'Event log', 'Browser', 'Network'];
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const eio = (m) => (m < 0.5 ? 4 * m * m * m : 1 - Math.pow(2 - 2 * m, 3) / 2);
const eo = (m) => 1 - Math.pow(1 - m, 3);

export function reconstruction({ hero, canvas, text, role: roleEl, roles }, still) {
  const cv = canvas,
    cx = cv.getContext('2d');
  let sd = 77;
  const rnd = () => {
    sd = (sd * 1103515245 + 12345) & 0x7fffffff;
    return sd / 0x7fffffff;
  };
  let W = 0,
    H = 0,
    D = 1,
    ox = 0,
    oy = 0,
    Rm = 0,
    x0 = 0,
    lw = 0,
    y0 = 0,
    lh = 20,
    cl = 0,
    cr = 0,
    fs = 1,
    wide = true;
  const V = new Float32Array(NT),
    Vt = new Float32Array(NT),
    En = new Float32Array(NT),
    SX = new Float32Array(NT),
    SY = new Float32Array(NT),
    SD = new Float32Array(NT);
  function vol() {
    const p = 11 + rnd() * 5;
    for (let k = 0; k < K; k++)
      for (let j = 0; j < J; j++) {
        const h = (j / J) * 24,
          w = Math.exp(-Math.pow((h - p - k * 0.4) / 5, 2));
        Vt[k * J + j] = 0.12 + rnd() * (0.18 + w * 0.62) + (rnd() > 0.965 ? 0.35 : 0);
      }
  }
  vol();
  for (let i = 0; i < NT; i++) {
    SX[i] = rnd();
    SY[i] = rnd();
    SD[i] = rnd();
  }
  const TK = [
    '4624',
    '4104',
    '4688',
    '7045',
    'cmd.exe',
    'T1059',
    '0x1F4',
    'svchost',
    'SYN',
    '443',
    'Run\\',
    'GET /',
    '4625',
    '.lnk',
    'NTUSER',
    'T1547',
    'rundll32',
    '53/udp',
    'MZ',
    'S-1-5',
  ];
  const ang = (h) => (h / 24) * T - T / 4,
    rk = (k) => Rm * (0.3 + k * 0.126),
    hm = (h) => {
      const m = Math.floor((((h % 24) + 24) % 24) * 60 + 0.5) % 1440;
      return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    };
  const mix = (p, q, t) => 'rgb(' + p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',') + ')',
    Q = 11,
    sh = [];
  for (let i = 0; i < Q; i++) sh.push(mix([81, 48, 158], [232, 218, 255], i / (Q - 1)));
  let ph = 'in',
    pt = 0,
    now = 0,
    si = 0,
    ev = scenarios[0],
    th = ang(9.17) - 1.1,
    n = 0,
    tf = [],
    M = 0,
    shock = null,
    gl = 0,
    cap = null,
    mx = -999,
    my = -999,
    px,
    py,
    po;
  const tok = [];
  function spawn(o) {
    o.x = wide ? ox - Rm * 1.35 + rnd() * Rm * 2.7 : W * (0.05 + rnd() * 0.9);
    o.k = Math.floor(rnd() * K);
    o.j = Math.floor(rnd() * J);
    o.t = 0;
    o.d = 1700 + rnd() * 1900;
    o.s = TK[Math.floor(rnd() * TK.length)];
    o.w = rnd() * 900;
    return o;
  }
  function place(k, u, r) {
    const a = u * T - T / 4;
    px = ox + Math.cos(a) * r;
    py = oy + Math.sin(a) * r;
    po = a;
    if (M > 0) {
      const m = eio(clamp(M * 1.6 - u * 0.6)),
        s = Math.sin(m * Math.PI);
      px += (x0 + u * lw - px) * m - s * 34;
      py += (y0 + k * lh - py) * m + (s * 26 * (k - 2.5)) / 2.5;
      let d = (-T / 4 - a) % (T / 2);
      if (d > T / 4) d -= T / 2;
      if (d < -T / 4) d += T / 2;
      po = a + d * m;
    }
  }
  function txt(s, x, y, f, c, al) {
    cx.font = f + ' Archivo, Arial, sans-serif';
    cx.fillStyle = c;
    cx.textAlign = al || 'left';
    cx.fillText(s, x, y);
  }
  function draw() {
    cx.setTransform(D, 0, 0, D, 0, 0);
    cx.clearRect(0, 0, W, H);
    cx.textBaseline = 'middle';
    const inn = ph === 'in' ? clamp(pt / 1700) : 1,
      dk = eo(clamp(inn * 1.3)) * (1 - eio(clamp(M * 1.25)));
    if (dk > 0.002) {
      cx.fillStyle = '#1D0D40';
      cx.beginPath();
      cx.arc(ox, oy, Rm * dk, 0, T);
      cx.fill();
      cx.lineWidth = 1.5;
      for (let q = 0; q < 2; q++) {
        const z = ((now + q * 2600) % 5200) / 5200;
        cx.globalAlpha = 0.55 * (1 - z) * dk;
        cx.strokeStyle = '#AE86FF';
        cx.beginPath();
        cx.arc(ox, oy, Rm * (1 + z * 0.17) * dk, 0, T);
        cx.stroke();
      }
      cx.globalAlpha = dk;
      cx.setLineDash([2, 7]);
      cx.lineDashOffset = now * 0.012;
      cx.strokeStyle = '#8A5CF0';
      cx.beginPath();
      cx.arc(ox, oy, Rm * 0.985 * dk, 0, T);
      cx.stroke();
      cx.setLineDash([26, 14]);
      cx.lineDashOffset = -now * 0.02;
      cx.strokeStyle = '#51309E';
      cx.beginPath();
      cx.arc(ox, oy, Rm * 0.215 * dk, 0, T);
      cx.stroke();
      cx.setLineDash([]);
      cx.globalAlpha = 1;
    }
    const sw = ph === 'sweep' || ph === 'hold' ? clamp(pt / 400) : ph === 'flat' ? 1 - clamp(pt / 300) : 0,
      hand = ph === 'hold' ? 1 : sw;
    if (sw > 0) {
      cx.globalAlpha = 0.3 * sw;
      cx.fillStyle = '#5A2BC4';
      cx.beginPath();
      cx.moveTo(ox, oy);
      cx.arc(ox, oy, Rm * 0.97, th - 0.42, th);
      cx.fill();
      cx.globalAlpha = 1;
    }
    const P = sh.map(() => []),
      mL = Rm * 0.118;
    let i = 0;
    for (let k = 0; k < K; k++)
      for (let j = 0; j < J; j++, i++) {
        const u = j / J;
        place(k, u, rk(k) + Math.sin(u * T * 3 + now * 0.0014 + k * 0.9) * 2.4 * (1 - M));
        let len = V[i] * (mL + (16 - mL) * M),
          b = En[i];
        if (sw > 0) {
          let d = (th - po) % T;
          if (d < 0) d += T;
          const q = 1 - d / 2.1;
          if (q > 0) {
            b += q * q * sw;
            len *= 1 + q * q * 0.5 * sw;
          }
        }
        if (M > 0) {
          b = b * (1 - M) + M * 0.3;
          for (let e = 0; e < ev.length; e++)
            if (ev[e][1] === k) {
              const q = Math.abs(ev[e][0] / 24 - u) * J;
              if (q < 4) b = Math.max(b, M * (1 - q / 6));
            }
        }
        if (shock) {
          const dx = px - shock.x,
            dy = py - shock.y,
            ds = Math.hypot(dx, dy) || 1,
            q = 1 - Math.abs(ds - shock.t * 0.36) / 34;
          if (q > 0) {
            const f = q * (1 - shock.t / 950);
            px += (dx / ds) * 13 * f;
            py += (dy / ds) * 13 * f;
            b += f * 0.9;
            len *= 1 + f * 0.8;
          }
        }
        const gx = px - mx,
          gy = py - my,
          gd = gx * gx + gy * gy;
        if (gd < 5600) {
          const q = 1 - Math.sqrt(gd) / 75;
          px += gx * 0.22 * q;
          py += gy * 0.22 * q;
          b += q * 0.8;
          len *= 1 + q * 0.9;
        }
        if (inn < 1) {
          const q = eio(clamp(inn * 1.7 - SD[i] * 0.7));
          px = SX[i] * W + (px - SX[i] * W) * q;
          py = SY[i] * H + (py - SY[i] * H) * q;
          po += (1 - q) * 3;
          b = Math.max(b, 1 - q) * 0.8;
        }
        const c = (Math.cos(po) * len) / 2,
          s = (Math.sin(po) * len) / 2;
        P[Math.round(clamp(b) * (Q - 1))].push(px - c, py - s, px + c, py + s);
      }
    cx.lineWidth = wide ? 2.2 : 1.7;
    P.forEach((p, z) => {
      if (!p.length) return;
      cx.strokeStyle = sh[z];
      cx.beginPath();
      for (let q = 0; q < p.length; q += 4) {
        cx.moveTo(p[q], p[q + 1]);
        cx.lineTo(p[q + 2], p[q + 3]);
      }
      cx.stroke();
    });
    if (M < 0.05 && inn > 0.6) {
      cx.font = "400 12px 'JetBrains Mono', Consolas, monospace";
      cx.textAlign = 'center';
      cx.fillStyle = '#C9AEFF';
      tok.forEach((o) => {
        if (o.w > 0) return;
        const q = clamp(o.t / o.d),
          e = q * q,
          a = ang((o.j / J) * 24),
          r = rk(o.k),
          tx = ox + Math.cos(a) * r,
          ty = oy + Math.sin(a) * r,
          c1 = (1 - e) * (1 - e),
          c2 = 2 * e * (1 - e),
          c3 = e * e;
        cx.globalAlpha = Math.min(1, q * 4) * (1 - e * e * e) * 0.9;
        cx.fillText(o.s, o.x * c1 + o.x * c2 + tx * c3, (H + 12) * c1 + (H - 110) * c2 + ty * c3);
      });
      cx.globalAlpha = 1;
    }
    if (hand > 0) {
      const c = Math.cos(th),
        s = Math.sin(th);
      cx.globalAlpha = hand;
      cx.strokeStyle = '#F5F3F9';
      cx.lineWidth = 2;
      cx.beginPath();
      cx.moveTo(ox + c * Rm * 0.24, oy + s * Rm * 0.24);
      cx.lineTo(ox + c * Rm * 1.03, oy + s * Rm * 1.03);
      cx.stroke();
      txt(
        hm(((th + T / 4) / T) * 24),
        ox,
        oy + 1,
        '700 ' + Math.round(Rm * 0.125) + 'px',
        '#F5F3F9',
        'center',
      );
      cx.globalAlpha = 1;
    }
    if (M > 0.6) {
      const f = clamp((M - 0.6) / 0.4);
      cx.globalAlpha = f;
      LN.forEach((l, k) => txt(l, x0 - 14, y0 + k * lh, '400 13px', '#8E889B', 'right'));
      for (let h = 0; h <= 24; h += 6)
        txt(
          String(h).padStart(2, '0') + ':00',
          x0 + (h / 24) * lw,
          y0 + K * lh + 4,
          '400 13px',
          '#8E889B',
          h === 24 ? 'right' : h ? 'center' : 'left',
        );
      cx.globalAlpha = 1;
    }
    const pts = [];
    for (let e = 0; e < n; e++) {
      place(ev[e][1], ev[e][0] / 24, rk(ev[e][1]));
      pts.push([px, py]);
    }
    const fd = ph === 'out' ? 1 - clamp(pt / 500) : 1;
    cx.globalAlpha = fd;
    for (let e = 1; e < n; e++) {
      const q = eo(clamp(tf[e] / 480)),
        [a, b] = pts[e - 1],
        [c, d] = pts[e];
      cx.strokeStyle = '#fff';
      cx.lineWidth = 2.5;
      cx.beginPath();
      cx.moveTo(a, b);
      cx.lineTo(a + (c - a) * q, b + (d - b) * q);
      cx.stroke();
    }
    pts.forEach(([x, y], e) => {
      const q = clamp(tf[e] / 180);
      cx.fillStyle = '#000';
      cx.beginPath();
      cx.arc(x, y, 10 * q, 0, T);
      cx.fill();
      cx.fillStyle = '#fff';
      cx.beginPath();
      cx.arc(x, y, 5.5 * q, 0, T);
      cx.fill();
      if (tf[e] < 1000) {
        const z = tf[e] / 1000;
        cx.globalAlpha = fd * (1 - z);
        cx.strokeStyle = '#D2BBFF';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.arc(x, y, 10 + z * 46, 0, T);
        cx.stroke();
        cx.globalAlpha = fd;
      }
    });
    if (ph === 'read' && pts.length === 5) {
      const z = ((pt % 2200) / 2200) * 4,
        e = Math.min(3, Math.floor(z)),
        f = z - e,
        x = pts[e][0] + (pts[e + 1][0] - pts[e][0]) * f,
        y = pts[e][1] + (pts[e + 1][1] - pts[e][1]) * f;
      cx.fillStyle = '#AE86FF';
      cx.beginPath();
      cx.arc(x, y, 5, 0, T);
      cx.fill();
    }
    cx.globalAlpha = 1;
    if (wide && (ph === 'read' || ph === 'out' || (ph === 'flat' && pt > 900))) {
      const b = ph === 'flat' ? pt - 900 : ph === 'read' ? pt + 700 : 9999,
        lx = ox - Rm * 0.48;
      const g = (a) => {
        const v = eo(clamp((b - a) / 320));
        cx.globalAlpha = v * fd;
        return (1 - v) * 18;
      };
      const s = Math.round((ev[4][0] - ev[0][0]) * 60),
        px1 = (n) => Math.round(n * fs) + 'px';
      let d = g(0);
      txt(
        'One incident, ' + Math.floor(s / 60) + ' h ' + (s % 60) + ' min',
        lx + d,
        104,
        '700 ' + px1(20),
        '#F5F3F9',
      );
      ev.forEach((e, z) => {
        const y = 104 + (46 + z * 50) * fs;
        d = g(140 + z * 110);
        txt(hm(e[0]), lx + d, y, '600 ' + px1(15), '#AE86FF');
        txt(e[2], lx + 56 * fs + d, y, '500 ' + px1(15), '#F5F3F9');
        txt(LN[e[1]], lx + 56 * fs + d, y + 20 * fs, '400 ' + px1(14), '#8E889B');
      });
      cx.globalAlpha = 1;
    }
    if (cap && M < 0.1 && ph !== 'out') {
      const q = Math.floor(cap.t / 20),
        s = [...cap.s]
          .map((c, z) => (z < q ? c : z < q + 4 ? '#/|=+<>:'[Math.floor(rnd() * 8)] : ''))
          .join('');
      cx.globalAlpha = 1 - clamp(M * 10);
      const y = oy + Rm + 38;
      cx.font = '600 17px Archivo, Arial, sans-serif';
      const w = cx.measureText(cap.s).width + 24;
      cx.clearRect(ox - w / 2, y - 16, w, 50);
      txt(s, ox - w / 2 + 12, y, '600 17px', '#F5F3F9');
      txt(cap.u, ox - w / 2 + 12, y + 22, '400 14px', '#8E889B');
      cx.globalAlpha = 1;
    }
    if (gl > 0 && M < 0.02) {
      cx.setTransform(1, 0, 0, 1, 0, 0);
      for (let z = 0; z < 6; z++) {
        const h = (4 + rnd() * 16) * D,
          y = (oy - Rm + rnd() * 2 * Rm) * D,
          x = (ox - Rm) * D,
          w = Math.min(2 * Rm * D, cv.width - x),
          dx = (rnd() - 0.5) * 44 * D;
        if (y > 0 && y + h < cv.height) cx.drawImage(cv, x, y, w, h, x + dx, y, w, h);
      }
    }
  }
  function go(p) {
    ph = p;
    pt = 0;
  }
  function hit(e) {
    n = e + 1;
    tf[e] = 0;
    cap = { s: hm(ev[e][0]) + '  ' + ev[e][2], u: LN[ev[e][1]] + ', event ' + (e + 1) + ' of 5', t: 0 };
    place(ev[e][1], ev[e][0] / 24, rk(ev[e][1]));
    shock = { x: px, y: py, t: 0 };
    gl = 170;
  }
  function step(dt) {
    now += dt;
    pt += dt;
    role(dt);
    if (gl > 0) gl -= dt;
    if (cap) cap.t += dt;
    if (shock) {
      shock.t += dt;
      if (shock.t > 950) shock = null;
    }
    for (let e = 0; e < n; e++) tf[e] += dt;
    const r = 1 - Math.pow(0.994, dt),
      dc = Math.pow(0.9965, dt);
    for (let i = 0; i < NT; i++) {
      V[i] += (Vt[i] - V[i]) * r;
      En[i] *= dc;
    }
    if (M === 0)
      tok.forEach((o) => {
        if (o.w > 0) {
          o.w -= dt;
          return;
        }
        o.t += dt;
        if (o.t >= o.d) {
          const c = o.k * J + o.j;
          for (let z = -2; z < 3; z++)
            En[o.k * J + ((o.j + z + J) % J)] = Math.max(
              En[o.k * J + ((o.j + z + J) % J)],
              1 - Math.abs(z) * 0.28,
            );
          V[c] = Math.min(1.1, V[c] + 0.5);
          spawn(o);
        }
      });
    if (ph === 'in') {
      if (pt > 1700) go('sweep');
    } else if (ph === 'sweep') {
      th += dt * 0.00062;
      while (n < 5 && th >= ang(ev[n][0])) hit(n);
      if (n === 5) go('hold');
    } else if (ph === 'hold') {
      th += dt * 0.00012;
      if (pt > 1500) go('flat');
    } else if (ph === 'flat') {
      M = clamp(pt / 1700);
      if (pt > 1700) go('read');
    } else if (ph === 'read') {
      if (pt > 5200) {
        vol();
        go('out');
      }
    } else if (ph === 'out') {
      if (pt > 500) n = 0;
      M = 1 - clamp(pt / 1700);
      if (pt > 1700) {
        M = 0;
        si = (si + 1) % scenarios.length;
        ev = scenarios[si];
        th = ang(ev[0][0]) - 0.9;
        tf = [];
        cap = null;
        go('sweep');
      }
    }
  }

  function size() {
    const r = hero.getBoundingClientRect(),
      t = text.getBoundingClientRect();
    W = r.width;
    H = r.height;
    wide = W >= 640;
    const pad = wide ? 32 : 18,
      half = Math.min(1120, W - pad * 2) / 2;
    cl = W / 2 - half;
    cr = W / 2 + half;
    if (wide) {
      Rm = Math.min((cr - cl) * 0.305, 285, (H - 168) / 2);
      ox = cr - Rm + 14;
      oy = 84 + Rm;
      lh = 20;
      y0 = H - K * lh - 34;
      x0 = cl + 78;
    } else {
      Rm = Math.min(W * 0.43, 190);
      ox = W / 2;
      oy = t.bottom - r.top + Rm + 34;
      lh = 20;
      y0 = oy - 20;
      x0 = 84;
    }
    lw = cr - x0;
    fs = clamp((Rm - 188) / 97) * 0.2 + 1;
    D = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * D);
    cv.height = Math.round(H * D);
  }
  let ri = 0,
    rt = 900;
  function role(dt) {
    rt += dt;
    if (rt > 3200) {
      rt = 0;
      ri = (ri + 1) % roles.length;
    }
    const q = Math.floor(rt / 30),
      w = roles[ri];
    if (q <= w.length + 1)
      roleEl.textContent =
        [...w]
          .map((c, z) => (z < q ? c : z < q + 3 ? '#/|=+<>:'[Math.floor(Math.random() * 8)] : ''))
          .join('') || '\u00a0';
  }

  size();
  for (let z = 0; z < (wide ? 30 : 16); z++) tok.push(spawn({}));
  if (still) {
    V.set(Vt);
    n = 5;
    tf = [2e3, 2e3, 2e3, 2e3, 2e3];
    M = 1;
    ph = 'read';
    pt = 1500;
  }
  hero.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect();
    mx = e.clientX - r.left;
    my = e.clientY - r.top;
  });
  hero.addEventListener('pointerleave', () => {
    mx = my = -999;
  });
  draw();
  return {
    step,
    draw,
    resize() {
      size();
      draw();
    },
    get phase() {
      return ph;
    },
  };
}
