/* Fingerprint covers. The same seed always draws the same print. */
export const GOLD = '#d4a94a';
const ring = (s, W, H, i, a) => {
  const w = i * 9 * (1 + 0.16 * Math.sin(a * 2 + s) + 0.07 * Math.sin(a * 3 + i * 0.09 + s * 3)) + 9 * Math.sin(a * 5 + i * 0.22 + s * 2);
  return [W * (0.35 + 0.3 * Math.sin(s * 7) ** 2) + Math.cos(a) * w * 0.86, H * (0.45 + 0.2 * Math.cos(s * 5)) + Math.sin(a) * w * 1.12];
};
export function ridges(x, W, H, s, { sealed, n = 74, wide = 3.2 } = {}) {
  x.fillStyle = '#0b0a08';
  x.fillRect(0, 0, W, H);
  for (let i = 2; i < n; i++) {
    x.beginPath();
    for (let a = 0; a <= 6.3; a += 0.03) {
      const [px, py] = ring(s, W, H, i, a);
      a ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    const lit = (i + Math.floor(s * 5)) % 11 === 0;
    x.setLineDash([60 + 40 * Math.sin(i * s), 8 + 10 * Math.abs(Math.sin(i * 3.1 + s)), 140, 5]);
    x.lineDashOffset = i * 37 * s;
    x.strokeStyle = lit ? GOLD : `rgb(245 242 234/${0.16 + 0.5 * Math.max(0, Math.sin(i * 0.16 + s))})`;
    x.lineWidth = lit ? wide + 0.8 : wide;
    if (sealed) x.globalAlpha = lit ? 0.4 : 0.5;
    x.stroke();
  }
  x.globalAlpha = 1;
  x.setLineDash([]);
  if (!sealed) return;
  x.fillStyle = '#070706';
  for (let k = 0; k < 5; k++)
    x.fillRect(
      W * (0.06 + 0.3 * Math.abs(Math.sin(s * 9 + k * 2))),
      H * (0.1 + 0.19 * k),
      W * (0.3 + 0.3 * Math.abs(Math.cos(s * 4 + k))),
      H * 0.085,
    );
}
/** Draws every `canvas[data-seed]` on the page at its current size. */
export function prints() {
  for (const c of document.querySelectorAll('canvas[data-seed]')) {
    const r = c.getBoundingClientRect();
    if (!r.width) continue;
    c.width = r.width * 2;
    c.height = r.height * 2;
    ridges(c.getContext('2d'), c.width, c.height, +c.dataset.seed, { sealed: 'sealed' in c.dataset, n: Math.max(74, Math.ceil(c.width / 11)) });
  }
}
/** Points along the ridges, where the falling characters land. */
export function points(c) {
  const out = [],
    W = c.width,
    H = c.height,
    s = +c.dataset.seed;
  for (let i = 2; i < 74; i += 3) {
    let px,
      py,
      d = 99;
    for (let a = 0; a <= 6.3; a += 0.01) {
      const [x, y] = ring(s, W, H, i, a);
      if (px !== undefined) d += Math.hypot(x - px, y - py);
      [px, py] = [x, y];
      if (d <= 17) continue;
      d = 0;
      if (x > 8 && y > 10 && x < W - 8 && y < H - 10) out.push([x / 2, y / 2]);
    }
  }
  return out;
}
