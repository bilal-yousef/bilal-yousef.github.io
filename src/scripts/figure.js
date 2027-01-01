/* Original hooded figure, modelled with distance fields and drawn in log characters. */
const VS = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}`;
const SCENE = `precision highp float;uniform vec2 R;uniform float t;uniform vec2 look;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;}
${NOISE}
vec3 head(vec3 p){p.y+=.35;p.xz*=rot(look.x);p.yz*=rot(look.y);p.y-=.35;return p;}
float skull(vec3 p){vec3 q=vec3(abs(p.x),p.yz);
float d=ell(p-vec3(0,.28,-.05),vec3(.74,.80,.86));
d=smin(d,ell(p-vec3(0,-.36,.22),vec3(.47,.56,.52)),.25);
d=smin(d,length(q-vec3(.44,-.11,.50))-.16,.18);
d=smin(d,cap(q,vec3(.07,.17,.78),vec3(.50,.25,.56),.085),.13);
d=smin(d,ell(p-vec3(0,-.80,.44),vec3(.30,.15,.24)),.16);
vec3 e=q-vec3(.28,.02,.82);e.xy*=rot(-.28);
d=smax(d,-ell(e,vec3(.215,.15,.32)),.06);
vec3 n=q-vec3(.05,-.25,.84);n.xy*=rot(.34);
d=smax(d,-ell(n,vec3(.055,.125,.2)),.03);
d=smax(d,-ell(q-vec3(.50,-.50,.52),vec3(.14,.25,.26)),.12);
float fr=smoothstep(.35,.6,p.z),my=p.y+.56-.10*p.x*p.x;
float bd=smoothstep(.17,.11,abs(my))*fr*smoothstep(.40,.30,q.x);
d+=bd*.020*smoothstep(.25,.95,cos(p.x*50.));
d+=.030*smoothstep(.030,.0,abs(my))*fr*smoothstep(.44,.34,q.x);
return d*.9;}
float hood(vec3 p){vec3 q=vec3(abs(p.x),p.yz),h=p-vec3(0,.20,-.14);
h.y-=.16*smoothstep(0.,1.,h.z+.2)*smoothstep(.9,0.,q.x);
float fo=.030*sin(h.y*5.+q.x*6.+h.z*3.+.25*sin(t*.7+h.y*2.))+.016*sin(h.z*11.-h.y*7.);
float s=abs(ell(h,vec3(1.00,1.20,1.10))+fo)-.05;
float o=(length(vec2(q.x/.66,(p.y+.04)/1.02))-1.)*.6;
return smax(s,-max(o,.12-p.z),.09);}
float cloak(vec3 p){vec3 q=vec3(abs(p.x),p.yz);
float f=.045*sin(p.x*7.+p.y*4.+sin(p.z*5.)+.3*sin(t*.6+p.x))+.03*sin(p.y*15.+p.x*5.+n3(p*2.)*5.);
float r=length(p.xz*vec2(1.,1.12)-vec2(0.,.06));
float c=length(vec2(r-.72,(p.y+1.16+.16*smoothstep(0.,.9,p.z))*.86))-.27+f;
float s=ell(p-vec3(0,-2.22,-.15),vec3(2.05,1.05,.86))+f*.9;
return smin(c,s,.22);}
vec2 map(vec3 p){vec3 k=head(p);vec2 r=vec2(skull(k),1.);float h=min(hood(k),cloak(p));if(h<r.x)r=vec2(h,2.);r.x*=.82;return r;}
vec3 nor(vec3 p){vec2 e=vec2(.004,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
void main(){vec2 u=(gl_FragCoord.xy*2.-R)/R.y;
float z=4.5;vec3 o=vec3(0,-.14,z),d=normalize(vec3(u*.40,-1.));
float s=z-2.2,m=0.;bool hit=false;
for(int i=0;i<84;i++){vec2 h=map(o+d*s);if(h.x<.0018){hit=true;m=h.y;break;}s+=h.x;if(s>z+1.9)break;}
float l=0.,g=0.,a=0.;
if(hit){vec3 p=o+d*s,n=nor(p),k=head(p),L=normalize(vec3(-.62,.66,.62));a=1.;
float ao=0.;for(int i=1;i<5;i++){float e=.07*float(i);ao+=(e-map(p+n*e).x)/e*.25;}ao=clamp(1.-ao*.95,0.,1.);
float sh=1.,q=.04;for(int i=0;i<16;i++){float h=map(p+n*.01+L*q).x;sh=min(sh,7.*h/q);q+=clamp(h,.03,.18);if(h<.002||q>2.4)break;}sh=clamp(sh,0.,1.);
float df=max(dot(n,L),0.)*sh,rim=pow(1.-max(dot(n,-d),0.),3.)*smoothstep(-.1,.7,n.x)*ao;
float alb=m<1.5?1.02:.30;if(m<1.5)alb*=.86+.28*n3(k*7.)*n3(k*23.+3.);
l=alb*(df*1.05+.13*ao+.10*max(n.y,0.)*ao);
l+=.22*pow(max(dot(reflect(d,n),L),0.),24.)*sh*(m<1.5?.6:.3);
g=rim*(m<1.5?.55:.95);}
for(int i=0;i<2;i++){float sg=i==0?-1.:1.;vec3 e=vec3(sg*.275,.015,.66);e.y-=.35;e.yz*=rot(-look.y);e.xz*=rot(-look.x);e.y+=.35;
vec3 v=e-o;float te=dot(v,d);if(!hit||s>te-.16){float dd=length(v-d*te);float fl=.9+.1*sin(t*2.1);g+=fl*(smoothstep(.050,.022,dd)+.010/(dd*dd+.012)*.45);l+=smoothstep(.030,.010,dd)*.8;a=max(a,smoothstep(.2,.02,dd));}}
float ft=smoothstep(-1.02,-.50,u.y);
gl_FragColor=vec4(l*ft,min(g,1.)*ft,hit?clamp((z+1.9-s)/3.8,0.,1.):0.,a*ft);}`;
const POST = `precision highp float;uniform sampler2D T,G;uniform vec2 R;uniform float t,gone,fall,px;const vec3 ink=vec3(.96,.95,.92),acc=vec3(.83,.66,.29);
${NOISE}
vec4 S(vec2 u){return texture2D(T,u);}
void main(){vec2 u=gl_FragCoord.xy/R;vec2 c=gl_FragCoord.xy;
float nz=fbm(vec3(u*vec2(4.,5.)-vec2(0.,t*.07),t*.09));
vec2 w=u+vec2(nz-.5,-.35*nz)*gone*.30;vec4 s=S(w);vec3 col=vec3(0.);float al=0.;
vec2 cs=vec2(5.,8.)*px;vec2 id=floor(c/cs);float dr=h21(vec2(id.y,3.));
vec2 cc=(id+.5)*cs/R;float n2=fbm(vec3(cc*6.,t*.25));cc+=vec2(n2-.5,-.35*n2)*gone*.30;vec4 q=S(cc);float v=smoothstep(.05,.80,q.r);
float side=smoothstep(.50,.98,cc.x+n2*.5-.12);float keep=step(side*.92,h21(id+floor(t*3.+dr*9.)))*step(fall*1.08-.04,.55*h21(id+31.)+.45*cc.y);
float gi=floor(h21(id+floor(t*(.5+dr*2.5)+dr*17.))*16.);vec2 f=fract(c/cs);float gph=texture2D(G,vec2((gi+f.x)/16.,f.y)).r;
float b=max(v,q.g*.9)*keep;col=(mix(ink,acc,clamp(q.g*1.4,0.,1.))*(.07+1.35*b))*gph*step(.045,b);
float dust=step(.986,h21(id+floor(t*1.5+dr*5.)))*smoothstep(.45,.8,u.x)*smoothstep(1.,.75,u.x)*smoothstep(.1,.3,u.y);col+=acc*gph*dust*.5*(1.-fall);
al=q.a*keep*.9;
if(gone>.01){float q=nz+.10*(h21(floor(c/(2.*px)))-.5)+.22*(u.y-.5);float th=mix(.10,.92,gone);float ds=smoothstep(th-.015,th+.015,q);float eg=ds*(1.-smoothstep(th+.01,th+.06,q));float lm=max(col.r,max(col.g,col.b));col=mix(col,acc*(.25*s.a+lm),eg)*ds;al*=ds;}
float sm=fbm(vec3(u*vec2(2.6,3.2)+vec2(t*.03,-t*.05),t*.05+4.));sm=smoothstep(.46,.85,sm)*smoothstep(0.,.25,u.y)*smoothstep(1.,.55,u.y)*smoothstep(0.,.3,u.x)*smoothstep(1.,.7,u.x);
float sA=sm*(.16+.5*gone);col+=ink*.55*sA*(1.-al*.9);
al=clamp(max(al,sA),0.,1.);gl_FragColor=vec4(min(col,vec3(1.)),max(al,max(col.r,max(col.g,col.b))));}`;

export function figure(canvas, still) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const shader = (type, src) => {
    const x = gl.createShader(type);
    gl.shaderSource(x, src);
    gl.compileShader(x);
    return x;
  };
  const program = (src) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, src));
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    return { p, u: null };
  };
  // Compiling happens in the background where the browser allows it; until then the log characters stand in.
  const ready = (o) => {
    if (o.u) return true;
    if (par && !gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) return false;
    o.u = {};
    for (let i = 0; i < gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(o.p, i);
      o.u[name] = gl.getUniformLocation(o.p, name);
    }
    return true;
  };
  const A = program(SCENE),
    B = program(POST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const texture = () => {
    const x = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, x);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return x;
  };
  const T = texture(),
    G = texture(),
    frame = gl.createFramebuffer();
  const sheet = document.createElement('canvas');
  sheet.width = 16 * 28;
  sheet.height = 44;
  const sx = sheet.getContext('2d');
  sx.fillStyle = '#fff';
  sx.font = '700 36px "JetBrains Mono", Consolas, monospace';
  sx.textAlign = 'center';
  sx.textBaseline = 'middle';
  [...'0123456789ABCDEF'].forEach((c, i) => sx.fillText(c, i * 28 + 14, 24));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  const S = { gone: 0, want: 0, fall: 0 };
  let W = 0,
    H = 0,
    w = 0,
    h = 0,
    D = 1,
    lx = -0.26,
    ly = 0,
    tx = -0.28,
    ty = 0,
    moved = -1e9,
    time = 2;
  const size = () => {
    const r = canvas.getBoundingClientRect();
    D = Math.min(2, devicePixelRatio || 1);
    const nW = Math.round(r.width * D),
      nH = Math.round(r.height * D);
    if (!nW || (nW === W && nH === H)) return;
    W = canvas.width = nW;
    H = canvas.height = nH;
    const k = Math.min(1, 460 / H);
    w = Math.round(W * k);
    h = Math.round(H * k);
    gl.bindTexture(gl.TEXTURE_2D, T);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T, 0);
  };
  const draw = () => {
    if (!(ready(A) & ready(B))) return false;
    size();
    gl.useProgram(A.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(A.u.R, w, h);
    gl.uniform1f(A.u.t, time);
    gl.uniform2f(A.u.look, lx, ly);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(B.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, G);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, T);
    gl.uniform1i(B.u.T, 0);
    gl.uniform1i(B.u.G, 1);
    gl.uniform2f(B.u.R, W, H);
    gl.uniform1f(B.u.t, time);
    gl.uniform1f(B.u.gone, S.gone);
    gl.uniform1f(B.u.fall, S.fall);
    gl.uniform1f(B.u.px, D);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  };
  const step = (dt) => {
    time += dt;
    if (performance.now() - moved > 2500) {
      tx = -0.26 + 0.34 * Math.sin(time * 0.37);
      ty = 0.05 * Math.sin(time * 0.53);
    }
    lx += (tx - lx) * Math.min(1, dt * 3.2);
    ly += (ty - ly) * Math.min(1, dt * 3.2);
    S.gone += Math.sign(S.want - S.gone) * Math.min(Math.abs(S.want - S.gone), dt * 0.9);
    if (S.gone > 0.99) S.want = 0;
  };
  addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect(),
      clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    tx = clamp(((e.clientX - r.left - r.width / 2) / innerWidth) * 1.5, -0.75, 0.75);
    ty = clamp(((e.clientY - r.top - r.height * 0.4) / innerHeight) * 0.5, -0.22, 0.28);
    moved = performance.now();
  });
  return {
    S,
    draw,
    step,
    vanish: () => {
      if (!still) S.want = 1;
    },
  };
}
