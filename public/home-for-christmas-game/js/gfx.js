// Light, shadow, fog, sky and the finishing pass. The world is Z up, one unit is ten centimetres.
import * as THREE from 'three';
export const V3 = THREE.Vector3;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const NL = 8;
// every material reads these same boxes, so one change relights the whole world
export const U = {
  uTime: { value: 0 }, uCam: { value: new V3() },
  uMoonD: { value: new V3(-0.55, 0.45, 0.7).normalize() }, uMoonC: { value: new THREE.Color(0.80, 0.90, 1.06).multiplyScalar(0.60) },
  uAmbU: { value: new THREE.Color(0.052, 0.090, 0.178) }, uAmbH: { value: new THREE.Color(0.060, 0.088, 0.160) }, uAmbD: { value: new THREE.Color(0.036, 0.046, 0.074) },
  uFogC: { value: new THREE.Color(0.030, 0.052, 0.112) }, uFogM: { value: new THREE.Color(0.062, 0.110, 0.215) }, uFogD: { value: 0.0060 }, uFogW: { value: new THREE.Color(0, 0, 0) }, uFogWD: { value: new V3(1, 0, 0) },
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, 0, -999, 1)) }, uLC: { value: Array.from({ length: NL }, () => new V3()) },
  uMist: { value: new V3(0, 0, 1) }, uAur: { value: 0 }, uMoonR: { value: 0 }, uHer: { value: new THREE.Vector4(0, 0, -9999, 0) }, uB2: { value: new THREE.Vector4(0, 0, -9999, 0) }, uB2d: { value: new V3(0, 1, 0) },
  uShC: { value: new V3(.90, 1.0, 1.10) }, uHiC: { value: new V3(1.045, 1.0, .95) }, uCut: { value: new THREE.Vector4(0, 0, 0, 1) }, uLoc: { value: new THREE.Matrix4() }, uSkyA: { value: new THREE.Vector2(1, 0) },
  uSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uShT: { value: 1 / 2048 }, uShOn: { value: 1 },
  uKeyD: { value: new V3() }, uKeyC: { value: new THREE.Color(0.95, 0.97, 1.05) }, uRimD: { value: new V3() }, uRimC: { value: new THREE.Color(0.50, 0.74, 1.0).multiplyScalar(2.6) }, uRim2D: { value: new V3() }, uRim2C: { value: new THREE.Color(1.0, 0.62, 0.34).multiplyScalar(0.8) },
};
export const GL_LIGHT = /* glsl */`
#ifndef VU
#define VU -.75
#endif
uniform vec3 uCam,uMoonD,uMoonC,uAmbU,uAmbH,uAmbD,uFogC,uFogM,uFogW,uFogWD,uKeyD,uKeyC,uRimD,uRimC,uRim2D,uRim2C;
uniform float uTime,uFogD,uShT,uShOn; uniform vec4 uHer; uniform vec3 uMist; float gV=1.; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform highp sampler2DShadow uSh; uniform mat4 uShM; uniform vec4 uCut; uniform mat4 uLoc;
// every place keeps its own grain of snow and bark wherever on the map it stands, and ends where the next begins
vec3 loc(vec3 w){return (uLoc*vec4(w,1.)).xyz;}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash13(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
float sshadow(vec3 w,float bias){
  if(uShOn<.5)return 1.; vec4 q=uShM*vec4(w,1.); vec3 p=q.xyz*.5+.5; if(p.x<.01||p.x>.99||p.y<.01||p.y>.99||p.z>1.)return 1.;
  // every tap is already the smooth mix of its four neighbours, so an edge is soft and never grainy
  p.z-=bias;float e=uShT,s=texture(uSh,vec3(p.xy,p.z))*2.;s+=texture(uSh,vec3(p.xy+vec2(.6,1.5)*e,p.z))+texture(uSh,vec3(p.xy+vec2(-1.5,.6)*e,p.z))+texture(uSh,vec3(p.xy+vec2(-.6,-1.5)*e,p.z))+texture(uSh,vec3(p.xy+vec2(1.5,-.6)*e,p.z));
  s/=6.; vec2 b=min(p.xy,1.-p.xy); return mix(1.,s,smoothstep(.01,.10,min(b.x,b.y)));
}
vec3 ambient(vec3 n){return n.z>0.?mix(uAmbH,uAmbU,n.z):mix(uAmbH,uAmbD,-n.z);}
vec3 lamps(vec3 w,vec3 n,float wrap){vec3 s=vec3(0.);for(int i=0;i<${NL};i++){vec3 d=uLP[i].xyz-w;float r2=dot(d,d),R=uLP[i].w;float k=R*R/(r2+.04*R*R)*pow(clamp(1.-r2/(R*R*9.),0.,1.),2.);s+=uLC[i]*k*max(0.,(dot(n,d)*inversesqrt(r2)+wrap)/(1.+wrap));}return s;}
#ifndef KEEP
// whatever comes between the eye and her melts away evenly, all of it at once, the further it has fallen behind her. never a hole in it, never an edge
void veil(vec3 w){
  if(uHer.w<.01)return; vec3 d=w-uCam,a=uHer.xyz-uCam; float L2=dot(a,a),L=sqrt(L2),l=length(d),t=dot(d,a)/L2;
  
#ifdef VCAR
  // a truck going over: the belly stays where it is over her, only a wheel or a flap right in the way lets her through
  vec3 e=d-a*t;if(e.z>0.)e.z*=2.2;float k=max(smoothstep(.60,1.05,t),smoothstep(1.35,2.8,length(e)));
#else
  float k=max(smoothstep(.24,1.,t),smoothstep(3.2,7.,length(d-a*t)));
#endif
  k=min(k,smoothstep(min(1.2,.16*L),min(3.8,.55*L),l));
  k=mix(1.,k,smoothstep(VU-.7,VU+1.,w.z-uHer.z)*uHer.w);if(k<.02)discard;gV=k;
}
#else
void veil(vec3 w){}
#endif
vec3 mistc(vec3 d){vec3 b=uFogC*1.4+uFogM*.45;b*=min(1.,.052/dot(b,vec3(.25,.65,.10)));return b*(1.+1.1*pow(max(dot(d,uMoonD),0.),4.)-.25*max(0.,-d.z))+uFogW*pow(max(dot(d,uFogWD),0.),8.);}
vec3 fog(vec3 c,vec3 w){if(dot(uCut.xyz,w)+uCut.w<0.)discard;veil(w);vec3 d=w-uCam;float l=length(d);d/=l;float hz=clamp(d.z*l*.022,-2.2,6.),hf=abs(hz)<.01?1.:(1.-exp(-hz))/hz;hf=min(hf,2.6);float a=1.-exp(-l*uFogD*hf-pow(l*uFogD*.75*hf,2.));float m=pow(max(dot(d,uMoonD),0.),5.);vec3 f=uFogC+uFogM*m+uFogW*pow(max(dot(d,uFogWD),0.),14.);c=mix(c,f,min(a,.985));return uMist.x>.001?mix(c,mistc(d),uMist.x*smoothstep(uMist.y,uMist.y+uMist.z,l)):c;}
`;
// what is near the line from the eye to her is drawn see-through: first only its depth, so that just the nearest side of it shows, then its colour over that. the rest stays solid and cheap
const PRE = 'if(dot(uCut.xyz,vW)+uCut.w<0.)discard;veil(vW);if(gV%<.35)discard;gl_FragColor=vec4(1.);return;';
export function thin(scene, veils) {
  const seen = new Map(), all = []; scene.traverse(o => { if (o.isMesh && o.material?.fragmentShader) all.push(o); });
  for (const o of all) {
    const m = o.material; let n = seen.get(m); if (n === undefined) {
      n = null; const f = m.fragmentShader; if (!(m.transparent || m.defines?.KEEP || /^#define KEEP/.test(f) || !/fog\(/.test(f.split('void main')[1] || ''))) {
        const c = m.clone(), p = m.clone(); for (const q of [c, p]) { q.uniforms = m.uniforms; q.keep = 1; q.transparent = true; q.alphaToCoverage = false; }
        c.fragmentShader = f.replace(/gl_FragColor=vec4\(fog\(([a-z]+),vW\),1\.\);return;/g, 'gl_FragColor=vec4(fog($1,vW),1.);gl_FragColor.a*=gV;return;').replace(/\}\s*$/, 'gl_FragColor.a*=gV;}'); c.depthWrite = false;
        p.fragmentShader = /if\(al<\.05\)discard;/.test(f) ? f.replace('if(al<.05)discard;', 'if(al<.05)discard;' + PRE.replace('%', '*al')) : f.replace(/void main\(\)\s*\{/, 'void main(){' + PRE.replace('%', '')); p.colorWrite = false; p.depthWrite = true; p.polygonOffset = true; p.polygonOffsetFactor = .5; p.polygonOffsetUnits = 2;
        (m.defines ||= {}).KEEP = 1; m.needsUpdate = true; n = [c, p];
      } seen.set(m, n);
    }
    if (!n) continue; const t = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, n[0], 0) : new THREE.Mesh(o.geometry, n[0]); if (o.isInstancedMesh) { t.instanceMatrix = o.instanceMatrix; t.instanceColor = o.instanceColor; t.boundingSphere = o.boundingSphere; }
    t.matrixAutoUpdate = false; t.matrixWorldNeedsUpdate = true; t.renderOrder = o.renderOrder; t.frustumCulled = o.frustumCulled; t.visible = false; t.raycast = () => {}; t.userData.tg = t.userData.twin = 1; t.onBeforeRender = (...a) => o.onBeforeRender(...a); o.add(t); t.updateMatrixWorld(true); o.userData.solid = m; o.userData.pre = n[1]; o.userData.veil = t; veils.push(o);
  }
}
const vA = new V3(), vB = new V3(), vC = new V3();
export const melt = (o, k) => { const u = o.userData; o.material = k ? u.pre : u.solid; u.veil.visible = !!k; if (k && o.isInstancedMesh) u.veil.count = o.count; };
function veil(veils, cam) { const h = U.uHer.value, on = h.w > .01; vA.copy(cam); vB.set(h.x, h.y, h.z).sub(vA); const L = vB.lengthSq() || 1; for (const o of veils) { if (!o.visible || !o.parent?.visible) continue; let k = 0; if (on) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere, r = s.radius * o.matrixWorld.getMaxScaleOnAxis() + 7; vC.copy(s.center).applyMatrix4(o.matrixWorld).sub(vA); const t = clamp(vC.dot(vB) / L); k = vC.addScaledVector(vB, -t).lengthSq() < r * r; } melt(o, k); } }
export const GL_V = 'uniform vec3 uCam;uniform float uTime;\n';
const FS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export const LEAN = .75;
export class Gfx {
  constructor(canvas, q) {
    this.q = q; const r = this.r = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: !!q.keep, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(50, 1, 0.12, 2600); this.cam.up.set(0, 0, 1);
    this.look = { near: 46, k: 2.4, fall: 3.4, r: .0085, pool: [27, .58, 1.10], dir: new V3(1, 0, .1), haze: new V3(.10, .15, .24), deep: 170 }; this.casters = []; this.scale = 1; this.fx = { speed: 0, flash: 0, fade: 1, warm: 0, hurt: 0, beams: 1, vig: 1, bars: 0, expo: 1, slow: 0, wet: 0 };
    const S = q.shadow; this.shRT = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.shRT.depthTexture = new THREE.DepthTexture(S, S, THREE.UnsignedIntType); this.shRT.depthTexture.minFilter = this.shRT.depthTexture.magFilter = THREE.LinearFilter; this.shRT.depthTexture.compareFunction = THREE.LessEqualCompare;
    U.uSh.value = this.shRT.depthTexture; U.uShT.value = 1 / S; this.shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160); this.shCam.up.set(0, 0, 1); this.shCam.layers.set(1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); this._post(); this.resize();
  }
  _mat(fs, u) { return new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms: u, depthTest: false, depthWrite: false }); }
  _post() {
    const ZL = 'uniform highp sampler2D z;uniform vec2 us,nf;uniform vec4 pr;float lz(vec2 u){float d=texture2D(z,min(u,vec2(.9995))*us).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}';
    this.mDown = this._mat(`uniform sampler2D t;uniform vec2 px;uniform float th;uniform vec2 us;vec3 ok3(vec3 v){return (v.r>=0.&&v.g>=0.&&v.b>=0.&&v.r+v.g+v.b<1e5)?v:vec3(0.);}void main(){vec3 s=vec3(0.);
      vec2 q=vUv*us,m=us-px*.5;vec3 a=texture2D(t,min(q+px*vec2(-1.,-1.),m)).rgb,b=texture2D(t,min(q+px*vec2(1.,-1.),m)).rgb,c=texture2D(t,min(q+px*vec2(-1.,1.),m)).rgb,d=texture2D(t,min(q+px*vec2(1.,1.),m)).rgb,e=texture2D(t,min(q,m)).rgb;
      if(th>0.){a=ok3(a);b=ok3(b);c=ok3(c);d=ok3(d);e=ok3(e);}
      if(th>0.){a/=1.+max(a.r,max(a.g,a.b));b/=1.+max(b.r,max(b.g,b.b));c/=1.+max(c.r,max(c.g,c.b));d/=1.+max(d.r,max(d.g,d.b));e/=1.+max(e.r,max(e.g,e.b));}
      s=(a+b+c+d)*.2+e*.2; if(th>0.){s/=max(1.-max(s.r,max(s.g,s.b)),.02);float l=max(s.r,max(s.g,s.b));s*=smoothstep(th*.55,th*1.9,l);s=min(s,vec3(14.));} gl_FragColor=vec4(s,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 }, us: { value: new THREE.Vector2(1, 1) } });
    this.mUp = this._mat(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 s=texture2D(t,vUv).rgb*4.;s+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.;s+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(texture2D(b,vUv).rgb+s/16.*k,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    // light that streams out from the moon past whatever stands in front of it
    this.mRay = this._mat(`uniform sampler2D t;uniform vec2 c,bc;uniform float k,time,asp,beams;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float beam(vec2 u){vec2 p=vec2(u.x*asp,1.-u.y)-vec2(asp*bc.x,bc.y);float an=atan(p.x,p.y),r=length(p),s=0.;for(int q=0;q<9;q++){float f=float(q);float c=(fract(f*.618+.13)*2.3-1.15),w=.02+.055*fract(f*.371);float e=(an-c-.012*sin(time*.5+f*1.7))/w;s+=exp(-e*e)*(.35+.65*fract(f*.77))*(.86+.14*sin(time*(.6+.05*f)+f*2.1));}s+=.16*exp(-pow(an/.9,2.));return s*exp(-max(r-.55,0.)*1.05);}
void main(){vec2 d=(c-vUv)*.92;float j=h(gl_FragCoord.xy);vec3 s=vec3(0.);float w=1.;if(k>.001)for(int i=0;i<20;i++){vec2 p=vUv+d*(float(i)+j)/20.;s+=min(texture2D(t,p).rgb,vec3(3.))*w;w*=.95;}gl_FragColor=vec4(s/20.*k+beam(vUv)*beams*vec3(.074,.098,.140)*(.55+.45*vUv.y),1.);}`, { t: { value: null }, c: { value: new THREE.Vector2() }, k: { value: 0 }, time: U.uTime, asp: { value: 1 }, beams: { value: 1 }, bc: { value: new THREE.Vector2(.86, -.62) } });
    // the lens: what lies far behind her goes soft, and every lamp out there opens into a round glow. Only far points may spread, so nothing bleeds off her edges
    this.mLens = this._mat(ZL + `uniform sampler2D t;uniform vec3 fo;uniform vec2 px;bool ok(vec3 v){return v.r>=0.&&v.g>=0.&&v.b>=0.&&v.r+v.g+v.b<1e5;}float cf(vec2 u){float d=lz(u);return smoothstep(fo.x,fo.y,d)*mix(1.,.55,step(1800.,d));}
      void main(){float c=cf(vUv);vec2 m=us-px*.75;vec3 a=texture2D(t,min(vUv*us,m)).rgb;float w=ok(a)?1.:0.;a=w>.5?min(a,vec3(9.)):vec3(0.);if(c<.02){gl_FragColor=vec4(a,0.);return;}vec3 s=a;float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.283;
      for(int i=0;i<LT;i++){float r=sqrt((float(i)+.6)/float(LT)),g=float(i)*2.399963+j*.35;vec2 u=vUv+vec2(cos(g)/pr.z,sin(g))*r*c*fo.z;u=clamp(u,vec2(.002),vec2(.998));float k=smoothstep(r*.75-.12,r*.75+.12,cf(u)/c);vec3 q=texture2D(t,min(u*us,m)).rgb;if(ok(q)){q=min(q,vec3(9.));k*=1.+min(max(q.r,max(q.g,q.b)),4.)*.8;s+=q*k;w+=k;}}
      gl_FragColor=vec4(s/max(w,.001),c);}`.replaceAll('LT', String(this.q.lens || 18)), { t: { value: null }, z: { value: null }, us: { value: new THREE.Vector2(1, 1) }, nf: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, fo: { value: new V3(80, 300, .008) } });
    // soft dark where things meet: how much of the open air round each spot is taken up by its neighbours
    this.mAO = this._mat(ZL + `uniform vec2 px;vec3 P(vec2 u){float d=lz(u);return vec3((u*2.-1.)*pr.xy*d,d);}
      void main(){vec3 p=P(vUv);if(p.z>170.){gl_FragColor=vec4(1.,p.z,0.,1.);return;}vec3 r=P(vUv+vec2(px.x,0.))-p,l=p-P(vUv-vec2(px.x,0.)),t=P(vUv+vec2(0.,px.y))-p,b=p-P(vUv-vec2(0.,px.y));vec3 X=abs(r.z)<abs(l.z)?r:l,Y=abs(t.z)<abs(b.z)?t:b,n=normalize(cross(X,Y));if(n.z>0.)n=-n;
      float R=1.1+.045*p.z,j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))),s=0.;vec2 q=R/(p.z*pr.xy)*.5;q=min(q,vec2(.16*pr.y/pr.x,.16));
      for(int i=0;i<TAPS;i++){float f=(float(i)+j)/float(TAPS),a=6.2831853*(f*3.+j);vec2 o=vec2(cos(a),sin(a))*f*q;vec3 v=P(vUv+o)-p;float d2=dot(v,v);s+=max(0.,dot(v,n)-.02*p.z*.12-.015)/(d2+.06*R)*smoothstep(R*R*2.2,R*R*.4,d2);}
      gl_FragColor=vec4(pow(max(0.,1.-s*R*1.5/float(TAPS)),1.5),p.z,0.,1.);}`.replaceAll('TAPS', String(this.q.ao || 9)), { z: { value: null }, us: { value: new THREE.Vector2(1, 1) }, nf: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() } });
    this.mAOb = this._mat(`uniform sampler2D t;uniform vec2 px;void main(){vec2 c=texture2D(t,vUv).rg;float s=0.,w=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec2 a=texture2D(t,vUv+(vec2(float(i),float(j))-1.5)*px).rg;float k=exp(-abs(a.g-c.g)/(.03*c.g+.12));s+=a.r*k;w+=k;}gl_FragColor=vec4(s/max(w,.001),c.g,0.,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.mEnd = this._mat(`uniform sampler2D t,bl,ry,ao,ln;uniform vec4 pr,hz;uniform vec3 hc,her,foc,pool;uniform highp sampler2D z;uniform vec2 nf;uniform float aoK;uniform vec3 shC,hiC;uniform vec2 px,us;uniform float time,asp,speed,flash,fade,warm,hurt,beams,vig,bars,expo,grain,taps,wet;uniform vec2 bc;
      vec3 S(vec2 u){return texture2D(t,clamp(u*us,px*.5,us-px*.5)).rgb;}
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){vec2 d=vUv-.5;float e=dot(d,d);vec3 x;float ca=(.0005+.0014*speed+.005*hurt)*e*4.;
        {vec2 q=vUv*us/px,c=floor(q-.5)+.5,f=q-c,f2=f*f,f3=f2*f,w0=f2-.5*(f3+f),w1=1.5*f3-2.5*f2+1.,w3=.5*(f3-f2),w2=1.-w0-w1-w3,g=w1+w2,k=1./us,p1=(c+w2/g)*px*k,p0=(c-1.)*px*k,p3=(c+2.)*px*k;vec3 m=S(p1);x=(S(vec2(p1.x,p0.y))*g.x*w0.y+S(vec2(p0.x,p1.y))*w0.x*g.y+m*g.x*g.y+S(vec2(p3.x,p1.y))*w3.x*g.y+S(vec2(p1.x,p3.y))*g.x*w3.y)/(g.x*w0.y+w0.x*g.y+g.x*g.y+w3.x*g.y+g.x*w3.y);
        vec2 o=px*k;vec3 a=S(vUv+vec2(o.x,0.)),b=S(vUv-vec2(o.x,0.)),e2=S(vUv+vec2(0.,o.y)),f0=S(vUv-vec2(0.,o.y)),lo=min(m,min(min(a,b),min(e2,f0))),hi=max(m,max(max(a,b),max(e2,f0)));x=clamp(x+(x-(a+b+e2+f0)*.25)*(.22+.55*(1.-us.x)),lo,hi);x.r+=S(vUv+d*ca).r-m.r;x.b+=S(vUv-d*ca).b-m.b;x=max(x,0.);}
        vec2 zz=texture2D(ao,vUv).rg;float dz=nf.x*nf.y/(nf.y-texture2D(z,clamp(vUv*us,px*.5,us-px*.5)).r*(nf.y-nf.x));float same=1.-smoothstep(.03,.09,abs(dz-zz.g)/dz);if(speed>.02&&dz<60.){float k=speed*.015*smoothstep(.12,.50,e)*smoothstep(60.,9.,dz);float j=h(gl_FragCoord.xy);vec3 s=vec3(0.);for(int i=0;i<8;i++){s+=S(vUv-d*k*(float(i)+j)/8.);}x=mix(x,s/8.,smoothstep(.14,.34,e));}
        {vec4 L=texture2D(ln,vUv);if(!(x.r>=0.&&x.g>=0.&&x.b>=0.&&x.r+x.g+x.b<1e5))x=L.rgb;x=mix(x,L.rgb,smoothstep(.04,.40,smoothstep(foc.x,foc.y,dz)*L.a/max(L.a,.02)));}if(!(x.r+x.g+x.b<1e5))x=vec3(0.);{float lm=max(x.r,max(x.g,x.b)),k=aoK*same*smoothstep(150.,20.,dz)*smoothstep(1.6,.5,lm);x*=mix(vec3(1.),pow(vec3(max(zz.r,.02)),vec3(1.12,1.,.86)),k);}{vec3 vp=vec3((vUv*2.-1.)*pr.xy,1.);float sk=step(1800.,dz),q=length(vp*dz-her)/pool.x;x*=mix(mix(pool.y,pool.z,exp(-q*q)),1.,sk);
        vec3 v=normalize(vp);float a=acos(clamp(dot(v,normalize(vec3(hz.xy,1.))),-1.,1.)),g=exp(-a*a*9.)*.55+.45/(1.+a*a*28.);x+=hc*g*mix(1.-exp(-max(dz-14.,0.)/hz.z),.55,sk);}
        x+=texture2D(bl,vUv).rgb*.062+texture2D(ry,vUv).rgb;
        
        x*=expo; x=x*vec3(1.03+.16*warm,1.+.02*warm,.97-.12*warm)+vec3(.0,.002,.007);
        float l=dot(x,vec3(.21,.72,.07));x=max(vec3(l)+(x-l)*1.02,0.);{float be=max(x.b-max(x.r,x.g),0.);x+=vec3(.16,.15,-.36)*be;}x*=mix(shC,hiC,smoothstep(.02,.42,l));
        x=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);x=pow(x,vec3(1./2.2));float y=dot(x,vec3(.21,.72,.07));x+=(x*x*(3.-2.*x)-x)*.40;x+=vec3(-.010,0.,.012)*pow(1.-y,3.)+vec3(.020,.006,-.020)*y*y*(1.-y)*4.;
        vec2 g=(vUv*2.-1.);x*=1.-vig*(.26)*pow(clamp(g.x*g.x*.8+g.y*g.y*.5,0.,1.3),1.6);x=mix(x,vec3(.55,.03,.05)*(.3+y),hurt*smoothstep(.08,.45,e)*.75);
        x+=(h(gl_FragCoord.xy+fract(time)*61.)-.5)*.028*grain*(1.1-y);x=mix(x,vec3(1.,.97,.92),flash);float b=step(bars*.12,vUv.y)*step(vUv.y,1.-bars*.12);gl_FragColor=vec4(clamp(x,0.,1.)*fade*b,1.);}`,
    { t: { value: null }, bl: { value: null }, ry: { value: null }, ao: { value: null }, ln: { value: null }, pr: { value: new THREE.Vector4() }, hz: { value: new THREE.Vector4(0, 0, 160, 0) }, hc: { value: new V3() }, her: { value: new V3(0, 0, 10) }, foc: { value: new V3(80, 300, .008) }, pool: { value: new V3(48, .74, 1.1) }, z: { value: null }, nf: { value: new THREE.Vector2() }, aoK: { value: 1 }, shC: U.uShC, hiC: U.uHiC, px: { value: new THREE.Vector2() }, us: { value: new THREE.Vector2(1, 1) }, time: U.uTime, asp: { value: 1 }, bc: { value: new THREE.Vector2(.86, -.62) }, grain: { value: 1 }, taps: { value: 8 }, ...Object.fromEntries(Object.keys(this.fx).map(k => [k, { value: 0 }])) });
  }
  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.q.dpr), W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr)); if (this.W === W && this.H === H) return; this.W = W; this.H = H;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.bl?.forEach(x => x.dispose()); this.up?.forEach(x => x.dispose()); this.ray?.dispose(); this.stage();
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }; this.bl = []; this.up = [];
    let a = W, b = H; for (let i = 0; i < this.q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(new THREE.WebGLRenderTarget(a, b, o)); this.up.push(new THREE.WebGLRenderTarget(a, b, o)); } this.ray = new THREE.WebGLRenderTarget(this.bl[1].width, this.bl[1].height, o);
  }
  // what the world is drawn into. Wiping and smoothing it costs by its full size, so a slow machine gets a smaller one (once) rather than a corner of the big one
  stage() {
    const k = this.lean ? LEAN : 1, W = this.RW = Math.max(2, Math.round(this.W * k)), H = this.RH = Math.max(2, Math.round(this.H * k)), o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.ao?.forEach(x => x.dispose());
    this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: true, samples: this.lean ? 2 : this.q.msaa }); this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.lens?.dispose(); this.lens = new THREE.WebGLRenderTarget(Math.max(2, W >> 1), Math.max(2, H >> 1), o); this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(2, W >> 1), Math.max(2, H >> 1), o));
  }
  slim() { if (this.lean) return; this.lean = 1; this.scale = Math.min(this.scale, LEAN); this.stage(); }
  cast(m, sm) { m.layers.enable(1); m.userData.sm = sm; this.casters.push(m); return m; }
  uncast(m) { const i = this.casters.indexOf(m); if (i >= 0) this.casters.splice(i, 1); }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  shadow(c, size) {
    const s = this.shCam; s.left = s.bottom = -size; s.right = s.top = size; const d = U.uMoonD.value; s.position.copy(c).addScaledVector(d, 80); s.lookAt(c); s.updateProjectionMatrix(); s.updateMatrixWorld();
    // the map moves in whole texels, so edges do not crawl
    const t = size * 2 / this.q.shadow, o = new V3(0, 0, 0).applyMatrix4(s.matrixWorldInverse); const dx = o.x - Math.round(o.x / t) * t, dy = o.y - Math.round(o.y / t) * t; const X = new V3().setFromMatrixColumn(s.matrixWorld, 0), Y = new V3().setFromMatrixColumn(s.matrixWorld, 1); s.position.addScaledVector(X, dx).addScaledVector(Y, dy); s.updateMatrixWorld();
    U.uShM.value.multiplyMatrices(s.projectionMatrix, s.matrixWorldInverse);
    for (const m of this.casters) { m.userData.mm = m.material; m.material = m.userData.sm; } this.r.setRenderTarget(this.shRT); this.r.clear(true, true, false); this.r.render(this.scene, s); for (const m of this.casters) m.material = m.userData.mm;
  }
  render(focus, shSize = 16) {
    const r = this.r, c = this.cam; r.info.reset(); c.updateMatrixWorld(); U.uCam.value.setFromMatrixPosition(c.matrixWorld);
    const f = new V3(0, 0, -1).transformDirection(c.matrixWorld), rt = new V3(1, 0, 0).transformDirection(c.matrixWorld), fl = f.clone().setZ(f.z * .35).normalize();
    U.uRimD.value.copy(fl).multiplyScalar(.95).add(new V3(0, 0, .62)).addScaledVector(rt, .55).normalize(); U.uRim2D.value.copy(fl).multiplyScalar(.9).add(new V3(0, 0, .18)).addScaledVector(rt, -.85).normalize(); U.uKeyD.value.copy(fl).multiplyScalar(-.75).add(new V3(0, 0, .75)).addScaledVector(rt, -.45).normalize();
    if (this.veils) veil(this.veils, U.uCam.value); if (U.uShOn.value) this.shadow(focus, shSize);
    // a slower computer draws into a smaller corner of the same picture, so nothing is rebuilt again and again
    const sw = Math.max(2, Math.min(this.RW, Math.round(this.W * this.scale))), sh = Math.max(2, Math.min(this.RH, Math.round(this.H * this.scale))), us = this.us ||= new THREE.Vector2(); us.set(sw / this.RW, sh / this.RH); this.rt.viewport.set(0, 0, sw, sh); this.rt.scissor.set(0, 0, sw, sh); this.rt.scissorTest = true;
    r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(this.scene, c);
    const aw = this.ao[0].width, ah = this.ao[0].height; { const a = this.mAO.uniforms, th = Math.tan(c.fov * Math.PI / 360); a.z.value = this.rt.depthTexture; a.us.value.copy(us); a.nf.value.set(c.near, c.far); a.pr.value.set(th * c.aspect, th, 0, 0); a.px.value.set(1 / aw, 1 / ah); // a machine that is struggling goes without, and it fades rather than blinks
      const k = this.aoK = clamp((this.aoK ?? 1) + (this.scale > .70 ? .03 : this.scale < .60 ? -.03 : 0)); this.mEnd.uniforms.aoK.value = k; if (k > 0) { this.pass(this.mAO, this.ao[0]); this.mAOb.uniforms.t.value = this.ao[0].texture; this.mAOb.uniforms.px.value.set(1 / aw, 1 / ah); this.pass(this.mAOb, this.ao[1]); } }
    let s = this.rt; for (let i = 0; i < this.bl.length; i++) { const u = this.mDown.uniforms; u.t.value = s.texture; u.px.value.set(1 / s.width, 1 / s.height); u.th.value = i ? 0 : 1.0; if (i) u.us.value.set(1, 1); else u.us.value.copy(us); this.pass(this.mDown, this.bl[i]); s = this.bl[i]; }
    const n = this.bl.length; let t = this.bl[n - 1]; for (let i = n - 2; i >= 0; i--) { const u = this.mUp.uniforms; u.t.value = t.texture; u.b.value = this.bl[i].texture; u.px.value.set(1 / t.width, 1 / t.height); u.k.value = 1.15; this.pass(this.mUp, this.up[i]); t = this.up[i]; }
    const m = U.uMoonD.value.clone().multiplyScalar(1000).add(U.uCam.value).project(c), on = U.uMoonD.value.dot(f) > .1; const ru = this.mRay.uniforms; ru.t.value = this.bl[1].texture; ru.c.value.set(m.x * .5 + .5, m.y * .5 + .5); ru.k.value = on ? .30 * smooth(1.9, .9, Math.max(Math.abs(m.x), Math.abs(m.y))) : 0; ru.beams.value = this.fx.beams; ru.asp.value = this.W / this.H; this.pass(this.mRay, this.ray);
    { const p = this.mLens.uniforms, L = this.look, e = this.mEnd.uniforms, F = (L.at || focus).clone().applyMatrix4(c.matrixWorldInverse), d = Math.max(3, -F.z), th = Math.tan(c.fov * Math.PI / 360), H = L.dir.clone().transformDirection(c.matrixWorldInverse); p.t.value = this.rt.texture; p.z.value = this.rt.depthTexture; p.us.value.copy(us); p.nf.value.set(c.near, c.far); p.pr.value.set(th * c.aspect, th, c.aspect, 0); p.px.value.set(1 / this.RW, 1 / this.RH);
      const n = L.near + d * L.k, f = n * L.fall; p.fo.value.set(n, f, L.r); e.foc.value.copy(p.fo.value); this.pass(this.mLens, this.lens); e.ln.value = this.lens.texture; e.pr.value.copy(p.pr.value); e.her.value.set(F.x, F.y, d); e.pool.value.set(L.pool[0] + d, L.pool[1], L.pool[2]); const fr = -H.z; e.hz.value.set(H.x / Math.max(.05, fr), H.y / Math.max(.05, fr), L.deep, 0); e.hc.value.copy(L.haze).multiplyScalar(smooth(.0, .5, fr)); }
    const e = this.mEnd.uniforms; e.t.value = this.rt.texture; e.bl.value = t.texture; e.ry.value = this.ray.texture; e.ao.value = this.ao[1].texture; e.z.value = this.rt.depthTexture; e.nf.value.set(c.near, c.far); e.asp.value = this.W / this.H; e.us.value.copy(us); e.px.value.set(1 / this.RW, 1 / this.RH); for (const k in this.fx) e[k].value = this.fx[k]; this.pass(this.mEnd, null);
  }
}
export const noise = {};
export function depthMat(vs, u, side = THREE.DoubleSide, fs = 'void main(){gl_FragColor=vec4(1.);}') { return new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, side, colorWrite: false }); }
export { THREE };
