// The owl hunts. It comes over from behind, turns ahead of her, fixes on her, and dives. Left, right, or under.
import { THREE, V3, U, GL_LIGHT, GL_V, clamp, lerp, smooth, damp } from './gfx.js';
const up = new V3(0, 0, 1), N = 22, C = 6, BIG = 1.32;
export class Hunt {
  constructor(G) {
    this.G = G; this.q = []; this.j = null; const g = new THREE.BufferGeometry(), p = this.p = new Float32Array((N + 1) * (C + 1) * 3), u = [], ix = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= C; j++) { u.push(j / C * 2 - 1, i / N); if (i < N && j < C) { const a = i * (C + 1) + j, b = a + C + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } } this.pa = new THREE.BufferAttribute(p, 3); this.pa.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pa); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); this.u = { uK: { value: 0 }, uDir: { value: 0 }, uLen: { value: 26 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...U, ...this.u }, vertexShader: GL_V + 'varying vec2 vQ;varying vec3 vW;void main(){vQ=uv;vW=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: GL_LIGHT + `uniform sampler2D uNoiT;uniform float uK,uDir,uLen;varying vec2 vQ;varying vec3 vW;void main(){float x=vQ.x,s=vQ.y*uLen;float n=texture2D(uNoiT,vec2(x*.16+uDir*.3,s*.045+uTime*.55)).r*.62+texture2D(uNoiT,vec2(x*.42,s*.13+uTime*1.1)).g*.38;float e=pow(max(0.,1.-x*x),1.4);float a=smoothstep(0.,.16,vQ.y)*smoothstep(1.,.50,vQ.y)*uK;vec3 r=mix(vec3(1.05,.10,.035),vec3(1.5,.42,.10),smoothstep(.48,.72,n)*e);gl_FragColor=vec4(r*e*(.22+.60*smoothstep(.30,.72,n))*(.86+.14*sin(uTime*9.))*a,1.);}` })); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 6; G.gfx.scene.add(this.m);
  }
  stop() { this.q = []; this.j = null; this.m.visible = false; this.u.uK.value = 0; U.uB2.value.w = 0; this.G.owl?.glow(.28); this.G.owl?.show(false); }
  get busy() { return !!this.j; }
  // seq: letters l r d (which way she has to go), ? = whichever way there is room. k: how slow, 1 is slow enough to think
  go(seq, k = 1) { this.q = seq.split(''); this.k = k / this.G.spd; this.side = Math.random() < .5 ? 1 : -1; this.next(1); }
  next(first) { const G = this.G, c = this.q.shift(); if (!c) { this.stop(); return; } this.side *= -1; const k = this.k; this.j = { t: 0, c, a: (first ? 1.10 : .95) * k, b: .46 * k, l: .46 * k, d: .50 * k, side: this.side, x: 3 * this.side }; G.owl.show(true); G.owl.ph = .1; G.sfx('wing', .7, .8); G.sfx(first ? 'owl' : 'swoop', first ? .55 : .5); }
  step(dt) {
    const G = this.G, j = this.j, O = G.owl; if (!j) return; if (G.mode !== 'play' || (G.scr?.own && !G.S.sky)) { this.stop(); return; }
    const S = G.S, p = G.pl, sky = !!S.sky && p.s > S.sky, T0 = j.t; j.t += dt; const { a, b, l, d, side } = j, t = j.t, tb = a + b, tc = tb + l, td = tc + d, H = S.half(p.s), base = sky ? p.h : 0; let gap, h, x, yaw = 0, bank = 0, pit = 0, o = {};
    if (!j.rush && t > a * .30) { j.rush = 1; G.shake(.16); G.sfx('wing', .9, .7); }
    // which way out: settled at the moment it fixes on her
    if (!j.lock && t >= tb) {
      j.lock = 1; let c = j.c; j.lx = p.x; j.lh = p.h; if (sky) { const w_ = H - .4, r = { l: w_ - p.x, r: p.x + w_, u: 13 - p.h, d: p.h - .8 }; if (!(r[c] > 4.2)) c = Object.keys(r).sort((m, n) => r[n] - r[m])[0]; } else if (c === '?') c = p.x > 0 ? 'r' : 'l'; if (!sky && H > 3.4 && c !== 'd') { if (c === 'l' && p.x + 3.0 > H) c = 'r'; else if (c === 'r' && p.x - 3.0 < -H) c = 'l'; } j.c = c;
      if (sky || c === 'd') { j.x0 = -99; j.x1 = 99; j.ox = c === 'd' && !sky ? p.x * .4 : p.x; } else { const e = c === 'l' ? 1 : -1, m = H > 3.4 ? p.x : 0; j.ox = m - e * .95; j.x0 = m - (e > 0 ? H > 3.4 ? 2.9 : 9 : 1.0); j.x1 = m + (e > 0 ? 1.0 : H > 3.4 ? 2.9 : 9); }
      G.sfx('owl', 1, 1.12); G.punch = 0;
    }
    const e = j.c === 'l' ? 1 : j.c === 'r' ? -1 : 0, hs = sky ? 1.7 : j.c === 'd' ? 3.55 : 2.75;
    if (t < a) { const u = t / a; gap = lerp(9, 41, u * u * .35 + u * .65); h = 15.5 - 3.1 * u - 4.2 * Math.sin(u * Math.PI); x = lerp(27 * side, -2.5 * side, smooth(0, 1, u)); yaw = -side * .75 * (1 - u); bank = -.55 * side * Math.sin(u * 3); pit = u < .4 ? -.18 : .20; o = { beat: 2.5, legs: .1 }; }
    else if (t < tb) { const u = (t - a) / b; gap = 41 + 5 * Math.sin(u * Math.PI); h = 12.4 - .6 * u; x = lerp(-2.5 * side, 0, u) - side * 5 * Math.sin(u * Math.PI); yaw = Math.PI * smooth(0, 1, u) * -side; bank = side * 1.0 * Math.sin(u * Math.PI); o = { glide: .8, beat: 1.6, legs: .25 }; }
    else if (t < tc) { const u = (t - tb) / l; j.wx = j.wx ?? 0; j.wx = damp(j.wx, j.ox, 6, dt); gap = lerp(41, 35, u * u); h = 11.8 - 1.2 * u + .5 * Math.sin(u * 6.28); x = j.wx; yaw = Math.PI; pit = -.12 - .2 * u; bank = e * .25 * u; o = { beat: 2.6, legs: .7 * u, strike: .15 }; }
    else if (t < td) { const u = (t - tc) / d; j.wx = damp(j.wx, j.ox, 14, dt); gap = 35 * (1 - u * (.62 + .38 * u)); h = hs + (10.6 - hs) * Math.pow(1 - u, 1.75); x = j.wx; yaw = Math.PI; pit = lerp(-.42, -.02, u); bank = e * lerp(.25, .62, u); o = { strike: j.c === 'd' ? .35 * smooth(.2, .7, u) : smooth(.25, .8, u), glide: j.c === 'd' ? 1 : .4, legs: smooth(.0, .5, u), beat: 1.2 }; if (!j.sw && u > .12) { j.sw = 1; G.sfx('swoop', 1); } }
    else { const u = t - td; gap = -(62 + 20 * u) * u; h = hs + 1.1 * smooth(0, .05, u) + 64 * Math.pow(u, 1.22); x = j.wx; yaw = Math.PI; pit = .35 * smooth(0, .1, u); bank = e * .5; o = { beat: 2.4, glide: .3, legs: 1, grip: 1 }; }
    if (S.hh && t < tc) { h = lerp(h, h * S.hh, 1); x += S.hx * (t < a ? smooth(.3, 1, t / a) : t < tb ? 1 : 1 - smooth(tb, tc, t)); } else if (S.hh && t < td) h = hs + (h - hs) * S.hh * .72;
    const s = p.s + gap, tv = S.track.t(clamp(s, 0, S.track.len)), lv = S.track.l(clamp(s, 0, S.track.len)), gz = t < tc ? 0 : 1; const pos = S.track.w(s, x, (sky ? lerp(p.h, j.lh ?? p.h, .8) : S.top(clamp(s, 0, S.track.len - 1), clamp(x, -H, H)) * gz) + h);
    O.put(pos, tv.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(lv, Math.sin(yaw)).addScaledVector(up, pit), up.clone().addScaledVector(lv, -bank * Math.cos(yaw) * -1), BIG); O.step(dt, { ...o, look: G.mum.head() });
    // its eyes, its shadow, the ground it is coming for
    const on = t > tb && t < td ? smooth(tb, tb + l * .6, t) : 0; const nr = smooth(9, 34, O.pos.distanceTo(G.gfx.cam.position)); O.glow(.28 + (.5 + 1.7 * nr) * on); if (on * nr > .02) for (const y of [-.42, .42]) G.glow.add(new V3(3.35, y, .48).applyMatrix4(O.g.matrix), .55 + .8 * on, [1.5 * on * nr, .62 * on * nr, .08 * on * nr]);
    const sh = U.uB2.value, gs = clamp(s, 0, S.track.len - 1); if (!sky && S.solid(gs, 0)) { const q = S.at(gs, clamp(x, -H, H), 0); sh.set(q.x, q.y, q.z, .82 * smooth(15, 3.5, h)); U.uB2d.value.copy(lv); } else sh.w = 0;
    this.u.uK.value = damp(this.u.uK.value, !sky && t > tb && t < td + .05 ? 1 : 0, t < td ? 14 : 20, dt); this.m.visible = !sky && this.u.uK.value > .02;
    if (this.m.visible) { this.u.uDir.value = e; const x0 = Math.max(j.x0, -H), x1 = Math.min(j.x1, H), v = new V3(); let n = 0; for (let i = 0; i <= N; i++) { const q = p.s - 1 + 27 * i / N; for (let c = 0; c <= C; c++) { const y = lerp(x0, x1, c / C); S.track.w(q, y, S.solid(q, y) ? S.top(q, y) + .07 : -30, v); this.p[n++] = v.x; this.p[n++] = v.y; this.p[n++] = v.z; } } this.pa.needsUpdate = true; }
    // in the air there is no floor to light, so the line she is coming down on glows instead: a soft red breath from the bird to where she will strike
    if (sky && on > 0) { const q = S.track.w(p.s + Math.max(2, gap * .45), j.lx, j.lh + .9), a = O.pos, L = a.distanceTo(q), n = Math.max(4, Math.min(16, Math.round(L / 1.5))); for (let i = 1; i <= n; i++) { const u = i / n, w = on * Math.sin(Math.PI * Math.min(1, .12 + u * .88)) * .34; G.glow.add(new V3().lerpVectors(a, q, u), 1.0 + .9 * u, [w, .09 * w, .05 * w], 1); } }
    if (!j.hit && T0 < td && t >= td - .015) {
      j.hit = 1; const safe = sky ? Math.max(Math.abs(p.x - j.lx) / 2.3, Math.abs(p.h - j.lh) / 2.1) > 1 : j.c === 'd' ? p.duck > 0 && p.on : p.x < j.x0 - .15 || p.x > j.x1 - .05; G.shake(.3); G.sfx('wing', 1);
      G.puffs.burst(O.belly(), 9, 6, .15, 1.3, 1, [0, 0, 1]); if (!sky) { const w = S.at(p.s + 1.5, clamp(x, -H, H), .15); G.puffs.burst(w, j.c === 'd' ? 8 : 20, 7, .75, .9, 0, [0, 0, 2]); G.puffs.burst(w, 14, 9, .06, .8, 1, [0, 0, 3]); }
      if (!safe && p.inv <= 0) { const q = p.h; G.sfx('claw', 1); G.hit({ kind: 'owl', s: p.s, x: j.ox, r: 1.4 }); if (sky) { p.h = q; p.on = false; p.inv = 1.6; p.v = 30; } } else { G.close({}); G.dodged = (G.dodged || 0) + 1; }
    }
    if (t > td + (this.q.length ? .34 : .62)) this.next();
  }
}
