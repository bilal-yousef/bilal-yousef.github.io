/* Page background: slow fingerprint ridges, and log characters drifting like ash. */
import { GOLD } from './ridges.js';
const FS = `#extension GL_OES_standard_derivatives : enable
precision highp float;uniform vec2 R;uniform float t,px,sy;uniform vec2 m;uniform vec3 acc;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 c=gl_FragCoord.xy/px;vec2 V=R/px;vec2 p=vec2(c.x,c.y-sy)/620.;
vec2 w=vec2(n(p*1.1+vec2(t*.030,3.)),n(p*1.1+vec2(8.,-t*.026)))-.5;
vec2 q=p+w*.95;vec2 o=vec2(1.55+.12*sin(t*.07),.62);
float d=distance(c,m);float near=exp(-d*d/42000.);
float f=length((q-o)*vec2(1.,.80))*25.+n(q*1.7+t*.02)*5.-near*.9;
float e=fwidth(f);float a=abs(fract(f)-.5);float l=smoothstep(.045+e,.045,a)*smoothstep(.9,.35,e);
l*=smoothstep(.25,.30,n(p*7.+floor(f)*3.7));
float fade=.35+.65*n(p*.9+vec2(5.,t*.02));
float s=mod(t*.085,1.9)-.45;float sweep=exp(-pow((c.x/V.x+.22*c.y/V.y-s)*7.,2.));
vec3 ink=vec3(.96,.95,.92);vec3 col=ink*l*(.085*fade*fade+.03*sweep)+acc*l*(.26*near+.17*sweep);
gl_FragColor=vec4(col,max(col.r,max(col.g,col.b)));}`;
export function background(ridge, ash, still) {
  const S = { source: null };
  const gl = ridge.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' }),
    cx = ash.getContext('2d');
  let u = null,
    W = 0,
    H = 0,
    D = 1,
    t = still ? 20 : 20 + ((Date.now() / 1000) % 3600),
    mx = -999,
    my = -999,
    sx = -999,
    syy = -999;
  if (gl) {
    gl.getExtension('OES_standard_derivatives');
    const p = gl.createProgram();
    for (const [k, src] of [
      [gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'],
      [gl.FRAGMENT_SHADER, FS],
    ]) {
      const s = gl.createShader(k);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    u = Object.fromEntries(['R', 't', 'px', 'sy', 'm', 'acc'].map((n) => [n, gl.getUniformLocation(p, n)]));
  }
  const bits = [],
    R = Math.random;
  const spawn = (b, any) => {
    const z = 0.35 + R() * 0.65,
      s = S.source?.();
    b.z = z;
    b.g = '0123456789ABCDEF'[(R() * 16) | 0];
    b.gold = R() < 0.22;
    b.life = 0;
    b.max = 9 + R() * 12;
    b.sp = R() * 6.28;
    b.turn = 0;
    if (s && !any && R() < 0.45) {
      b.x = s.x + R() * s.w;
      b.y = s.y + R() * s.h;
      b.vx = 14 + R() * 26;
      b.vy = -6 - R() * 16;
    } else {
      b.x = R() * W * 1.1 - W * 0.1;
      b.y = any ? R() * H : H + 12;
      b.vx = 4 + R() * 12;
      b.vy = -(10 + R() * 20) * z;
    }
    return b;
  };
  const size = () => {
    const w = innerWidth,
      h = innerHeight;
    if (w === W && h === H) return;
    W = w;
    H = h;
    D = Math.min(2, devicePixelRatio || 1);
    ash.width = W * D;
    ash.height = H * D;
    const k = Math.min(D, 1.25);
    ridge.width = W * k;
    ridge.height = H * k;
    const n = Math.round(Math.min(90, Math.max(26, (W * H) / 15000)));
    while (bits.length < n) bits.push(spawn({}, true));
    bits.length = n;
    for (const b of bits) b.life = R() * b.max;
  };
  const frame = (dt) => {
    size();
    t += dt;
    sx += (mx - sx) * Math.min(1, dt * 5);
    syy += (my - syy) * Math.min(1, dt * 5);
    if (gl) {
      const k = ridge.width / W;
      gl.viewport(0, 0, ridge.width, ridge.height);
      gl.uniform2f(u.R, ridge.width, ridge.height);
      gl.uniform1f(u.t, t);
      gl.uniform1f(u.px, k);
      gl.uniform1f(u.sy, scrollY * 0.35);
      gl.uniform2f(u.m, sx, H - syy);
      gl.uniform3f(u.acc, 0.83, 0.66, 0.29);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    cx.setTransform(D, 0, 0, D, 0, 0);
    cx.clearRect(0, 0, W, H);
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life += dt;
      b.turn += dt;
      if (b.life > b.max || b.x > W + 20 || b.y < -20) {
        if (b.extra) {
          bits.splice(i, 1);
          continue;
        }
        spawn(b);
      }
      if (b.turn > 1.1 + b.z) {
        b.turn = 0;
        b.g = '0123456789ABCDEF'[(R() * 16) | 0];
      }
      const dx = b.x - mx,
        dy = b.y - my,
        q = dx * dx + dy * dy;
      if (q < 14400 && q > 1) {
        const f = ((1 - q / 14400) * 120 * dt) / Math.sqrt(q);
        b.x += dx * f;
        b.y += dy * f;
      }
      b.x += (b.vx + 12 * Math.sin(t * 0.5 + b.sp + b.y * 0.008)) * dt;
      b.y += (b.vy + 6 * Math.cos(t * 0.4 + b.sp)) * dt;
      const a = Math.min(1, b.life / 1.5, (b.max - b.life) / 2.5) * b.z * (b.gold ? 0.62 : 0.34);
      if (a <= 0) continue;
      cx.globalAlpha = a;
      cx.fillStyle = b.gold ? GOLD : '#f5f2ea';
      cx.font = `600 ${Math.round(8 + b.z * 6)}px "JetBrains Mono",monospace`;
      cx.fillText(b.g, b.x, b.y);
    }
    cx.globalAlpha = 1;
  };
  const burst = () => {
    const s = S.source?.();
    if (!s || still || bits.length > 260) return;
    for (let i = 0; i < 110; i++) {
      const b = spawn({ extra: true });
      b.x = s.x + s.w * (R() - 0.55);
      b.y = s.y + s.h * R();
      b.vx = (R() - 0.35) * 90;
      b.vy = -12 - R() * 50;
      b.max = 3.5 + R() * 4;
      b.life = 0.4;
      bits.push(b);
    }
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (mx < -900) {
      sx = e.clientX;
      syy = e.clientY;
    }
    mx = e.clientX;
    my = e.clientY;
  });
  document.documentElement.addEventListener('pointerleave', () => {
    mx = my = -999;
  });
  return { S, frame, burst };
}
