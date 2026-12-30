// The winter night: sky, moon, firs, limbs, snow. Everything is lit by the same light as the squirrels.
import { THREE, V3, U, GL_LIGHT, GL_V, clamp, lerp, smooth, rng, depthMat } from './gfx.js';
export const T = {};
U.uBlob = { value: new THREE.Vector4(0, 0, -99, 1) }; U.uSnowT = { value: null }; U.uBarkT = { value: null }; U.uNoiT = { value: null }; U.uRockT = { value: null }; U.uWoodT = { value: null }; U.uGust = { value: 1 }; U.uVA = { value: null }; U.uVB = { value: null }; U.uVis = { value: new THREE.Vector4(1, .62, 0, 1) }; U.uMoonT = { value: null }; U.uMoonS = { value: .062 }; U.uDeep = { value: 0 }; U.uSkyK = { value: new V3(1, 1, 1) }; U.uSnowC = { value: new V3(.86, .89, .94) };
export function loadTex(base, onDone, small) {
  const L = new THREE.TextureLoader(), get = (n, f = {}) => new Promise((ok, no) => L.load(base + n + '.webp', t => { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = f.tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = f.an || 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; T[n] = t; onDone?.(n); ok(t); }, undefined, () => no(new Error('picture ' + n))));
  return Promise.all([get('bough_c'), get('bough_n'), get('boughg_c'), get('boughg_n'), get('tree0_c'), get('tree0_n'), get('tree1_c'), get('tree1_n'), get('moon'), get('snow', { tile: 1, an: 8 }), get('bark', { tile: 1, an: 8 }), get('rock', { tile: 1, an: 8 }), get('wood', { tile: 1, an: 8 }), get('noise', { tile: 1 }), get('vista_a' + (small ? '_s' : ''), { tile: 1, an: 4 }), get('vista_b' + (small ? '_s' : ''), { tile: 1, an: 4 })]).then(() => { U.uSnowT.value = T.snow; U.uBarkT.value = T.bark; U.uRockT.value = T.rock; U.uWoodT.value = T.wood; U.uNoiT.value = T.noise; U.uMoonT.value = T.moon; for (const [u, t] of [['uVA', T.vista_a || T.vista_a_s], ['uVB', T.vista_b || T.vista_b_s]]) { t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; U[u].value = t; } });
}
const uni = o => ({ ...U, ...o });
// ------------------------------------------------------------ noise shared with the shaders' geometry
const P = (() => { const r = rng(77), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r() * 2 - 1; return a; })();
export function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = (i & 255) << 8, b = ((i + 1) & 255) << 8, c = j & 255, d = (j + 1) & 255, p = P[a | c], q = P[a | d], l = p + (P[b | c] - p) * u, m = q + (P[b | d] - q) * u; return l + (m - l) * v; }
export const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let k = 0; k < o; k++) { s += a * vn(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return s; };
// ------------------------------------------------------------ a way through the world
export class Track {
  constructor(pts, ds = .5, up = null) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), false, 'centripetal'); c.arcLengthDivisions = pts.length * 60; this.len = c.getLength(); this.ds = ds; const n = this.n = Math.floor(this.len / ds) + 1; this.P = new Float32Array(n * 3); this.T = new Float32Array(n * 3); this.L = new Float32Array(n * 3); this.U = new Float32Array(n * 3);
    const p = new V3(), t = new V3(), l = new V3(), u = new V3(); for (let i = 0; i < n; i++) { const q = i * ds / this.len; c.getPointAt(Math.min(1, q), p); c.getTangentAt(Math.min(1, q), t); u.copy(up ? up(p, i * ds) : new V3(0, 0, 1)); l.crossVectors(u, t).normalize(); u.crossVectors(t, l); p.toArray(this.P, i * 3); t.toArray(this.T, i * 3); l.toArray(this.L, i * 3); u.toArray(this.U, i * 3); }
  }
  _g(A, s, o) { const x = clamp(s / this.ds, 0, this.n - 1.001), i = Math.floor(x), f = x - i, a = i * 3; return o.set(lerp(A[a], A[a + 3], f), lerp(A[a + 1], A[a + 4], f), lerp(A[a + 2], A[a + 5], f)); }
  p(s, o = new V3()) { return this._g(this.P, s, o); } t(s, o = new V3()) { return this._g(this.T, s, o).normalize(); } l(s, o = new V3()) { return this._g(this.L, s, o).normalize(); } u(s, o = new V3()) { return this._g(this.U, s, o).normalize(); }
  w(s, x, h, o = new V3()) { this.p(s, o); const l = this.l(s), u = this.u(s), t = this.t(s), e = s < 0 ? s : s > this.len ? s - this.len : 0; return o.addScaledVector(l, x).addScaledVector(u, h).addScaledVector(t, e); }
}
// ------------------------------------------------------------ snow and bark
export const GL_GROUND = /* glsl */`
uniform sampler2D uSnowT,uBarkT,uNoiT; uniform vec4 uBlob,uB2; uniform vec3 uB2d; uniform vec3 uSnowC;
vec3 tnor(sampler2D t,vec3 p,vec3 N,float k,out float h){vec3 b=pow(abs(mat3(uLoc)*N),vec3(4.));b/=b.x+b.y+b.z;vec3 x=texture2D(t,p.yz).rgb,y=texture2D(t,p.xz).rgb,z=texture2D(t,p.xy).rgb;h=dot(b,vec3(x.b,y.b,z.b));x=x*2.-1.;y=y*2.-1.;z=z*2.-1.;vec3 d=vec3(0.,x.r,x.g)*b.x+vec3(y.r,0.,y.g)*b.y+vec3(z.r,z.g,0.)*b.z;return normalize(N+d*mat3(uLoc)*k);}
// snow from the sweep of a drift down to the grains of it. h: how far it stands out of its own hollows
vec3 grain(vec3 p,vec3 N,float t,float k,out float h){float a,b,c=.5,d=distance(uCam,(inverse(uLoc)*vec4(p,1.)).xyz),e=smoothstep(19.,5.,d);vec3 n=tnor(uSnowT,p*.050*t,N,k*.8,a);n=tnor(uSnowT,p*.22*t+.37,n,k*mix(.60,.95,e),b);if(e>.01)n=tnor(uSnowT,p*.86+.13,n,k*.72*e,c);h=smoothstep(.12,.80,a*.40+b*.40+c*.20);return n;}
float blob(vec3 w,vec3 N){vec3 d=uBlob.xyz-w;float r=dot(d,d)/(uBlob.w*uBlob.w);float o=1.-.55*exp(-r*1.6);if(uB2.w>.01){vec3 e=w-uB2.xyz;float a=dot(e,uB2d),b=dot(e.xy,e.xy)-a*a;float f=clamp(1.-abs(a)/7.2,0.,1.);o*=1.-uB2.w*smoothstep(0.,.45,f)*exp(-b/(1.6+3.2*f));}return o;}
vec3 snowlit(vec3 w,vec3 N,vec3 Ng,float ao,float sh){vec3 V=normalize(uCam-w);float nl=dot(N,uMoonD);vec3 c=uSnowC;float d=max(0.,(nl+.22)/1.22);vec3 o=c*(ambient(N)*ao*1.12+uMoonC*d*mix(sh,1.,.03)*vec3(.95,1.,1.05));
  float bk=pow(max(0.,dot(-V,uMoonD)),4.)*pow(1.-max(0.,dot(N,V)),2.);o+=uMoonC*bk*.8*sh; o+=c*lamps(w,N,.45)*ao;
  o+=c*uMoonC*vec3(.05,.12,.24)*smoothstep(-.6,.5,nl)*(1.-.7*sh)*ao;     // light that has been through the snow comes out blue
  float dist=distance(uCam,w);if(dist<46.){vec3 H=normalize(uMoonD+V);for(int i=0;i<2;i++){float k=i==0?26.:74.,near=i==0?smoothstep(46.,14.,dist)*smoothstep(1.5,6.,dist):smoothstep(11.,4.,dist);if(near<.01)continue;vec3 wl=loc(w)*k,q=floor(wl);float g=hash13(q);if(g>.95){vec3 f=normalize(vec3(hash13(q+3.1),hash13(q+7.7),hash13(q+1.3))*2.-1.+N*.9);float s=pow(max(0.,dot(f,H)),i==0?150.:60.);o+=vec3(1.1,1.25,1.5)*s*(i==0?6.:4.)*(sh*.85+.15)*near*smoothstep(.5,.12,length(fract(wl)-.5));}}}
  return o;}
vec3 barklit(vec3 w,vec3 N,vec3 c,float ao,float sh){vec3 V=normalize(uCam-w);vec3 o=c*(ambient(N)*ao*1.3+uMoonC*max(0.,dot(N,uMoonD))*sh+lamps(w,N,.2)*ao);vec3 H=normalize(uMoonD+V);o+=uMoonC*sh*pow(max(0.,dot(N,H)),24.)*.05;o+=uFogM*.35*pow(1.-max(0.,dot(N,V)),4.)*ao;return o;}
`;
// kind 0: bark with snow lying on top (snow amount in attribute k); 1: open snow; col: painted things
export function surf(o = {}) {
  return new THREE.ShaderMaterial({ side: o.side ?? THREE.FrontSide, uniforms: uni({ uBarkC: { value: new V3(...(o.bark || [.115, .082, .062])) }, uCover: { value: o.cover ?? .5 }, uTile: { value: o.tile ?? 1 }, uSide: { value: o.sideSnow ?? 0 }, ...(o.rock ? { uBarkT: U.uRockT } : {}) }), defines: { ...(o.open ? { OPEN: 1 } : {}), ...(o.open || o.keep ? { KEEP: 1 } : {}), ...(o.rock ? { ROCK: 1 } : {}) }, vertexShader: `attribute float k;varying vec3 vW,vN;varying float vK;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;vK=k;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: GL_LIGHT + GL_GROUND + `varying vec3 vW,vN;varying float vK;uniform vec3 uBarkC;uniform float uCover,uTile,uSide;void main(){vec3 N=normalize(vN);float h,h2;vec3 vL=loc(vW),NL=mat3(uLoc)*N;float sh=sshadow(vW,.0014);float ao=blob(vW,N);vec3 c;
#ifdef OPEN
vec3 n=grain(vL,N,uTile,.62,h);ao*=.60+.40*h;c=snowlit(vW,n,N,ao,sh);
#else
vec3 n1=grain(vL,N,1.5,.60,h2);
#ifdef ROCK
float h0;vec3 n2=tnor(uBarkT,vL*.0085,N,1.1,h0);n2=tnor(uBarkT,vL*.041+.3,n2,1.0,h);h=mix(h0,h,.5);
#else
vec3 n2=tnor(uBarkT,vL*.135,N,1.30,h);
#endif
float s=smoothstep(uCover-.10,uCover+.12,N.z*.5+.5*vK+(h-.5)*.38+(texture2D(uNoiT,vL.xy*.05).r-.5)*.35);s=max(s,uSide*smoothstep(1.10,1.24,texture2D(uNoiT,vec2(atan(NL.y,NL.x)*.35,vL.z*.012)).r+.80*h+.30*texture2D(uNoiT,vec2(atan(NL.y,NL.x)*1.7,vL.z*.09)).r+.22*max(0.,dot(N,normalize(vec3(-.8,-.5,0.))))));
float tn=texture2D(uNoiT,vL.xy*.031+vL.z*.017).g;vec3 b=uBarkC*mix(vec3(.80,.94,1.10),vec3(1.22,1.0,.78),smoothstep(.3,.7,tn))*(.10+1.75*h*h+.25*h);vec3 bl=barklit(vW,n2,b,ao*(.35+.65*h),sh);bl+=uSnowC*.28*smoothstep(.55,.9,n2.z*.6+h*.5)*(ambient(n2)+uMoonC*max(0.,dot(n2,uMoonD))*sh);c=mix(bl,snowlit(vW,normalize(mix(n1,n2,.55*smoothstep(.75,.35,N.z))),N,ao*(.62+.38*h2)*(.8+.2*smoothstep(0.,1.,s)),sh),s);
#endif
gl_FragColor=vec4(fog(c,vW),1.);}` });
}
// painted, polished or glowing things: colour and gloss live in the mesh
export const paint = (o = {}) => new THREE.ShaderMaterial({ side: o.side ?? THREE.FrontSide, transparent: !!o.alpha, uniforms: uni({ uGlow: { value: o.glow ?? 1 } }), defines: { ...(o.inst ? { INST: 1 } : {}), ...(o.ice ? { ICE: 1 } : {}), ...(o.edge ? { EDGE: 1 } : {}), ...(o.house ? { HOUSE: 1 } : {}) }, vertexShader: `attribute vec4 col;attribute float em;varying vec3 vW,vN;varying vec4 vC;varying float vE;
#ifdef INST
attribute vec3 ic;
#endif
void main(){vec4 p=vec4(position,1.);vec3 n=normal;vC=col;vE=em;
#ifdef INST
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;vC.rgb*=ic;
#endif
vec4 w=modelMatrix*p;vW=w.xyz;vN=mat3(modelMatrix)*n;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: GL_LIGHT + GL_GROUND + `uniform float uGlow;uniform sampler2D uWoodT,uRockT;varying vec3 vW,vN;varying vec4 vC;varying float vE;void main(){vec3 N=normalize(vN),V=normalize(uCam-vW);if(dot(N,V)<0.)N=-N;float sh=sshadow(vW,.0016);vec3 vL=loc(vW);
#ifdef ICE
float h1,h3;vec3 Ni=tnor(uSnowT,vL*.16,N,.30,h1);Ni=tnor(uSnowT,vL*.55+.4,Ni,.16,h3);float nv=max(0.,dot(Ni,V));vec3 dp=vL-mat3(uLoc)*V*(.55/(.35+nv));float a1=texture2D(uNoiT,dp.xy*.10+dp.z*.13).r,a2=texture2D(uNoiT,dp.yz*.31+dp.x*.21).g,a3=texture2D(uNoiT,vL.xz*.9+vL.y*.7).r;
float fr=smoothstep(.52,.80,a1*.6+a2*.5),bb=smoothstep(.66,.74,a2)*smoothstep(.45,.6,a1);vec3 deep=mix(vec3(.030,.090,.125),vec3(.095,.200,.250),nv*(.45+.9*a1));float ve=1.-smoothstep(.0,.030,abs(a2-.5))*(.55+.45*smoothstep(.0,.05,abs(a1-.52)));vec3 ci=mix(deep,vec3(.50,.60,.67),clamp(fr*.75+bb*.35+ve*.45+vC.a*.80*(.45+.55*a3),0.,1.));
float up=smoothstep(.45,.85,Ni.z+(h1-.5)*.5)*(1.-vC.a*.5);vec3 oi=ci*(ambient(Ni)*1.5+uMoonC*(max(0.,dot(Ni,uMoonD))*sh*.9+.10)+lamps(vW,Ni,.5));oi+=mix(vec3(.10,.17,.20),vec3(.30,.36,.38),fr)*uMoonC*pow(max(0.,dot(-V,uMoonD)),3.)*(.45+1.2*a3)*1.35;
vec3 ri=reflect(-V,Ni);float Fi=.03+.97*pow(1.-nv,5.);vec3 ei=ambient(ri)*1.2+uFogM*smoothstep(-.1,.6,ri.z);ei+=uMoonC*(pow(max(0.,dot(ri,uMoonD)),220.)*9.+pow(max(0.,dot(ri,uMoonD)),24.)*.5)*sh;oi=mix(oi,ei,Fi*.85)+uMoonC*pow(max(0.,dot(ri,uMoonD)),220.)*1.6*sh;
#ifdef EDGE
float eg=pow(1.-nv,1.7),st=texture2D(uNoiT,vec2(atan(N.y,N.x)*1.3,vL.z*.10)).g;oi=oi*(.55+.55*st)+vec3(.62,.80,1.)*(ambient(Ni)*1.3+uMoonC*(.22+.55*max(0.,dot(Ni,uMoonD)*.6+.4)*sh))*(eg*.95+.22*smoothstep(.55,.72,st));
#endif
oi=mix(oi,snowlit(vW,Ni,N,.95,sh),up);oi+=vC.rgb*vE*uGlow;gl_FragColor=vec4(fog(oi,vW),1.);return;
#endif
vec4 C=vC;float E=vE;
#ifdef HOUSE
{vec3 NL=mat3(uLoc)*N;vec3 t=abs(NL.z)>.8?vec3(1.,0.,0.):normalize(vec3(-NL.y,NL.x,0.)),b=cross(NL,t);vec2 p=vec2(dot(vL,t),dot(vL,b));float far=distance(uCam,vW);
if(E<.01&&C.b>.9&&C.r>.6&&C.a<.25){float h;vec3 n=grain(vL,N,.8,.62,h);gl_FragColor=vec4(fog(snowlit(vW,n,N,.62+.40*h,sh),vW),1.);return;}
if(E>.5&&C.r>.9&&C.b<.4){float a=texture2D(uNoiT,p*.055+floor(p.x*.09)).r,c=texture2D(uNoiT,p*.31).g;E*=.45+1.25*a*(.6+.8*c);C.rgb*=mix(vec3(1.,.80,.62),vec3(1.,1.12,1.25),c);}
else if(E<.01&&C.r>C.g*2.5&&C.a<.11){vec2 q=p/vec2(1.5,.62);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),w=fwidth(q)*1.2+vec2(.05,.10);float m=min(smoothstep(0.,w.x,min(f.x,1.-f.x)),smoothstep(0.,w.y,min(f.y,1.-f.y))),k=hash12(floor(q));vec3 r=texture2D(uRockT,p*.11).rgb;C.rgb=mix(vec3(.10,.095,.09),C.rgb*(.55+.9*k),m)*(.5+r.b);N=normalize(N+transpose(mat3(uLoc))*(t*(r.r-.5)+b*(r.g-.5))*.9);}
else if(E<.01&&C.a>.09&&C.a<.19&&abs(NL.z)<.8){vec3 r=texture2D(uWoodT,p.yx*vec2(.052,.030)).rgb,q=texture2D(uWoodT,p.yx*vec2(.21,.06)+.3).rgb;N=normalize(N+transpose(mat3(uLoc))*(b*(r.r*2.-1.)+t*(r.g*2.-1.))*.95);C.rgb*=(.25+1.5*r.b)*(.75+.5*q.b);C.rgb=mix(C.rgb,vec3(.24,.21,.18)*(.3+r.b),.34*smoothstep(.52,.78,q.b*.5+.5*texture2D(uNoiT,p*.05).r));C.a*=.5;}}
#endif
vec3 o=C.rgb*(ambient(N)*1.2+uMoonC*max(0.,dot(N,uMoonD))*sh+min(lamps(vW,N,.25),vec3(.95,.85,.70)));float g=C.a;vec3 r=reflect(-V,N);float F=(.04+.5*g*g)+(1.-.04-.5*g*g)*pow(1.-max(0.,dot(N,V)),5.);vec3 env=ambient(r)*1.4+uFogM*smoothstep(-.1,.5,r.z)*(.4+.6*texture2D(uNoiT,r.xy*.4+r.z*.2).r)+uMoonC*4.*pow(max(0.,dot(r,uMoonD)),mix(20.,400.,g))*sh;for(int i=0;i<8;i++){vec3 d=uLP[i].xyz-vW;float r2=dot(d,d),R=uLP[i].w;env+=uLC[i]*min(R*R/(r2+.04*R*R),6.)*smoothstep(0.,14.,sqrt(r2))*pow(max(0.,dot(r,d*inversesqrt(r2))),mix(12.,260.,g))*3.;}o+=env*F*g*mix(vec3(1.),C.rgb*1.6,.35);o+=C.rgb*E*uGlow;gl_FragColor=vec4(fog(o,vW),1.);}` });
export const SM = depthMat('void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}', {});
export const SMI = depthMat('void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}', {});
// ------------------------------------------------------------ building meshes
class List {      // numbers that keep coming, in one plain block that doubles when it is full
  constructor(T) { this.T = T; this.a = new T(1024); this.length = 0; }
  room(n) { const need = this.length + n; if (need > this.a.length) { const b = new this.T(Math.max(need, this.a.length * 2)); b.set(this.a.subarray(0, this.length)); this.a = b; } return this.a; }
  push(...x) { this.room(x.length).set(x, this.length); this.length += x.length; }
  all() { return this.a.slice(0, this.length); }
}
export class Build {      // piles many shapes into one mesh
  constructor() { for (const k of ['v', 'n', 'k', 'c', 'e']) this[k] = new List(Float32Array); this.t = new List(Uint32Array); }
  // a broken plate of ice: crooked edges, sharp corners, white where it snapped. c the middle of its foot, X across, Y up, Z through
  plate(g, c, X, Y, Z, w, h, th) { const n = 7 + (g() * 3 | 0), P = [], cut = .25 + .5 * g(); for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + (g() - .5) * .5, r = .80 + .34 * g(); let x = Math.cos(a) * r * w * .5, y = h * .5 + Math.sin(a) * r * h * .5; if (y > h * .6) y *= .72 + .42 * (g() < cut ? 1 : .35); P.push([x, y]); } const at = (p, z, k = 1, m = [0, h * .5]) => new V3(...c).addScaledVector(X, m[0] + (p[0] - m[0]) * k).addScaledVector(Y, m[1] + (p[1] - m[1]) * k).addScaledVector(Z, z); const tri = (a, b, d, e) => { const q = new V3().subVectors(b, a).cross(new V3().subVectors(d, a)).normalize(); this.add([...a, ...b, ...d], [...q, ...q, ...q], [0, 1, 2], 0, [.5, .7, .8, e], 0); }; for (const s of [1, -1]) { const m = at([0, h * .5], s * th * .5); for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = at(P[i], s * th * .5, .93), b = at(P[j], s * th * .5, .93), e = at(P[i], s * th * .28), f = at(P[j], s * th * .28), o = at(P[i], 0, 1.03), p = at(P[j], 0, 1.03); if (s > 0) { tri(m, a, b, 0); tri(a, e, b, .5); tri(b, e, f, .5); tri(e, o, f, 1); tri(f, o, p, 1); } else { tri(m, b, a, 0); tri(a, b, e, .5); tri(b, f, e, .5); tri(e, f, o, 1); tri(f, p, o, 1); } } } return this; }
  add(v, n, t, k = 0, c = [1, 1, 1, 0], e = 0) { const L = this, m = v.length / 3, o = L.v.length / 3, one = typeof k === 'number'; L.v.room(v.length).set(v, L.v.length); L.v.length += v.length; L.n.room(n.length).set(n, L.n.length); L.n.length += n.length; const K = L.k.room(m), C = L.c.room(m * 4), E = L.e.room(m), T = L.t.room(t.length); let a = L.k.length, b = L.c.length, d = L.t.length; for (let i = 0; i < m; i++, a++) { K[a] = one ? k : k[i]; E[a] = e; C[b++] = c[0]; C[b++] = c[1]; C[b++] = c[2]; C[b++] = c[3]; } for (let i = 0, l = t.length; i < l; i++) T[d++] = t[i] + o; L.k.length = L.e.length = a; L.c.length = b; L.t.length = d; return this; }
  geo(g, M, c, e = 0, k = 0) { const p = g.attributes.position.clone(), n = g.attributes.normal.clone(); if (M) { p.applyMatrix4(M); n.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(M)); } const ix = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i); if (M && M.determinant() < 0) for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; } return this.add(p.array, n.array, ix, k, c, e); }
  box(c, h, col, e = 0, R = null, bev = .06) { const b = Math.min(bev, ...h.map(x => x * .5)), g = roundBox(h[0], h[1], h[2], b), M = new THREE.Matrix4(); if (R) M.copy(R); M.setPosition(...c); return this.geo(g, M, col, e); }
  cyl(a, b, r0, r1, col, e = 0, n = 14, k = 0) { const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, n, 1); const M = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); M.setPosition(A.add(B).multiplyScalar(.5)); return this.geo(g, M, col, e, k); }
  ball(c, r, col, e = 0, n = 16) { const g = new THREE.SphereGeometry(1, n, Math.max(6, n * .7 | 0)); const M = new THREE.Matrix4().makeScale(...(typeof r === 'number' ? [r, r, r] : r)); M.setPosition(...c); return this.geo(g, M, col, e); }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.v.all(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n.all(), 3)); g.setAttribute('k', new THREE.BufferAttribute(this.k.all(), 1)); g.setAttribute('col', new THREE.BufferAttribute(this.c.all(), 4)); g.setAttribute('em', new THREE.BufferAttribute(this.e.all(), 1)); g.setIndex(this.v.length / 3 > 65535 ? new THREE.BufferAttribute(this.t.all(), 1) : new THREE.BufferAttribute(new Uint16Array(this.t.all()), 1)); g.computeBoundingSphere(); return g; }
}
const RB = {}; function roundBox(x, y, z, b) { const key = [x, y, z, b].map(q => q.toFixed(3)).join(); if (RB[key]) return RB[key]; const g = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, h = [x, y, z], v = new V3(), i3 = [-1, -1, 1, 1]; for (let i = 0; i < p.count; i++) { const o = p.array, q = i * 3, a = []; const d = new V3(); for (let k = 0; k < 3; k++) { const s = o[q + k], m = Math.abs(s) > .9; a[k] = m ? Math.sign(s) * (h[k] - b) : Math.sign(s) * (h[k] - b); d.setComponent(k, m ? Math.sign(s) : 0); } d.normalize(); for (let k = 0; k < 3; k++) { o[q + k] = a[k] + d.getComponent(k) * b; n.array[q + k] = d.getComponent(k); } } return RB[key] = g; }
export function geomOf(v, n, k, t) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); if (k) g.setAttribute('k', new THREE.BufferAttribute(k, 1)); g.setIndex(new THREE.BufferAttribute(t, 1)); g.computeBoundingSphere(); return g; }
// a limb to run along: rounded, snow on its back. Top(s,x) is the height of its back, the same for paws and picture
export class Limb {
  constructor(tr, rx = 3.6, rz = 2.7, seed = 1) { this.tr = tr; this.rx = rx; this.rz = rz; this.seed = seed; }
  top(s, x) { const q = clamp(Math.abs(x) / this.rx, 0, .97), base = this.rz * (Math.sqrt(1 - Math.pow(q, 2.6)) - 1); return base + .16 * vn(s * .55, x * .9 + this.seed * 7) + .30 * vn(s * .13 + 5, this.seed) + .05 * vn(s * 2.1, x * 2.3); }
  meshes(s0, s1, endA = 1, endB = 1) {      // cut into pieces so far ones are not drawn
    const out = [], M = 40, step = .62; for (let a = s0; a < s1 - .01; a += 40) { const b = Math.min(s1, a + 40), n = Math.max(2, Math.ceil((b - a) / step)) + 1, v = new Float32Array(n * M * 3), nn = new Float32Array(n * M * 3), kk = new Float32Array(n * M), t = new Uint32Array((n - 1) * M * 6), w = new V3();
      const pt = (s, j, o) => { const an = j / M * Math.PI * 2, c = Math.cos(an), sn = Math.sin(an); let e = 1; if (endB) e *= Math.sqrt(clamp((s1 - s) / 5 + .10)); if (endA) e *= Math.sqrt(clamp((s - s0) / 4 + .12)); const x = c * this.rx; let z; if (sn >= 0) z = this.top(s, x) ; else z = -this.rz + sn * this.rz * (.92 + .10 * vn(s * .2, 3 + this.seed)) + (Math.abs(c) > .9 ? 0 : .18 * vn(s * .9, c * 5)); if (sn >= 0 && Math.abs(c) > .97) z = Math.max(z, -this.rz); return this.tr.w(s, x * lerp(.3, 1, e), lerp(-1.1 * this.rz, z, e), o); };
      for (let i = 0; i < n; i++) { const s = lerp(a, b, i / (n - 1)); for (let j = 0; j < M; j++) { const o = (i * M + j) * 3; pt(s, j, w).toArray(v, o); const an = j / M * Math.PI * 2; kk[i * M + j] = clamp(Math.sin(an) * 1.5 - .15, -.6, 1); } }
      const pa = new V3(), pb = new V3(), pc = new V3(), pd = new V3(); for (let i = 0; i < n; i++) { const s = lerp(a, b, i / (n - 1)); for (let j = 0; j < M; j++) { pt(s - .3, j, pa); pt(s + .3, j, pb); pt(s, j - .5, pc); pt(s, j + .5, pd); pb.sub(pa); pd.sub(pc); pa.crossVectors(pd, pb).normalize(); const o = (i * M + j) * 3; pa.toArray(nn, o); } }
      let q = 0; for (let i = 0; i < n - 1; i++) for (let j = 0; j < M; j++) { const A = i * M + j, B = i * M + (j + 1) % M, C = A + M, D = B + M; t[q++] = A; t[q++] = B; t[q++] = C; t[q++] = B; t[q++] = D; t[q++] = C; } out.push(geomOf(v, nn, kk, t)); }
    return out;
  }
}
// ------------------------------------------------------------ firs
function sprayGeo(nx, ny) { const p = [], ix = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) p.push(i / nx, j / ny, 0); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } return { p: new Float32Array(p), ix }; }
const SG = [sprayGeo(6, 2), sprayGeo(3, 2)];
const SPRAYV = `attribute vec4 a,b,c;varying vec2 vU;varying vec3 vW,vX,vY,vZ;varying float vA;uniform float uGust;
void main(){vec3 D=b.xyz,Uo=c.xyz;float sc=a.w;vec3 S=normalize(cross(Uo,D));Uo=cross(D,S);float u=position.x,v=position.y-.5;vU=vec2(u,position.y);float ph=dot(a.xyz,vec3(.31,.23,.17));float sw=(sin(uTime*1.7+ph)+.5*sin(uTime*4.1+ph*2.3))*.045*uGust*u*u;
vec3 q=D*(u-.045)*11.2+S*v*7.-Uo*(c.w*u*u*4.2+abs(v)*abs(v)*2.2*(.4+c.w))+Uo*sw*11.;mat3 mr=mat3(modelMatrix);vec3 w=(modelMatrix*vec4(a.xyz+q*sc,1.)).xyz;vW=w;vX=mr*(D-Uo*c.w*u*.75);vY=mr*S;vZ=mr*Uo;vA=b.w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
export function sprayMat(green) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: uni({ tC: { value: T[green ? 'boughg_c' : 'bough_c'] }, tN: { value: T[green ? 'boughg_n' : 'bough_n'] }, uFrost: { value: green ? .25 : 1 } }), vertexShader: GL_V + SPRAYV, fragmentShader: GL_LIGHT + `uniform sampler2D tC,tN,uNoiT;uniform float uFrost;varying vec2 vU;varying vec3 vW,vX,vY,vZ;varying float vA;
void main(){vec3 m=texture2D(tN,vU).rgb;vec2 px=vU*vec2(1024.,640.);float lod=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));float al=m.r*(1.+lod*.28);al=(al-.5)/max(fwidth(al),.0001)+.5;if(al<.05)discard;vec3 c=pow(texture2D(tC,vU).rgb,vec3(2.2));vec2 q=m.gb*2.-1.;float nz=sqrt(max(.05,1.-dot(q,q)));float f=gl_FrontFacing?1.:-1.;vec3 X=normalize(vX),Y=normalize(vY),Z=normalize(cross(X,Y));vec3 N=normalize(X*q.x+Y*q.y+Z*nz*f);float sn=smoothstep(.22,.5,dot(c,vec3(.33)));float fr=uFrost*smoothstep(.40,.62,texture2D(uNoiT,vU*vec2(1.6,1.)*.55+vA*7.3).r*.75+.25*texture2D(uNoiT,vU*3.).g)*smoothstep(.1,.45,vU.x+.25);{float ld=dot(c,vec3(.33)),lb=dot(pow(texture2D(tC,vU,3.5).rgb,vec3(2.2)),vec3(.33));c=mix(c,vec3(.56,.60,.65)*(.35+.9*m.r*nz)*clamp(.18+.72*ld/(lb+.006),.12,1.35),fr*.86);}sn=max(sn,fr*.8);if(f<0.){c=mix(c,vec3(.022,.040,.030),sn*.8);sn*=.2;}
vec3 V=normalize(uCam-vW);float sh=sshadow(vW,.0022);float nl=dot(N,uMoonD);vec3 C=c*vA;vec3 o=C*(ambient(N)*(.8+.35*sn)+uMoonC*(max(0.,(nl+.3)/1.3))*sh+lamps(vW,N,.6));o+=c*uMoonC*pow(max(0.,dot(-V,uMoonD)),3.)*(1.4+sn)*sh;o+=(1.-sn)*uMoonC*.045*pow(max(0.,dot(N,normalize(uMoonD+V))),18.)*sh;gl_FragColor=vec4(fog(o,vW),clamp(al,0.,1.));}` });
}
// deep fir: a wall of boughs hanging one over the other, for the inside of a tree too thick to see into
export function firWall() {
  return new THREE.ShaderMaterial({ uniforms: uni({ tC: { value: T.boughg_c }, tN: { value: T.boughg_n } }), vertexShader: 'varying vec3 vP,vW;void main(){vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: GL_LIGHT + `uniform sampler2D tC,tN,uNoiT;varying vec3 vP,vW;
float h1(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){vec3 V=normalize(uCam-vW),Vl=mat3(uLoc)*V;vec3 R=normalize(vec3(vP.xy,0.)),Tn=vec3(-R.y,R.x,0.);float r=length(vP.xy),sh=sshadow(vW,.004);mat3 iL=transpose(mat3(uLoc));vec3 ddx=dFdx(vP),ddy=dFdy(vP);vec3 o=vec3(0.);float A=0.;
for(int i=0;i<5;i++){float f=float(i),dep=f*.85;vec3 P=vP-Vl*dep/max(.35,dot(Vl,R));float hh=4.6+.5*f,zz=P.z/hh+f*.37,row=floor(zz),fz=zz-row;float n=max(3.,floor(6.2831853*r/(4.4+.4*f)));float ca=(atan(P.y,P.x)/6.2831853+.5)*n+.5*mod(row,2.)+f*.31,id=floor(ca),fa=ca-id;float k1=h1(vec3(id,row,f)),k2=h1(vec3(row,f,id+3.)),k3=h1(vec3(f+7.,id,row));
float u=clamp((1.-fz)*(.92+.30*k1)-.06*k2,0.,1.),v=(fa-.5)*(.86+.2*k3)+.5+(k2-.5)*.42*u;if(v<.01||v>.99)continue;float pw=n/(6.2831853*r);vec2 gx=vec2(-ddx.z/hh,dot(ddx,Tn)*pw),gy=vec2(-ddy.z/hh,dot(ddy,Tn)*pw);vec3 m=textureGrad(tN,vec2(u,v),gx,gy).rgb;float al=smoothstep(.30,.52,m.r*(1.+.25*clamp(log2(max(length(gx),length(gy))*600.),0.,4.)))*step(u,.985);if(al<.02)continue;
vec3 c=pow(textureGrad(tC,vec2(u,v),gx,gy).rgb,vec3(2.2));vec2 q=m.gb*2.-1.;float nz=sqrt(max(.05,1.-dot(q,q)));vec3 X=normalize(vec3(0.,0.,-1.)+R*.55),Z=normalize(R+vec3(0.,0.,.55)),N=normalize(X*q.x+Tn*q.y+Z*nz);float fr=smoothstep(.42,.66,texture2D(uNoiT,vec2(u*.6+k1,v*.5+k2)).r+.25*u-.10*f)*m.r;c=mix(c,vec3(.46,.53,.62)*(.35+.8*nz),fr*.75);vec3 Nw=iL*N;float ao=mix(.16,1.,smoothstep(.0,.85,u))*(1.-.17*f);ao=mix(ao,.42,smoothstep(45.,170.,length(uCam-vW))*.75);
vec3 e=c*(.75+.5*k3)*(ambient(Nw)*1.05*ao+uMoonC*max(0.,(dot(Nw,uMoonD)+.25)/1.25)*sh*ao+lamps(vW,Nw,.6)*(.4+.6*ao));o+=(1.-A)*al*e;A+=(1.-A)*al;if(A>.98)break;}
o+=(1.-A)*vec3(.0025,.0045,.0060);gl_FragColor=vec4(fog(o,vW),1.);}` });
}
const spraySM = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, colorWrite: false, uniforms: uni({ tN: { value: T.bough_n } }), vertexShader: GL_V + SPRAYV, fragmentShader: 'uniform sampler2D tN;varying vec2 vU;void main(){if(texture2D(tN,vU).r<.45)discard;gl_FragColor=vec4(1.);}' });
let SPM = null;
export function sprays(list, mat, lod = 0) {      // list of {p, d, u, s, bend, k}
  const G = SG[lod], g = new THREE.InstancedBufferGeometry(), n = list.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4), box = new THREE.Box3(); g.setAttribute('position', new THREE.BufferAttribute(G.p, 3)); g.setIndex(G.ix);
  list.forEach((q, i) => { a.set([q.p.x, q.p.y, q.p.z, q.s], i * 4); b.set([q.d.x, q.d.y, q.d.z, q.k ?? 1], i * 4); c.set([q.u.x, q.u.y, q.u.z, q.bend ?? .3], i * 4); box.expandByPoint(q.p); });
  g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('c', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = n; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 12 * Math.max(...list.map(q => q.s)); const m = new THREE.Mesh(g, mat); m.renderOrder = 2; return m;
}
export const castSpray = (gfx, m) => gfx.cast(m, SPM ||= spraySM());
// one near fir: a trunk and rings of drooping sprays
export function firSprays(base, H, R, g, out, o = {}) {
  const lv = o.lv || 22, lo = o.from ?? .10, gap = H * (.985 - lo) / lv; for (let i = 0; i < lv; i++) { const u0 = lerp(lo, .985, Math.pow(i / (lv - 1), .92)), n = Math.max(4, Math.round((o.n || 9) * (.45 + .55 * (1 - u0)))), a0 = g() * 6.283; for (let j = 0; j < n; j++) { const z = u0 * H + (g() - .5) * gap * 1.5, u = Math.min(.985, z / H), r = (R * Math.pow(1 - u, .82) + .6) * (.72 + .40 * g()), a = a0 + (j + g() * .8) / n * 6.283, dn = lerp(.62, -.30, Math.pow(u, .8)) * (.45 + .95 * g()), d = new V3(Math.cos(a), Math.sin(a), -dn).normalize(), s = r / 10.2 * (.85 + .3 * g()); out.push({ p: new V3(base[0], base[1], base[2] + z), d, u: new V3(d.x * dn, d.y * dn, 1).normalize(), s, bend: .25 + .25 * g(), k: .8 + .35 * g() }); if (o.dbl && s > 1) { const e = a + .18; out.push({ p: new V3(base[0] + d.x * r * .35, base[1] + d.y * r * .35, base[2] + z - dn * r * .35 + .4), d: new V3(Math.cos(e), Math.sin(e), -dn * 1.1).normalize(), u: new V3(0, 0, 1), s: s * .66, bend: .4, k: .9 + .2 * g() }); } } }
}
// the same tree, only far fuller: what the far ones are pictures of
export function spruce(base, H, R, g, out, o = {}) {
  const lv = o.lv || 40, lo = o.from ?? .05; for (let i = 0; i < lv; i++) { const u0 = lerp(lo, .975, Math.pow(i / (lv - 1), .90)), n = Math.round(lerp(11, 9, u0)); for (let j = 0; j < n; j++) { const u = Math.min(.985, u0 + (g() - .5) * .05), r = (R * Math.pow(1 - u, .66) * .94 + .7) * (.62 + .50 * g()) * (1 + .12 * Math.sin(u * 19 + o.ph || 0)), a = g() * 6.283, dn = lerp(.95, .12, Math.pow(u, .8)) * (.45 + .9 * g()) + (u > .55 ? (g() - .62) * 1.1 * u : 0), d = new V3(Math.cos(a), Math.sin(a), -dn).normalize(), s = r / 10.6; out.push({ p: new V3(base[0], base[1], base[2] + u * H), d, u: new V3(d.x * dn, d.y * dn, 1).normalize(), s: Math.min(s, 1.7), bend: .30 + .45 * g(), k: .7 + .45 * g() }); if (s > .8) { const e = a + (g() - .5) * .9, q = .35 + .3 * g(); out.push({ p: new V3(base[0] + d.x * r * q, base[1] + d.y * r * q, base[2] + u * H - dn * r * q), d: new V3(Math.cos(e), Math.sin(e), -dn * 1.5 - .2).normalize(), u: new V3(0, 0, 1), s: s * .6, bend: .6, k: .75 + .4 * g() }); } } }
  out.push({ p: new V3(base[0], base[1], base[2] + H * .93), d: new V3(0, 0, 1), u: new V3(0, -1, 0), s: H * .040 / 10, bend: 0, k: 1 });
}
// how thick that trunk is, so far up it
export const girth = (r, u) => r * (1 - u * .93) * (1 + .5 * Math.exp(-u * 26));
// a bough through these points, each as thick as its number, snow along its back. M sets it in the world
export function bough(B, P, R, o = {}) { const C = new THREE.CatmullRomCurve3(P.map(p => new V3(...p)), false, 'centripetal'), n = o.n || 12, m = o.m || 28, g = P.length - 1, v = [], nn = [], t = [], k = [], q = new V3(), T = new V3(), X = new V3(), Y = new V3(), N = new V3(), ph = o.ph || 0; for (let i = 0; i <= m; i++) { const u = i / m, e = Math.min(g - 1, Math.floor(u * g)), f = u * g - e, r = lerp(R[e], R[e + 1], f) * (1 + .09 * Math.sin(u * 31 + ph) + .06 * Math.sin(u * 67 + ph * 3)); C.getPoint(u, q); C.getTangent(u, T); X.crossVectors(T, new V3(0, 0, 1)); if (X.lengthSq() < .01) X.set(1, 0, 0); X.normalize(); Y.crossVectors(X, T).normalize(); for (let j = 0; j < n; j++) { const a = j / n * 6.2832, c = Math.cos(a), s = Math.sin(a), b = r * (1 + .10 * Math.sin(a * 3 + u * 9 + ph)) * (s > .2 ? 1 + .22 * s * Math.max(0, Y.z) : 1); N.copy(X).multiplyScalar(c).addScaledVector(Y, s); v.push(q.x + N.x * b, q.y + N.y * b, q.z + N.z * b); nn.push(N.x, N.y, N.z); k.push(N.z * .95 + .1); if (i < m) { const A = i * n + j, D = i * n + (j + 1) % n; t.push(A, D, A + n, D, D + n, A + n); } } } B.add(v, nn, t, k); return C; }
export function trunk(B, base, H, r, k = 0) { const n = 14, m = 10, v = [], nn = [], t = [], kk = []; for (let i = 0; i <= m; i++) { const u = i / m, R = girth(r, u); for (let j = 0; j < n; j++) { const a = j / n * 6.2832; v.push(base[0] + R * Math.cos(a), base[1] + R * Math.sin(a), base[2] + u * H); nn.push(Math.cos(a), Math.sin(a), .05); kk.push(k); if (i < m) { const A = i * n + j, C = i * n + (j + 1) % n; t.push(A, C, A + n, C, C + n, A + n); } } } B.add(v, nn, t, kk); }
// whole trees far off: one card each, turned to the eye, still lit by the moon
export function farTrees(list, k) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, -.5, 1, 0, .5, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 2), bx = new THREE.Box3(); list.forEach((q, i) => { a.set([q.x, q.y, q.z, q.h], i * 4); b.set([q.f || 1, q.k || 1], i * 2); bx.expandByPoint(new V3(q.x, q.y, q.z)); bx.expandByPoint(new V3(q.x, q.y, q.z + q.h)); }); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = list.length; g.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 30;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: uni({ tC: { value: T[`tree${k}_c`] }, tN: { value: T[`tree${k}_n`] } }), vertexShader: GL_V + `attribute vec4 a;attribute vec2 b;varying vec2 vU;varying vec3 vW,vX,vY;varying float vK;void main(){vec3 o=(modelMatrix*vec4(a.xyz,1.)).xyz,d=uCam-o;d.z=0.;d=normalize(d);vec3 X=vec3(-d.y,d.x,0.);vU=vec2(position.x*b.x+.5,position.y);vec3 w=o+X*position.x*a.w*.5+vec3(0.,0.,position.y*a.w-a.w*.03);vW=w;vX=X*b.x;vY=d;vK=b.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: GL_LIGHT + `uniform sampler2D tC,tN;varying vec2 vU;varying vec3 vW,vX,vY;varying float vK;void main(){vec3 m=texture2D(tN,vU).rgb;vec2 px=vU*vec2(512.,1024.);float lod=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));float al=m.r*(1.+lod*.30);al=(al-.5)/max(fwidth(al),.0001)+.5;if(al<.05)discard;vec3 c=pow(texture2D(tC,vU).rgb,vec3(2.2))*1.7*vK;vec2 q=m.gb*2.-1.;vec3 N=normalize(normalize(vX)*q.x+vec3(0.,0.,1.)*q.y+normalize(vY)*sqrt(max(.05,1.-dot(q,q))));N=normalize(N+normalize(vX)*(vU.x-.5)*1.2);vec3 V=normalize(uCam-vW);vec3 o=c*(ambient(N)+uMoonC*max(0.,(dot(N,uMoonD)+.2)/1.2)+lamps(vW,N,.5));o+=uMoonC*c*pow(max(0.,dot(-V,uMoonD)),4.)*2.*smoothstep(.1,.5,abs(vU.x-.5)*2.+.25);gl_FragColor=vec4(fog(o,vW),clamp(al,0.,1.));}` })); m.renderOrder = 3; return m;
}
// ------------------------------------------------------------ the mountains all round, as far as anyone can see
// the picture knows how each spot takes light from the left, the right and the front, so any moon can shine on it. x of uVis: how high they stand, y: how much haze, z: turned how far, w: there at all
export const GL_VISTA = `uniform sampler2D uVA,uVB;uniform vec4 uVis;uniform vec2 uSkyA;
vec4 vista(vec3 d){float el=degrees(asin(clamp(d.z,-1.,1.)))/uVis.x,v=(el+6.)/32.;if(v>1.||uVis.w<.01)return vec4(0.);vec2 q=vec2(uSkyA.x*d.x-uSkyA.y*d.y,uSkyA.y*d.x+uSkyA.x*d.y);float az=atan(q.y,q.x)+uVis.z,u=.5-az*.1591549;vec2 T=vec2(u,clamp(v,.002,.998)),gx=dFdx(T),gy=dFdy(T);gx.x-=floor(gx.x+.5);gy.x-=floor(gy.x+.5);
vec3 A=textureGrad(uVA,T,gx,gy).rgb;vec4 B=textureGrad(uVB,T,gx,gy);A*=A;vec2 m=vec2(uSkyA.x*uMoonD.x-uSkyA.y*uMoonD.y,uSkyA.y*uMoonD.x+uSkyA.x*uMoonD.y);m/=max(length(m),.001);vec2 p=vec2(cos(az-uVis.z),sin(az-uVis.z));float sl=dot(m,vec2(-p.y,p.x)),sf=-dot(m,p);
float L=A.r*max(0.,sl)+A.g*max(0.,-sl)+A.b*max(0.,sf)+(A.r+A.g)*.16*max(0.,-sf);vec3 c=uMoonC*L*1.75+B.g*(uAmbU*1.25+uAmbH*.35);
float w=texture2D(uNoiT,vec2(u*7.+uTime*.0016,el*.045)).r,w2=texture2D(uNoiT,vec2(u*19.-uTime*.0026,el*.11+.4)).r,b=el-.4-2.6*(w-.5)-1.3*(w2-.5);float mist=exp(-max(b,0.)/2.1)*.96,band=smoothstep(.52,.72,w*.6+w2*.45)*smoothstep(1.2,2.6,el)*smoothstep(7.5,3.4,el)*.62;
float ml=pow(max(dot(d,uMoonD),0.),6.);vec3 F=uFogC*1.05+uFogM*(.16+.85*ml)+uFogW*pow(max(dot(d,uFogWD),0.),14.),M=F+(uAmbH*.30+uMoonC*.055)*smoothstep(-.6,3.4,el);c=mix(c,F,clamp(B.r*uVis.y,0.,.97));c=mix(c,M,1.-(1.-mist)*(1.-band));return vec4(c,B.a*uVis.w);}
`;
// ------------------------------------------------------------ sky
export function sky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: uni({}), vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}', fragmentShader: '#define KEEP\n' + GL_LIGHT + 'uniform sampler2D uNoiT,uMoonT;' + GL_VISTA + `uniform vec3 uSkyK;uniform float uAur,uMoonR,uMoonS,uDeep;varying vec3 vD;vec2 tu(vec2 p){return vec2(uSkyA.x*p.x-uSkyA.y*p.y,uSkyA.y*p.x+uSkyA.x*p.y);}
float aur(vec2 p){float t=uTime*.05;float w=texture2D(uNoiT,vec2(p.x*.20+t*.10,p.y*.03+t*.06)).r*2.-1.;p.y+=w*1.5+.35*sin(p.x*1.3+t*3.);float b=exp(-abs(fract(p.y*.42+.5)-.5)*13.);float r=.35+.65*texture2D(uNoiT,vec2(p.x*1.7+w*.5,t*.35)).r*1.5;return b*r;}
float cl(vec2 p){return texture2D(uNoiT,p).r*.52+texture2D(uNoiT,p*2.3+.3).r*.28+texture2D(uNoiT,p*5.1+.7).g*.20;}
void main(){vec3 d=normalize(vD);float z=d.z;vec3 c=mix(vec3(.040,.058,.098),vec3(.015,.028,.062),smoothstep(0.,.35,z));c=mix(c,vec3(.006,.012,.034),smoothstep(.3,1.,z));c=mix(c,uFogC,smoothstep(.10,-.03,z));
vec3 X=normalize(cross(vec3(0.,0.,1.),uMoonD)),Y=cross(uMoonD,X);float md=dot(d,uMoonD);vec2 mu=vec2(dot(d,X),dot(d,Y))/uMoonS;float mr=length(mu);
vec2 dl=tu(d.xy);vec2 sp=vec2(atan(dl.y,dl.x)*40.,asin(clamp(z,-1.,1.))*62.);float st=0.;for(int k=0;k<2;k++){vec2 g=sp*(k==0?1.:2.1)+float(k)*17.;vec2 i=floor(g),f=fract(g)-.5;float h=hash12(i);if(h>.80){vec2 o=(vec2(hash12(i+3.7),hash12(i+9.1))-.5)*.7;float b=pow((h-.80)*5.,3.);float r=length((f-o)*vec2(cos(asin(clamp(z,-1.,1.))),1.));st+=b*smoothstep(.055,.0,r)*(.75+.25*sin(uTime*(2.+5.*h)+h*90.))*(k==0?1.:.45);}}
vec2 cp=dl/(max(z,0.)+.16)*.055+uTime*vec2(.0011,.0006);float n=cl(cp);float cv=smoothstep(.47,.74,n)*smoothstep(-.02,.16,z);float n2=cl(cp+normalize(tu(uMoonD.xy))*.012);float edge=clamp((n-n2)*3.+.5,0.,1.);
c+=vec3(.75,.85,1.)*st*1.5*(1.-cv)*smoothstep(.02,.25,z);
if(uAur>.01&&z>-.02){vec3 A=vec3(0.);float h0=hash12(gl_FragCoord.xy);for(int i=0;i<16;i++){float u=(float(i)+h0)/16.;vec2 q=dl/(max(z,0.)+.10+.02)*(1.+u*.34)*1.15;float a=aur(q);A+=a*mix(vec3(.10,1.,.42),mix(vec3(.10,.55,.95),vec3(.62,.16,.95),smoothstep(.45,1.,u)),smoothstep(.12,.55,u))*exp(-u*2.1);}c+=A/16.*2.2*uAur*smoothstep(.0,.16,z)*(1.-smoothstep(.75,1.,z)*.5)*(1.-.55*cv);}
float gl=pow(max(md,0.),260.*.0038/(uMoonS*uMoonS))*(uMoonS>.09?.26:.55)+pow(max(md,0.),40.)*.13+pow(max(md,0.),7.)*.055;c+=mix(vec3(.55,.75,1.05),vec3(1.35,.34,.13),uMoonR)*gl;
if(mr<1.&&md>0.){float t=texture2D(uMoonT,mu*.5+.5).r;float e=smoothstep(1.,.955,mr);c=mix(c,mix(vec3(1.25,1.22,1.12),vec3(1.25,.36,.15),uMoonR)*(uMoonS>.09?.16+1.35*t*t*t:(.30+1.55*t*t)*1.35),e*(1.-cv*.55));}
vec3 cc=mix(vec3(.024,.034,.060),vec3(.13,.155,.21),edge*(.35+.65*pow(max(md,0.),2.)));cc+=mix(vec3(.55,.72,1.),vec3(1.15,.32,.16),uMoonR)*pow(max(md,0.),14.)*.55*(1.-.55*cv);c=mix(c,cc,cv*.72);
vec4 mt=vista(d);c=mix(c,mt.rgb,mt.a);vec3 low=uFogC;if(uDeep>.01&&z<.02){float t=1./(max(-z,0.)+.035);vec2 vp=dl*t*.045+uTime*vec2(.0009,.0004);float a=texture2D(uNoiT,vp).r*.6+texture2D(uNoiT,vp*2.7+.4).r*.4;float ml=pow(max(md,0.),4.);vec3 M=uFogC*1.02+uFogM*(.10+.55*ml)+(uAmbH*.30+uMoonC*.060);low=mix(uFogC,M*(.62+.76*smoothstep(.30,.66,a)),uDeep*smoothstep(-.34,-.02,z));}c=mix(c,low,smoothstep(.012,mix(-.03,-.006,uDeep),z));
c=c*uSkyK;c=mix(c,mistc(d),uMist.x);gl_FragColor=vec4(c,1.);}` })); m.frustumCulled = false; m.renderOrder = 5; return m;
}
// ------------------------------------------------------------ snow in the air
export class Snow {
  constructor(n) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const a = new Float32Array(n * 4), r = rng(5); for (let i = 0; i < n * 4; i++) a[i] = r(); g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); this.max = n; g.instanceCount = n; this.u = { uBox: { value: 34 }, uWind: { value: new V3() }, uV: { value: new V3() }, uOff: { value: new V3() }, uExp: { value: .012 }, uSz: { value: 1 }, uAl: { value: 1 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni(this.u), vertexShader: GL_V + `
        attribute vec4 a;
        uniform vec2 uSkyA;
        uniform float uBox, uExp, uSz;
        uniform vec3 uV, uOff;
        varying vec2 vU;
        varying vec3 vW;
        varying float vA, vSoft, vStretch;
        void main() {
          vec3 cl = vec3(uSkyA.x*uCam.x-uSkyA.y*uCam.y, uSkyA.y*uCam.x+uSkyA.x*uCam.y, uCam.z);
          vec3 p = (fract(a.xyz + (uOff - cl) / uBox) - .5) * uBox;
          p.xy = vec2(uSkyA.x*p.x+uSkyA.y*p.y, uSkyA.x*p.y-uSkyA.y*p.x);

          // Broad flakes flutter slowly. Fine powder changes direction more often.
          float size = a.w * a.w;
          float phase = uTime * mix(1.85, .72, size) + 40. * a.x;
          p += vec3(sin(phase), cos(phase * .81 + a.y * 28.), .42 * sin(phase * 1.4 + a.z * 16.))
              * mix(.16, .48, size);
          vec3 w = uCam + p, V = normalize(-p);
          float dist = length(p);
          vSoft = (1. - smoothstep(2., 6., dist)) * size;
          float r = max((.010 + .032 * size) * uSz, dist * .0011) * (1. + vSoft);
          vec3 motion = uV * uExp;
          vec3 along = motion - V * dot(motion, V);
          float L = length(along);
          vec3 T = L > .001 ? along / L : normalize(cross(V, vec3(.3, 1., .2)));
          vec3 S = normalize(cross(T, V));
          float len = L + 2. * r;
          w += S * position.x * r + T * (position.y - .5) * len;
          vU = vec2(position.x, position.y * 2. - 1.);
          vStretch = len / (2. * r);
          vW = w;
          vA = min(1., 2.2 * r / len + .12) * (1. - smoothstep(uBox*.36, uBox*.5, dist))
              * smoothstep(1.8, 5.5, dist) * (1. - .45 * vSoft);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: GL_LIGHT + `
        uniform float uAl;
        varying vec2 vU;
        varying vec3 vW;
        varying float vA, vSoft, vStretch;
        void main() {
          // Round caps on the motion streaks leave a soft disc at rest.
          vec2 q = vec2(vU.x, max(0., 1. - (1. - abs(vU.y)) * vStretch));
          float a = 1. - smoothstep(.04, 1., dot(q, q));
          a *= (1. - .30 * vSoft) * (1. - .28 * vU.y * vU.y);
          vec3 V = normalize(uCam - vW);
          vec3 c = vec3(.8,.88,1.) * (uAmbU*1.6 + uMoonC*(.7+2.2*pow(max(0.,dot(-V,uMoonD)),3.)))
              + lamps(vW,V,.9)*.8;
          gl_FragColor = vec4(c, a * vA * uAl);
        }` })); this.m.frustumCulled = false; this.m.renderOrder = 20; this.off = this.u.uOff.value; }
  // the flakes stay where they are in the picture when the ground is counted anew
  tu(v) { const a = U.uSkyA.value; return new V3(a.x * v.x - a.y * v.y, a.y * v.x + a.x * v.y, v.z); }
  warp(cam, M) { this.w0 = this.tu(cam); this.w1 = cam.clone().applyMatrix4(M); }
  step(dt, wind, camV) { if (this.w0) { this.off.add(this.tu(this.w1)).sub(this.w0); this.w0 = null; } const w = this.tu(new V3(wind[0], wind[1], 0)); this.off.x += w.x * dt; this.off.y += w.y * dt; this.off.z += (wind[2] - 3.2) * dt; const b = this.u.uBox.value * 64; for (const k of 'xyz') this.off[k] %= b; this.u.uV.value.set(wind[0] - camV.x, wind[1] - camV.y, wind[2] - 3.2 - camV.z); }
}
// ------------------------------------------------------------ puffs, clumps, sparks: thrown once, then they fly by themselves
export class Puffs {
  constructor(n = 1400) { this.n = n; this.i = 0; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const mk = k => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }; this.a = mk('a'); this.b = mk('b'); this.c = mk('c'); for (let i = 0; i < n; i++) { this.a.array[i * 4 + 3] = -99; this.b.array[i * 4 + 3] = .01; } g.instanceCount = n; this.lo = n; this.hi = -1; this.t = { value: 0 };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: uni({ uT: this.t }), vertexShader: GL_V + `attribute vec4 a,b,c;uniform float uT;varying vec2 vU;varying vec3 vW;varying float vA,vK,vR,vG;void main(){float t=uT-a.w,l=b.w,u=t/l;if(u<0.||u>=1.){gl_Position=vec4(0.,0.,-9.,1.);return;}float k=c.y;float dr=k<.5?3.2:k<1.5?.5:1.2,gr=k<.5?-1.3:k<1.5?-15.:k<2.5?1.2:-3.;float e=(1.-exp(-dr*t))/dr;vec3 p=a.xyz+b.xyz*e+vec3(0.,0.,gr*(t-e)/dr);float dc=distance(uCam,p);float s=k<.5?c.x*(.45+1.9*pow(u,.5)):k<1.5?min(c.x,dc*.011):min(c.x,dc*.04)*(1.-u*u);vec3 V=normalize(uCam-p),S=normalize(cross(vec3(0.,0.,1.),V)),Q=cross(V,S);float an=c.z*6.28+t*(c.z-.5)*2.;vec2 q=position.xy;vU=q;q=vec2(q.x*cos(an)-q.y*sin(an),q.x*sin(an)+q.y*cos(an));vec3 w=p+(S*q.x+Q*q.y)*s;vW=w;vK=k;vR=c.z;vG=(w.z-a.z+.12)/max(.75*s,.05);vA=c.w*(k<1.5?(k<.5?smoothstep(3.5,9.5,dc):smoothstep(1.5,5.,dc)):smoothstep(1.2,5.5,dc))*(k<.5?min(1.,u*14.)*pow(1.-u,1.6):min(1.,(1.-u)*5.));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: '#define KEEP\n' + GL_LIGHT + `uniform sampler2D uNoiT;varying vec2 vU;varying vec3 vW;varying float vA,vK,vR,vG;void main(){float r=length(vU);if(r>1.)discard;vec3 V=normalize(uCam-vW);if(vK>1.5){float a=pow(1.-r,2.2);vec3 c=vK<2.5?vec3(1.,.62,.18):vec3(.65,.85,1.2);gl_FragColor=vec4(c*a*vA*3.,0.);return;}float n=texture2D(uNoiT,vU*.16+vR*7.).r;float a=vK<.5?smoothstep(1.,.0,r+(n-.5)*1.3)*.80*smoothstep(1.,.62,r)*smoothstep(0.,1.,vG):smoothstep(1.,.05,r)*.95;vec3 N=normalize(V*.7+vec3(0.,0.,.5)+(vU.x)*normalize(cross(vec3(0.,0.,1.),V))*.6+vec3(0.,0.,vU.y)*.6);vec3 c=vec3(.80,.87,.98)*(ambient(N)*1.25+uMoonC*(max(0.,dot(N,uMoonD)*.6+.4)+1.6*pow(max(0.,dot(-V,uMoonD)),4.))+lamps(vW,N,.7));c=fog(c,vW);a*=vA;gl_FragColor=vec4(c*a,a);}` })); this.m.frustumCulled = false; this.m.renderOrder = 21; }
  put(p, v, life, size, kind = 0, al = 1) { const i = this.i = (this.i + 1) % this.n, o = i * 4; this.a.array[o] = p.x; this.a.array[o + 1] = p.y; this.a.array[o + 2] = p.z; this.a.array[o + 3] = this.t.value; this.b.array[o] = v[0]; this.b.array[o + 1] = v[1]; this.b.array[o + 2] = v[2]; this.b.array[o + 3] = life; this.c.array[o] = size; this.c.array[o + 1] = kind; this.c.array[o + 2] = Math.random(); this.c.array[o + 3] = al; this.dirty = true; }
  burst(p, n, sp, size, life = .8, kind = 0, dir = [0, 0, 0], al = 1, sprd = .3) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, z = Math.random() * 1.6 - .5, r = Math.sqrt(Math.max(0, 1 - z * z * .4)), s = sp * (.35 + .75 * Math.random()), e = new V3(p.x + (Math.random() - .5) * sprd * 2, p.y + (Math.random() - .5) * sprd * 2, p.z + (Math.random() - .5) * sprd); this.put(e, [Math.cos(a) * r * s + dir[0], Math.sin(a) * r * s + dir[1], Math.abs(z) * s + dir[2]], life * (.6 + .7 * Math.random()), size * (.5 + Math.random()), kind, al); } }
  warp(M, N) { const e = M.elements, n = N.elements, a = this.a.array, b = this.b.array; for (let i = 0; i < this.n * 4; i += 4) { let x = a[i], y = a[i + 1], z = a[i + 2]; a[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; a[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; a[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; x = b[i]; y = b[i + 1]; z = b[i + 2]; b[i] = n[0] * x + n[3] * y + n[6] * z; b[i + 1] = n[1] * x + n[4] * y + n[7] * z; b[i + 2] = n[2] * x + n[5] * y + n[8] * z; } this.dirty = true; }
  step(dt) { this.t.value += dt; if (this.dirty) { this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; this.dirty = false; } }
}
// ------------------------------------------------------------ open snow
export function land(f, x0, x1, y0, y1, nx, ny, warp = 1) {
  const v = new Float32Array(nx * ny * 3), n = new Float32Array(nx * ny * 3), k = new Float32Array(nx * ny).fill(1), t = new Uint32Array((nx - 1) * (ny - 1) * 6), W = (a, b, u) => { const c = (a + b) / 2, h = (b - a) / 2, q = u * 2 - 1; return c + h * Math.sign(q) * Math.pow(Math.abs(q), warp); }; const e = .4, d = new V3(); let q = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = lerp(x0, x1, i / (nx - 1)), y = W(y0, y1, j / (ny - 1)), o = (i * ny + j) * 3; v[o] = x; v[o + 1] = y; v[o + 2] = f(x, y); d.set((f(x - e, y) - f(x + e, y)) / (2 * e), (f(x, y - e) - f(x, y + e)) / (2 * e), 1).normalize(); d.toArray(n, o); if (i < nx - 1 && j < ny - 1) { const a = i * ny + j; t[q++] = a; t[q++] = a + ny; t[q++] = a + 1; t[q++] = a + 1; t[q++] = a + ny; t[q++] = a + ny + 1; } }
  return geomOf(v, n, k, t);
}
// ------------------------------------------------------------ soft glows (lamps, stars, pick-ups)
export class Glows {
  constructor(n = 256) { this.n = n; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('a', this.a); g.setAttribute('b', this.b); g.instanceCount = 0; this.k = 0; this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: uni({}), vertexShader: GL_V + 'attribute vec4 a,b;varying vec2 vU;varying vec4 vB;varying float vF;uniform float uFogD,uGu;uniform vec3 uMist;void main(){vec3 V=uCam-a.xyz;float d=length(V);V/=d;vec3 S=normalize(cross(vec3(0.,0.,1.),V)),Q=cross(V,S);vU=position.xy;vB=b;vF=exp(-d*uFogD*.8)*(1.-.92*min(1.,uGu*1.5))*(1.-uMist.x*smoothstep(uMist.y,uMist.y+uMist.z,d));vec3 w=a.xyz+V*min(1.,d*.2)+(S*vU.x+Q*vU.y)*a.w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `
      varying vec2 vU;
      varying vec4 vB;
      varying float vF;
      void main() {
        float r = length(vU);
        if (r > 1.) discard;
        float a;
        if (vB.w > 1.5) {
          vec2 q = abs(vU);
          float ray = min(q.x, q.y) * (5. + 10. * r);
          a = (1. - smoothstep(0., 1., ray)) * (1. - r) + .4 * exp(-16. * r * r);
        } else if (vB.w > .5) {
          a = .9 * exp(-r * r * 4.2) * (1. - smoothstep(.7, 1., r));
        } else {
          a = pow(1. - r, 3.) + .35 * pow(1. - r, 14.);
        }
        gl_FragColor = vec4(vB.rgb * a * vF, 1.);
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 22; }
  begin() { this.k = 0; } add(p, r, c, ring = 0) { if (this.k >= this.n) return; const o = this.k++ * 4; this.a.array.set([p.x, p.y, p.z, r], o); this.b.array.set([c[0], c[1], c[2], ring], o); } end() { this.g.instanceCount = this.k; this.a.needsUpdate = this.b.needsUpdate = true; }
}

// ------------------------------------------------------------ what her paws leave behind in the snow
export class Prints {
  constructor(n = 120) {
    this.n = n; this.i = 0; const g = this.g = new THREE.BufferGeometry(), ix = []; this.p = new Float32Array(n * 12).fill(-9999); this.a = new Float32Array(n * 16); for (let i = 0; i < n; i++) { const o = i * 4; ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } g.setAttribute('position', this.pa = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', this.aa = new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: uni({}), vertexShader: GL_V + 'attribute vec4 a;varying vec4 vQ;varying vec3 vP;varying float vD;void main(){vQ=a;vP=position;vD=distance(uCam,position);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: `uniform float uTime;uniform vec3 uMoonD;varying vec4 vQ;varying vec3 vP;varying float vD;float e(vec2 p,vec2 c,vec2 r){return length((p-c)/r);}float dep(vec2 p){float d=e(p,vec2(0.,-.34),vec2(.44,.50));for(int i=0;i<4;i++){float f=float(i)-1.5;d=min(d,e(p,vec2(f*.36,.50-abs(f)*.13),vec2(.17,.30)));}return smoothstep(1.16,.55,d)-.30*smoothstep(1.75,1.28,d)*smoothstep(1.0,1.25,d);}void main(){vec2 p=vQ.xy;float t=uTime-vQ.z,k=exp(-vD*.030)*(1.-smoothstep(2.6,4.6,t));float m;if(vQ.w<.5){vec2 X=dFdx(vP.xy),Y=dFdy(vP.xy),u=dFdx(p),v=dFdy(p);float D=X.x*Y.y-X.y*Y.x;vec2 md=normalize(uMoonD.xy);vec2 s=abs(D)>1e-9?vec2(md.x*Y.y-md.y*Y.x,md.y*X.x-md.x*X.y)/D:vec2(0.);vec2 q=u*s.x+v*s.y;q*=.16/max(length(q),1e-5);m=max(0.,dep(p));float r=dep(p+q)-dep(p-q);gl_FragColor=vec4(mix(vec3(1.),vec3(.46,.58,.80),m*k*.75)*(1.-.42*k*clamp(-r,-.75,1.)),1.);}else{m=smoothstep(1.,.45,abs(p.x))*smoothstep(1.,.5,abs(p.y));gl_FragColor=vec4(mix(vec3(1.),vec3(.62,.71,.86),m*k*.55),1.);}}` })); this.m.frustumCulled = false; this.m.renderOrder = 5;
  }
  add(S, s, x, w, l, kind = 0, yaw = 0) { if (!S.solid(s, x) || Math.abs(x) > S.half(s) + .4) return; const o = this.i = (this.i + 1) % this.n, q = new V3(), c = Math.cos(yaw), n = Math.sin(yaw); let j = 0; for (const b of [-1, 1]) for (const a of [-1, 1]) { const ds = b * l * c - a * w * n, dx = b * l * n + a * w * c; S.at(clamp(s + ds, 0, S.track.len - 1), x + dx, .035, q); this.p.set([q.x, q.y, q.z], (o * 4 + j) * 3); this.a.set([a, b, U.uTime.value, kind], (o * 4 + j) * 4); j++; } this.pa.needsUpdate = this.aa.needsUpdate = true; }
  clear() { this.p.fill(-9999); this.pa.needsUpdate = true; }
  warp(p, M) { const v = new V3(); for (let i = 0; i < p.length; i += 3) if (p[i] > -9000) { v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(M); this.p[i] = v.x; this.p[i + 1] = v.y; this.p[i + 2] = v.z; } this.pa.needsUpdate = true; }
}
