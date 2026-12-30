// The game itself: how she moves, how the babies fall and are caught, the camera, and the way from level to level.
import { THREE, V3, U, Gfx, thin, melt, clamp, lerp, smooth, damp, rng } from './gfx.js';
import { pack } from './pack.js';
import { loadCars } from './cars.js';
import { Kind, Animal } from './animal.js';
import * as W from './world.js';
import * as St from './stage.js';
import { LEVELS } from './levels.js';
import { Sound } from './sound.js';
import { Hud } from './hud.js';
import { askBest, keepBest } from './arcade.js';
import { Owl } from './owl.js';
import { Hunt } from './hunt.js';
import { Extras } from './extras.js';
import { Gifts } from './gifts.js';
import { Land, light } from './map.js';
import { apron } from './sky.js';
import { dress } from './scenery.js';
import { ledge } from './ledge.js';
import { Fates } from './fates.js';
import { Wing } from './wing.js';
import { collectAcorn, resetTrails, lightTrail, celebrateTrail } from './trails.js';
const Q = new URLSearchParams(location.search), PH = matchMedia('(pointer:coarse)').matches || Q.get('q') === 'low';
const q = PH ? { keep: .38, shadow: 1024, msaa: 2, dpr: 1.35, bloom: 5, snow: 900, ao: 5 } : { keep: .8, shadow: 2048, msaa: 4, dpr: 1.5, bloom: 6, snow: 2400 }; if (Q.get('test')) { q.keep2 = 1; q.dpr = 1; }
const HEAD = ['hed', 'jaw', 'earL', 'earR'], NECK = ['nek', ...HEAD], JV = 14.6, GR = 40, up3 = new V3(0, 0, 1);
// a spring that starts and stops gently: value and speed live side by side in the same box
const spr = (o, k, to, w, dt) => { const v = k + '_'; o[k] ??= to; o[v] ??= 0; const n = Math.max(1, Math.ceil(dt / .02)), h = dt / n; for (let i = 0; i < n; i++) { o[v] += (w * w * (to - o[k]) - 2 * w * o[v]) * h; o[k] += o[v] * h; } return o[k]; };
// which ending goes with which danger, when the danger does not say so itself
const HOW = { car: 'pancake', hole: 'cube', spear: 'nail', owl: 'owl', over: 'towel', log: 'plant', low: 'plant', stub: 'splat' }, SURE = { car: 1, hole: 1, owl: 1 };
export class Game {
  constructor(canvas) {
    const G = this; G.phone = PH; G.spr = spr; G.gfx = new Gfx(canvas, { ...q, keep: undefined, ...(Q.get('test') ? { keep: 1 } : {}) }); G.q = q; G.hud = new Hud(G); G.snd = new Sound(); G.sfx = (n, v = 1, r = 1) => G.snd.play(n, v, r);
    G.inp = { l: 0, r: 0, u: 0, d: 0, buf: 0, dk: 0, abs: null, ax: 0, ay: 0 }; G.ts = 1; G.tsT = 1; G.t = 0; G.mode = 'load'; G.acorns = 0; G.saves = 0; G.shk = 0; G.level = 0; G.time = 0; G.hits = 0; G.cam = { p: new V3(), t: new V3(), f: 60, roll: 0, init: 0 }; G.slowMs = 16; G.pl = { s: 0, x: 0, h: 0, v: 0, vx: 0, vh: 0 }; G.scr = null; G.vw = null; G.stages = []; G.lit = 1; G.night = 1; G.spd = 1; G.hearts = 3; G.dist = 0; G.far = 0; try { G.best = +localStorage.getItem('hfc.best') || 0; } catch { G.best = 0; } askBest(m => { G.best = Math.max(G.best, m); if (G.mode === 'title') G.hud.title(); });
  }
  // sitting still, being looked at: the title, and the end of a run
  get rest() { return this.mode === 'title' || (this.mode === 'over' && !this.fates?.f); }
  get air() { return this.mode === 'play' && (this.gift.flying || !!this.scr?.wing); }      // she has the sky to herself: the thumb is a stick now
  get tall() { return this.gfx.cam.aspect < 1; }
  async load(on) {
    const G = this, tot = { mum: 6814501, kid: 2121189, tex: 1500000 }, got = { mum: 0, kid: 0, tex: 0, owl: 0, cars: 0 }, S = 15976568, rep = () => on(.72 * Math.min(1, (got.mum + got.kid + got.tex + got.owl + got.cars) / S) + .032 * built); let nt = 0, built = 0;
    const fur = Promise.all([pack('a/mum.json', n => { got.mum = n; rep(); }), pack('a/kid.json', n => { got.kid = n; rep(); })]); fur.catch(() => {});
    // the squirrels are the largest thing to fetch, so the world is built while they are still on their way
    const [, ow] = await Promise.all([W.loadTex('a/', () => { got.tex = ++nt / 16 * tot.tex; rep(); }, PH || G.gfx.r.capabilities.maxTextureSize < 8192), pack('a/owl.json', n => { got.owl = n; rep(); }), loadCars(n => { got.cars = n; rep(); })]);
    const gfx = G.gfx; G.owl = new Owl(gfx, ow);
    G.glow = new W.Glows(700); G.puffs = new W.Puffs(PH ? 700 : 1500); G.sky = W.sky(); G.snow = new W.Snow(q.snow); G.prints = new W.Prints(PH ? 60 : 130); gfx.scene.add(G.prints.m); gfx.scene.add(G.sky, G.glow.m, G.puffs.m, G.snow.m); St.props(G); G.ac = new THREE.InstancedMesh(G.geo.acorn, G.M.inst, 200); G.ac.geometry.setAttribute('ic', new THREE.InstancedBufferAttribute(new Float32Array(600).fill(1), 3)); G.ac.frustumCulled = false; gfx.scene.add(G.ac);
    G.hunt = new Hunt(G); G.ex = new Extras(G); G.gift = new Gifts(G); G.fates = new Fates(G); G.wing = new Wing(G); gfx.base = [...gfx.casters]; G.map = new Land(G);
    // every stage is built before the first step, so the run never has to stop for one
    const rest = () => new Promise(r => setTimeout(r, 0));
    for (let i = 0; i < LEVELS.length; i++) { await rest(); const S = G.stages[i] = LEVELS[i](G); S.g.visible = false; built = (i + 1) * 7 / LEVELS.length; rep(); } await rest(); dress(G); G.map.build(); apron(G);
    const [m, k] = await fur; const keep = q.keep, C = gfx.casters, had = C.length, ch = gfx.scene.children, n0 = ch.length; G.KM = new Kind(m, keep, { coat: PH ? 7 : 12, top: 1 }); G.KK = new Kind(k, Math.min(1, keep), { coat: PH ? 4 : 7, top: 1 }); G.mum = new Animal(gfx, G.KM, { mum: 1 });
    G.kids = [0, 1, 2].map(i => { const a = new Animal(gfx, G.KK, { who: i + 1, tint: [[1.12, 1.12, 1.12], [.95, .95, .95], [1.28, 1.28, 1.28]][i], hat: [[.6, .012, .02], [.03, .30, .08], null][i] }); return { a, i, st: 'on', t: 0, x: 0, s: 0, h: 0 }; }); G.all = [G.mum, ...G.kids.map(k => k.a)]; G.all.forEach(a => gfx.scene.add(a.g));
    C.unshift(...C.splice(had)); gfx.base.unshift(...C.slice(0, C.length - had)); ch.unshift(...ch.splice(n0)); G.kidBones = HEAD.map(n => G.KM.ix[n]); G.neckBones = NECK.map(n => G.KM.ix[n]);
    gfx.veils = []; thin(gfx.scene, gfx.veils); if (!Q.get('test')) for (let i = LEVELS.length - 1; i >= 0; i--) { await rest(); G.warm(i); on(.945 + .007 * (LEVELS.length - i)); }
  }
  warm(i) {      // show the graphics card everything once, small
    const G = this, gfx = G.gfx, S = G.stages[i], c = gfx.cam, k = gfx.scale; G.level = i; G.pl.s = 100; G.map.open(); const cull = []; S.g.traverse(o => { if (o.isMesh || o.isInstancedMesh) { cull.push([o, o.frustumCulled, o.visible]); o.frustumCulled = false; o.visible = true; } }); G.owl.show(true); gfx.scale = .08; const s = S.end * .4; c.position.copy(S.at(s - 6, 0, 3)); c.lookAt(S.at(s + 8, 0, 1)); c.updateProjectionMatrix(); for (const o of gfx.veils) melt(o, 1); gfx.r.compile(gfx.scene, c); gfx.render(S.at(s, 0, 0), S.shSize || 17); cull.forEach(([o, f, v]) => { o.frustumCulled = f; o.visible = v; }); G.owl.show(false); gfx.scale = k;
  }
  // ---------------------------------------------------------------- levels
  open(i, s = 0) {
    resetTrails(this);
    const G = this; G.fates.clean(1); G.away = null; G.owl.show(false); G.hunt.stop(); G.ex.clear(); G.hold = 0; G.prints.clear(); G.wks = -9; G.level = i; G.done = 0; const S = G.S = G.stages[i] ||= LEVELS[i](G); light(G, S);
    G.pl = { s, x: 0, h: 0, v: 0, vx: 0, vh: 0, on: true, coy: 0, duck: 0, inv: 0, glide: 0, ph: 0, yaw: 0, sl: 0, cr: 0, air: 0, V: S.v, land: 0 }; G.kids.forEach(k => { k.st = k.gone ? 'lost' : 'on'; k.t = 0; k.pose = null; }); G.all.forEach(a => { a.pp = null; a.td = null; a.show(true); }); G.mum.sc?.forEach(e => e.x = null); G.cam.init = 0; G.check = s; G.scr = null; G.vw = null; G.rev = 1; S.pick = S.pick.filter(p => !p.tmp); S.pick.forEach(p => { p.got = 0; if (p.o) { [p.s, p.x, p.h] = p.o; p.o = null; } }); G.gift.clear(); S.rearm(s); S.begin?.(s); G.mum.play(S.clip || 'run', 0); G.kids.forEach(k => k.a.play(S.clip || 'run', 0)); G.lvT = 0; G.far = s; if (S.leap) S.leap.done = s > S.leap.s ? 1 : 0; G.map.open();
  }
  // straight on into the next place: everything that moves is carried over, limb for limb
  warp(i, M, q) {
    const G = this, p0 = { ...G.pl }, C = G.cam, c0 = { p: C.p.clone(), t: C.t.clone(), mp: C.mp?.clone(), last: C.last?.clone(), init: C.init }, keep = G.all.map(a => ({ pp: a.pp, pv: a.pv, as: a.as, td: a.td, tw: a.tw, fade: a.fade, cl: a.cl, R0: a.R0.slice(), P0: a.P0.slice(), R: a.R.slice(), P: a.P.slice(), fr: a.fr })), sc = G.mum.sc.map(e => ({ x: e.x, o: e.o, a0: e.a0 })), st = G.kids.map(k => k.st), cam = G.gfx.cam.position.clone(), vw = G.vw, pr = G.prints.p.slice(); G.time += G.lvT;
    G.open(i, q.s); const S = G.S, p = G.pl; Object.assign(p, p0, { s: q.s, V: S.v, x: q.x, h: q.h, pit: (p0.pit || 0) + q.pit, yaw: p0.yaw + q.yaw, slow: 0 }); const N = new THREE.Matrix3().setFromMatrix4(M), pt = a => a && new V3(...a).applyMatrix4(M).toArray(), vc = a => a && new V3(...a).applyMatrix3(N).toArray(); G.vw = vw?.look ? null : vw;
    C.p = c0.p.applyMatrix4(M); C.t = c0.t.applyMatrix4(M); C.mp = c0.mp?.applyMatrix4(M); C.last = c0.last?.applyMatrix4(M); C.init = c0.init; if (C.lk) C.lk.applyMatrix4(M); G.mp?.applyMatrix4(M);
    G.all.forEach((a, j) => { const k = keep[j]; Object.assign(a, { pp: pt(k.pp) || null, pv: vc(k.pv) || null, as: vc(k.as) || [0, 0, 0], td: k.td ? k.td.map(vc) : null, tw: k.tw ? k.tw.map(vc) : null, fade: k.fade, cl: k.cl, fr: k.fr }); a.R0.set(k.R0); a.P0.set(k.P0); a.R.set(k.R); a.P.set(k.P); }); G.mum.sc.forEach((e, j) => { const k = sc[j]; if (!k.x) return; e.x = k.x.map(q => q.applyMatrix4(M)); e.o = k.o.map(q => q.applyMatrix4(M)); e.a0 = k.a0.applyMatrix4(M); });
    G.puffs.warp(M, N); G.prints.warp(pr, M); G.snow.warp(cam, M); G.kids.forEach((k, j) => { k.w?.applyMatrix4(M); if (st[j] === 'loose') { k.st = 'loose'; k.t = k.t || 0; } }); G.hud.kids(); G.snd.music(S.music);
  }
  // mist: k how thick, from how far off, how soon it closes. it holds for one picture and then thins by itself
  mist(k, n, w) { const m = this.mz ||= { k: 0, n: 0, w: 1, on: 0 }; m.k = k; m.n = n; m.w = w; m.on = 1; }
  veil(d, a, b) { this.ft = { t: -d, a, b }; }      // everything melts away and comes back: a seconds in, b seconds out
  // she comes in on the wing, high over the new place, and the picture drops in behind her
  arrive(h0, T, big) {
    const G = this, p = G.pl, S = G.S, tr = S.track, A = S.see || {}, sd = A.side ?? 1; let r = 0; if (big && A.T) T = A.T; p.on = false; p.glide = 1; p.air = 1; p.duck = 0; p.dive = 0; p.h = h0; p.v = Math.min(p.V || S.v, 27) * .95; p.inv = 2.2; G.tsT = 1; G.cam.init = 0; G.vw = null; G.sfx('glide', big ? .8 : .5); G.sfx('whoosh', .5); G.mum.play('glide', 0); if (big) S.arrive?.();
    G.scr = { t: 0, own: 1, leap: 1, arr: 1, clip: () => ['glide', G.t * .8], step: dt => { const I = G.inp; r += dt; p.inv = Math.max(p.inv, .9); const u = clamp(r / T); p.v = damp(p.v, big ? 24 : 27, 2, dt); p.s += p.v * dt; const ho = p.h, so = S.solid(p.s, p.x); p.h = Math.max(so ? 0 : .9, h0 * Math.pow(1 - u, 1.65)); p.vh = (p.h - ho) / Math.max(dt, 1e-4); const ix = clamp(I.l - I.r + I.ax, -1, 1), H = S.half(p.s) - .1; let w = ix * 10; if (I.abs !== null) w = clamp((I.abs - p.x) * 9, -13, 13); p.vx = damp(p.vx, w, 7, dt); p.x = clamp(p.x + p.vx * dt, -H, H); G.take(dt); if (u >= 1 && so) { G.scr = null; p.glide = 0; p.vh = -11; G.land(); p.skid = p.skT = .35; G.spray(22, 1.1); p.inv = 1.3; } },
      cam: dt => { const u = clamp(r / T), tall = G.tall;
        if (big && A.orbit) { const e = smooth(A.hold ?? .3, 1, u), a = A.orbit * (1 - e), d = lerp(A.d ?? 9, tall ? 7.8 : 6.9, e), ca = Math.cos(a), sa = Math.sin(a), hh = p.h, zt = S.top(p.s, 0) * .8; return [tr.w(p.s - d * ca, p.x * lerp(1, S.cx ?? .78, e) + d * sa, lerp(A.h ?? 2, tall ? 4.7 : 3.9, e) + hh + zt), tr.w(p.s + 9 * ca, p.x * .86 - 9 * sa, lerp(A.th ?? 2, .5 + hh * .62, e) + zt + hh * (1 - e) * .8), lerp((tall ? 74 : 61) + (A.f ?? 4), tall ? 74 : 61, e), 30, 0]; }
        const e = smooth(0, 1, u), q = big ? 1 : .55, b = lerp((A.b ?? 13) * q, tall ? 7.8 : 6.9, e), x = lerp((A.x ?? 8) * sd * q, 0, e), up = lerp((A.h ?? 5) * q, 0, e), hh = p.h, P = tr.w(p.s - b, p.x * lerp(1, S.cx ?? .78, e) + x, (tall ? 4.7 : 3.9) + hh + up + S.top(p.s, 0) * .8), T1 = tr.w(p.s + 9, p.x * .86, .5 + hh * .62 + S.top(p.s, 0) * .8), T0 = A.look && big ? A.look() : tr.w(p.s + 30 * q, 0, hh * .25); return [P, T0.lerp(T1, smooth(0, .85, u)), lerp((tall ? 74 : 61) + (A.f ?? 4) * q, tall ? 74 : 61, e), 30, 0]; } };
  }
  start(i = 0) {      // no cut: the picture swings round behind her as she takes off
    this.grief = 0; const G = this; if (G.level !== i || G.mode !== 'title' || !G.S) { G.open(i, i ? 3 : 16); if (!i) G.face(0); } G.far = G.pl.s; G.mode = 'play'; G.tsT = G.ts = 1; G.mum.play('run', .3); G.hud.play(); G.gfx.fx.fade = 1; if (i) G.arrive(13, 1.7, 1); G.snd.music(G.S.music); G.sfx('go', .6); G.sfx('whoosh', .5); G.after(.12, () => { G.feet(14, 5, .7); G.shake(.08); });
  }
  face(now) { const C = this.cam, tall = this.gfx.cam.aspect < 1, a = .5 + .10 * Math.sin(this.t * .16), k = now ? 3 : 60, set = (n, v) => { if (now) spr(C, n, v, k, now); else { C[n] = v; C[n + '_'] = 0; } }; set('az', Math.PI - a); set('db', tall ? 1.8 : 1.3); set('dh', tall ? -1.6 : -1.05); set('df', tall ? -32 : -27); set('tx', tall ? 0 : -1.4); set('tz', tall ? -1.15 : 0); }
  title() { const G = this; G.kids.forEach(k => { k.gone = 0; }); G.snd.music('title'); G.open(0, 16); G.mode = 'title'; G.mum.play('idle', 0); G.kids.forEach(k => k.a.play('idle', 0)); G.face(0); G.gfx.fx.fade = 0; G.lit = 1; G.hud.title(); }
  // when nothing is chasing them they watch the pointer: eyes first, then a little of the head
  watched() {
    const G = this, c = G.gfx.cam, q = G.ptr, h = G.mum.head(), D = h.distanceTo(c.position); if (!q || G.rt - q.t > (q.touch ? 2.5 : 8)) return c.position.clone(); const d = new V3(q.x, q.y, .5).unproject(c).sub(c.position).normalize(), f = new V3(0, 0, -1).transformDirection(c.matrixWorld), e = h.clone().project(c), o = new V3(e.x, e.y, .5).unproject(c).sub(c.position).normalize(), off = d.multiplyScalar(1 / Math.max(.2, d.dot(f))).sub(o.multiplyScalar(1 / Math.max(.2, o.dot(f)))); return h.clone().lerp(c.position, .55).addScaledVector(off, D * .85);
  }
  view(o) { this.vw = { t: 1, k: 3.2, lw: 0, ...o }; }      // lean the picture for a moment: az round her, db nearer or further, dh, df, look at something
  glance(f, lw = .5, t = 1.2, o = {}) { this.view({ look: f, lw, t, ...o }); }
  after(t, f) { (this.q2 ||= []).push([t, f]); }
  shake(k, s) { if (s !== undefined) k *= smooth(60, 6, Math.abs(s - this.pl.s)); this.shk = Math.max(this.shk, k * .8); }
  // ---------------------------------------------------------------- input
  jumpKey(d) {
    const I = this.inp;
    if (d && !I.u) { I.buf = .16; I.dk = 0; }
    I.u = d ? 1 : 0;
  }
  duckKey(d) {
    const I = this.inp;
    if (d) { I.dk = .2; I.buf = 0; }
    I.d = d ? 1 : 0;
  }
  // ---------------------------------------------------------------- her
  jump(v = JV) { const p = this.pl; p.vh = v; p.v0 = v; p.on = false; p.coy = 0; p.air = 0; p.duck = 0; this.sfx('jump', .5); this.feet(9, 3.2, .5); }
  feet(n, sp, size, back = 0) { const p = this.pl, S = this.S, w = S.at(p.s - .3 - back, p.x, .1), t = S.track.t(p.s); if (S.dust !== false) this.puffs.burst(w, n, sp, size, .55, 0, [t.x * p.v * .28, t.y * p.v * .28, .4], .7, .35); }
  spray(n, k = 1) {      // a sheet of snow off all four claws, thrown forwards and out to the side she leans from
    const p = this.pl, S = this.S; if (S.dust === false) return; this.spn = (this.spn || 0) + n; const t = S.track.t(p.s), l = S.track.l(p.s), side = clamp(-p.vx / 9, -1, 1);
    while (this.spn >= 1) { this.spn--; const q = Math.random() < .5 ? 1 : -1, w = S.at(p.s + .6 + Math.random() * 1.1, p.x + q * .55, .12), a = p.v * (.55 + .3 * Math.random()) * k, b = (q * 2.6 + side * 5) * (.5 + Math.random()); this.puffs.burst(w, 1, 1.2, .55 * k, .55, 0, [t.x * a + l.x * b, t.y * a + l.y * b, 1.8 + 2.4 * Math.random()], .34, .3); if (Math.random() < .8) this.puffs.burst(w, 2, 2.2, .05, .6, 1, [t.x * a * 1.1 + l.x * b, t.y * a * 1.1 + l.y * b, 3 + 3 * Math.random()], .9, .3); }
  }
  step(dt) {
    const G = this, p = G.pl, S = G.S, I = G.inp; if (G.grief && G.scr?.sky && p.s > 20) { G.die('fall', {}, 1); return; } if (G.scr?.step) { G.scr.t += dt; G.scr.step(dt, G.scr.t); if (G.scr?.own) return; }
    if (G.grief && p.on && !G.scr) { G.die('alone', {}, 1); return; }
    if (S.leap && !S.leap.done && p.s > S.leap.s - 1.5 && p.h < 3) { this.leap(); return; }
    I.buf -= dt; I.dk -= dt; p.inv -= dt; p.land -= dt; const ice = S.slip || 0, sp = (S.steer || 11.5) * (p.glide && !p.on ? 1.4 : 1); if (G.gift.t.fly > 0 && !G.scr) { G.gift.soar(dt); return; } G.wing.taps(dt, !p.on && p.h > 2.4); let ix = clamp(I.l - I.r + I.ax, -1, 1); let want = ix * sp; if (I.abs !== null) want = clamp((I.abs - p.x) * 11, -sp * 1.25, sp * 1.25);
    p.vx = damp(p.vx, want + (S.push ? S.push(p) : 0) + (G.storm && p.s > 40 ? 2.6 * Math.sin(G.t * .9) * Math.max(0, Math.sin(G.t * .37)) : 0), p.on ? (ice ? 2.1 : 13) : p.glide ? 8.5 : 6.5, dt); p.x += p.vx * dt; const H = S.half(p.s); if (Math.abs(p.x) > H) { p.x = Math.sign(p.x) * H; if (p.vx * p.x > 0) p.vx = 0; }
    p.V = lerp(S.v, S.v1 || S.v, clamp(p.s / S.end)) * G.spd * (G.gift.t.cane > 0 ? 1.55 : 1); const V = p.V * (p.slow > 0 ? .62 : 1) * (p.duck > 0 && p.on ? 1.08 : 1); if (p.slow > 0) p.slow -= dt; p.v = damp(p.v, G.hold ? 0 : V, G.gift.t.cane > 0 ? 7 : p.on ? 3.2 : 1.2, dt); p.s += p.v * dt;
    if (S.sky && p.s > S.sky + 2 && !G.gift.t.fly && !G.done) { S.retry(p.s); return; }
    const so = S.solid(p.s, p.x); if (p.on) { if (!so) { p.coy += dt; if (p.coy > .10) { p.on = false; p.vh = 0; p.v0 = 10; p.air = .2; } } else p.coy = 0; }
    if ((G.easy > 1 || G.gift.t.cane > 0) && p.on && !G.scr) { if (!S.solid(p.s + p.v * .09, p.x)) { G.jump(); p.help = 1; } else if (G.easy > 1) for (const o of S.ob) if (o.kind === 'over' && !o.off && o.s - p.s > 0 && o.s - o.d - p.s < (p.v + (o.v || 0)) * .16) { I.dk = Math.max(I.dk, .01); break; } } if (p.on) p.help = 0; if (p.help && !p.on && p.vh < 1) { p.glide = !S.solid(p.s, p.x) ? 1 : 0; if (p.glide) p.vh = Math.max(p.vh, -4.4); }
    if (I.buf > 0 && (p.on || (p.air < .12 && p.vh <= 0)) && !G.noJump) { I.buf = 0; G.jump(); }
    if (I.dk > 0 && p.on) { I.dk = 0; if (p.duck <= 0) { G.sfx(S.slip ? 'slide' : 'skid', .6); G.spray(16, 1.15); G.shake(.05); p.v += 2.5; } p.duck = .58; } if (p.duck > 0) { p.duck -= dt; if (I.d) p.duck = Math.max(p.duck, .10); G.spray(dt * 80, 1.05); G.wake(dt); }  if (p.skid > 0) { p.skid -= dt; G.spray(dt * 70, .8); if (p.on) G.wake(dt * .5); }
    if (!p.on) { p.air += dt; if (I.dk > 0) { I.dk = 0; p.wantDuck = 1; p.dive = 1; p.glide = 0; }  if (p.dive) { p.vh = Math.min(p.vh, -20); p.soft = 0; } p.vh -= GR * dt; if (p.soft) { p.glide = 1; p.vh = Math.max(p.vh, -8.5); } const can = !p.dive && I.u && p.vh < 1.5 && p.air > .22 && S.glide !== false; if (can && !p.glide) { p.glide = 1; G.sfx('glide', .4); } if (!I.u && !p.soft) p.glide = 0; if (p.glide && !p.soft) p.vh = Math.max(p.vh, damp(p.vh, -3.7, 9, dt)); p.h += p.vh * dt;
      if (p.h < -.5 && p.vh < 0 && !so && ledge(G)) return;
      if (p.h <= 0 && p.vh <= 0) { if (so && p.h > -1.6) { G.land(); } else if (I.buf > 0 && p.h > -2.4 && S.solid(p.s - p.v * .15, p.x)) { I.buf = 0; p.h = Math.max(p.h, 0); G.feet(6, 2.4, .5); G.jump(); } else if (p.h < -4) { G.fell(); return; } } }
    // what is in the way
    const OB = G.ex.ob.length ? S.ob.concat(G.ex.ob) : S.ob; if (p.inv <= 0 && !G.scr) for (const o of OB) { if (o.off || o.done) { if (o.kind !== 'spear' || o.h1 <= 0) continue; } const ds = p.s + .5 - o.s; if (Math.abs(ds) > o.d) continue; if (Math.abs(p.x - o.x) > o.r) continue; const low = p.h, top = p.h + (p.duck > 0 && p.on ? .78 : p.glide || p.dive ? .9 : 1.75); if (low > o.h1 || top < (o.h0 ?? -9)) continue; G.hit(o); break; }
    G.nmT = (G.nmT || 0) - dt; if (p.inv <= 0 && !G.scr && G.nmT <= 0 && p.v > 15) for (const o of OB) { if (o.seen || o.off) continue; const ds = p.s - o.s; if (ds < .4 || ds > 2.2) continue; o.seen = 1; const mx = Math.abs(p.x - o.x) - o.r, side = o.kind === 'stub' || o.kind === 'spear' || o.kind === 'car', my = o.kind === 'over' ? o.h0 - p.h - .9 : p.h - o.h1; if ((side && mx > 0 && mx < .75 && p.h < o.h1) || (!side && my >= 0 && my < .45)) G.close(o); }
    G.take(dt); if (G.S !== S || G.mode !== 'play') return;
    if (p.on && so && p.s > G.check + 60 && p.inv <= 0) G.check = p.s;
  }
  wake(dt) { const G = this, p = G.pl, S = G.S; if (S.dust === false) return; if (!S.slip && p.s - (G.wks ?? -9) > .5 || p.s < G.wks) { G.wks = p.s; G.prints.add(S, p.s - .3, p.x, .62, .5, 1, p.yaw); } G.wk = (G.wk || 0) + dt * 34; while (G.wk > 1) { G.wk--; const q = Math.random() < .5 ? 1 : -1, w = S.at(p.s - .4 - Math.random(), p.x + q * .5, .10), t = S.track.t(p.s), l = S.track.l(p.s); G.puffs.burst(w, 1, .8, .75, .7, 0, [t.x * p.v * .10 + l.x * q * 4.6, t.y * p.v * .10 + l.y * q * 4.6, 1.5], .34, .3); } }
  take(dt) {      // what lies on the way: acorns, moments, the end of the level
    const G = this, p = G.pl, S = G.S;
    const wd = G.air ? 1 : 0;
    for (const a of S.pick) {
      if (a.got || Math.abs(a.s - p.s - .4) > 1.5) continue;
      if (Math.abs(a.x - p.x) < 1.5 + .9 * wd && a.h > p.h - .9 - .8 * wd && a.h < p.h + 2.9 + .4 * wd) {
        collectAcorn(G, a);
      }
    }
    G.gift.run(dt); if (G.S !== S || G.mode !== 'play') return;
    G.comboT -= dt; if (G.scr?.arr) return; for (const e of S.ev) if (!e.done && p.s > e.s) { e.done = 1; e.f(G); } if (p.s > S.end && !G.done) { G.done = 1; G.finish(); }
  }
  leap() {      // tree to tree. he goes, and she takes him out of the air
    const G = this, S = G.S, p = G.pl, L = S.leap, s0 = p.s, s1 = L.to + 7; L.done = 1; p.duck = 0; p.on = false; p.vh = 10; p.v0 = 14; G.sfx('riser', .7); G.sfx('jump', .9); G.sfx('glide', .8); G.spray(22, 1); G.shake(.2); let tk = null;
    G.scr = { t: 0, own: 1, leap: 1, clip: () => [p.air < .28 ? 'air' : 'glide', p.air < .28 ? .1 + p.air : G.t * .8], step: dt => {
      const I = G.inp; I.buf -= dt; p.air += dt; p.inv = .5; p.v = damp(p.v, 38, 3, dt); p.s += p.v * dt; const u = clamp((p.s - s0) / (s1 - s0)); p.h = 15.5 * 4 * u * (1 - u); p.vh = 15.5 * 4 * (1 - 2 * u) * p.v / (s1 - s0); let ix = clamp(I.l - I.r + I.ax, -1, 1), want = ix * 13; if (I.abs !== null) want = clamp((I.abs - p.x) * 13, -16, 16); p.vx = damp(p.vx, want, 9, dt / Math.max(.45, G.ts)); p.x = clamp(p.x + p.vx * dt / Math.max(.45, G.ts), -2.75, 2.75); p.glide = p.air > .28 ? 1 : 0;
      if (!tk && u > .20) { const on = G.kids.filter(k => k.st === 'on'); tk = on.length ? G.toss(on[on.length - 1].i) : 1; } if (u >= 1) { G.scr = null; p.glide = 0; p.vh = -26; G.tsT = 1; G.land(); p.skid = p.skT = .75; G.spray(40, 1.3); G.shake(.42); G.sfx('hit', .5, .8); G.sfx('skid', .8); G.check = p.s + 1; }
    }, cam: dt => {
      const u = clamp((p.s - s0) / (s1 - s0)), w = S.track.w(p.s, 0, 0), b = 7.6 - 1.0 * u, q = S.track.w(p.s - b, p.x * .7, 0); q.z = lerp(q.z + S.top(s0, 0), w.z, .5) + p.h + 4.3 - 1.3 * u; const T = S.track.w(p.s + 7, p.x * .85, 0); T.z += p.h - .3; return [q, T, 74, 14, clamp(p.vx * .008, -.12, .12)]; } };
  }
  // acorns are lives: every hundredth is a heart. the chain grows with close calls and catches, and a knock ends it
  nuts(n) { const G = this, a = G.acorns; G.acorns += n * G.mul; if (Math.floor(G.acorns / 100) > Math.floor(a / 100) && G.hearts < 5) { G.hearts++; G.hud.hearts(); G.hud.word('Extra heart', .9, 'sm'); G.sfx('combo', .9); } G.hud.count(); }
  link(n) { const G = this, m = G.mul; G.chain = (G.chain || 0) + n; if (G.mul > m) { G.sfx('acorn', .6, 1.7); G.hud.count(1); } }
  get mul() { return Math.min(5, 1 + Math.floor((this.chain || 0) / 4)); }
  close(o) { const G = this; G.link(1); G.nmT = 1.4; G.sfx('whoosh', .8, 1.1); G.punch = 1; }
  land() { const G = this, p = G.pl, f = clamp(-p.vh / 16); p.h = 0; p.on = true; p.coy = 0; p.glide = 0; p.dive = 0; p.soft = 0; p.land = .22; p.sq = f; p.vh = 0; G.feet(6 + 14 * f | 0, 2 + 4 * f, .6); G.sfx('land', .3 + .5 * f); G.shake(.05 + .11 * f); if (f > .55 && p.v > 14) { p.skid = .30; p.skT = .30; G.spray(12, 1.1); G.sfx('skid', .35, 1.15); } if (p.wantDuck) { p.wantDuck = 0; p.skid = 0; G.inp.dk = .1; } }
  hit(o) {
    const G = this, p = G.pl, S = G.S; if (G.gift.t.fly > 0) return; if (G.gift.globe) { p.inv = 1.5; G.hits++; G.gift.pop(); o.bump?.(G); if (o.kind === 'log' || o.kind === 'low') { p.on = false; p.vh = 9.5; p.v0 = 9.5; p.h = Math.max(p.h, .4); p.air = 0; } else if (o.kind === 'over') p.duck = .7; return; }
    // a wheel, the water and the owl are always the end of her. anything else is when it comes twice in a row, or when nobody is left on her back to lose
    const how = o.die || HOW[o.kind] || 'splat'; if (o.sure || SURE[o.kind] || !G.kids.some(k => k.st === 'on' || k.st === 'back') || (G.rt - (G.hitT ?? -99) < 3.6 + .6 * G.night && !G.easy)) { G.die(how === 'plant' && S.slip ? 'spin' : how, o); return; } G.hitT = G.rt;
    resetTrails(G);
    G.chain = 0; G.hud.count(); p.inv = 2.4; p.slow = .8; G.shake(.38); G.gfx.fx.hurt = .8; G.hits++; G.sfx('hit', .9); G.puffs.burst(S.at(p.s + .8, p.x, .9), 22, 6, .7, .9); G.puffs.burst(S.at(p.s + .8, p.x, 1), 16, 8, .06, .8, 1); o.bump?.(G); p.v *= .5;
    if (o.kind === 'stub' || o.kind === 'spear' || o.kind === 'car' || o.kind === 'hole') { const d = Math.sign(p.x - o.x) || (Math.random() < .5 ? 1 : -1); p.vx = d * 13; p.x = o.x + d * Math.max(Math.abs(p.x - o.x), o.r * .8); if (Math.abs(p.x) > S.half(p.s)) p.x = o.x - d * o.r; } else if (o.kind === 'log' || o.kind === 'low') { p.on = false; p.vh = 9.5; p.v0 = 9.5; p.h = Math.max(p.h, .4); p.air = 0; } else if (o.kind === 'over') p.duck = .7;
    G.toss();
  }
  toss(pref) {      // one of them loses his grip
    const G = this, p = G.pl, on = G.kids.filter(k => k.st === 'on'); if (!on.length) { G.lose(); return; } const k = pref !== undefined && G.kids[pref].st === 'on' ? G.kids[pref] : on[Math.floor(Math.random() * on.length)], H = G.S.half(p.s) - .25; k.st = 'loose'; k.t = 0; k.T = 1.22; k.x0 = p.x; const d = p.x > 0 ? -1 : 1; k.x = clamp(p.x + d * (1.9 + Math.random() * 1.6), -H, H); if (Math.abs(k.x - p.x) < 1.6) k.x = clamp(p.x - d * 2.2, -H, H); k.h = p.h + 1.2; k.a.play('fall', .05); k.a.pp = null; G.tsT = .52; G.sfx('gasp', .7); G.snd.slow(1); G.hud.kids(); return k;
  }
  caught(k) { const G = this, p = G.pl; k.st = 'back'; k.t = 0; G.saves++; G.link(2); G.tsT = 1; G.snd.slow(0); G.sfx('catch', .8); G.puffs.burst(k.w, 18, 4, .13, .7, 2, [0, 0, 1], 1, .2); G.hud.word('Got him!', .9); G.hud.kids(); G.shake(.08); }
  // not caught is gone, for the whole run, but it costs no heart. nobody left is the end of it
  gone(k) { k.gone = 1; k.st = 'lost'; k.t = 0; k.pose = null; this.hud.kids(); }
  get alone() { return this.kids.every(k => k.gone); }
  missed(k) { const G = this, S = G.S, L = G.scr?.leap; if (L && G.easy > 0) { G.caught(k); return; } G.gone(k); G.tsT = 1; G.snd.slow(0); G.sfx('sad', .6); if (L) { G.die('fall'); return; } if (!G.alone) return; if (S.sky && G.pl.s > S.sky) G.die('fall', {}, 1); else G.grief = 1; }
  lose(o = {}) { const p = this.pl; this.die(o.how || (p.h > 2.5 || !this.S.solid(p.s, p.x) ? 'fall' : 'splat'), o); }
  // one heart, and an ending that belongs to what did it (fates.js). paid: the heart is gone already
  die(how, o = {}, paid) {
    const G = this, p = G.pl, S = G.S; if (G.mode !== 'play') return; G.hits++; G.chain = 0; G.grief = 0; G.hud.count(); if (!paid) { G.hearts = Math.max(0, G.hearts - 1); G.hud.hearts(1); } G.hunt.stop(); G.away = null; G.kids.forEach(k => { if (k.st === 'loose' || k.st === 'floe') G.gone(k); });
    if (how !== 'owl' && how !== 'fall' && ((S.sky && p.s > S.sky) || p.h > 5 || !S.solid(p.s, p.x))) how = 'fall'; G.mode = 'lost'; G.oops(); G.snd.slow(0); G.tsT = 1; G.gfx.fx.hurt = .3; G.inp.buf = G.inp.dk = 0; G.fates.begin(how, o, G.hearts <= 0 || G.alone);
  }
  // the run is over: she stays where it left her, and it is counted up beside her
  end(line) { const G = this; if (G.mode === 'over') return; try { if (G.dist > G.best) localStorage.setItem('hfc.best', Math.round(G.dist)); } catch {} if (G.dist > G.best) keepBest(G.dist); const rec = G.dist > G.best && G.best > 0; G.best = Math.max(G.best, G.dist); G.mode = 'over'; G.tsT = 1; G.snd.slow(0); G.snd.music('title'); G.hud.over(rec, line); }
  again(all) { const G = this, i = all ? 0 : G.level; G.hearts = 3; G.kids.forEach(k => { k.gone = 0; }); G.easy = 0; G.oN = 0; G.gH = 0; G.gift.clear(1); G.chain = 0; G.hitT = -99; if (all) { G.dist = 0; G.acorns = G.saves = G.time = G.hits = 0; G.setNight(1); } G.start(i); G.hud.hearts(); }
  home() { const G = this; G.fates.clean(); G.hunt.stop(); G.ex.clear(); G.gift.clear(1); G.scr = null; G.away = null; G.hearts = 3; G.easy = G.oN = 0; G.chain = 0; G.hitT = -99; G.dist = G.acorns = G.saves = G.time = G.hits = 0; G.setNight(1); G.tsT = G.ts = 1; G.title(); G.gfx.fx.fade = 1; }
  setNight(n) { const G = this; G.night = n; G.gH = 0; G.spd = 1 + .6 * (1 - Math.exp(-(n - 1) * .15)); }
  // the same spot twice: she gets a little help there
  oops() { const G = this, k = G.level + Math.round(G.pl.s / 110) * 10; const near = G.oL === G.level && Math.abs(G.pl.s - (G.oS ?? -999)) < 130; G.oN = near ? G.oN + 1 : 1; G.oS = G.pl.s; G.oL = G.level; G.easy = G.oN; }
  watch(dt) { const G = this, p = G.pl; if (G.mode !== 'play' || G.done) return; if (G.wL !== G.level || p.s > G.wS + 1.5 || p.s < G.wS - 260) { G.wL = G.level; G.wS = p.s; G.wT = 0; if (G.easy && p.s > G.oS + 60) G.easy = 0; return; } G.wT += dt; if (G.wT > (G.scr ? 26 : 11)) { G.wT = 0; G.easy = 3; G.retry(Math.min(G.wS + 14, G.S.end - 30), 1); } }
  retry(s, fwd, still) {
    resetTrails(this);
    const G = this, S = G.S; G.fates.clean(1); G.away = null; G.grief = 0; const run = (s, L) => { for (let q = 0; q <= L; q += 4) if (!S.solid(s + q, 0)) return 0; return 1; }, back = (s, L, M) => { const a = s; while (s > 0 && (!run(s, L) || S.ob.some(o => o.s > s - 3 && o.s < s + L - 4))) { s -= 1; if (a - s > M) return -1; } return s; }; if (!fwd) { const q = back(s, 50, 170); s = q >= 0 ? q : back(s, 32, 1e4); } const p = G.pl; Object.assign(p, { s: Math.max(4, s), x: 0, h: 0, v: 18, vx: 0, vh: 0, on: true, coy: 0, duck: 0, inv: 1.5, glide: 0, slow: 0, dive: 0 }); G.kids.forEach(k => { k.st = k.gone ? 'lost' : 'on'; k.pose = null; k.a.play(S.clip || 'run', 0); k.a.pp = null; k.a.td = null; }); G.mum.pp = null; G.mum.td = null; G.mum.sc?.forEach(e => e.x = null); G.cam.init = 0; G.scr = null; G.vw = null; G.rev = 1; G.hunt.stop(); G.tsT = G.ts = 1; G.mode = 'play'; G.hold = 0; G.ex.clear(); G.gift.clear(); G.far = Math.max(G.far, p.s); if (S.leap) S.leap.done = p.s > S.leap.s ? 1 : 0; S.rearm(p.s); if (still) { S.sky && p.s > S.sky && (p.s = S.sky - 60); G.hud.kids(); return; } S.retry?.(p.s); G.hud.kids(); G.snd.slow(0); if (!G.scr) G.arrive(8, 1.0, 0); }
  fell() { const G = this; if (G.mode !== 'play') return; if (G.gift.globe) { G.gift.pop(); G.hits++; G.mode = 'lost'; G.sfx('fall', .8); G.veil(.06, .36, .7); G.after(.42, () => { let s = G.pl.s; for (let q = 0; q < 160 && (!G.S.solid(s, 0) || !G.S.solid(s - 3, 0)); q++) s += 1; if (!G.S.solid(s, 0)) s = G.check; G.retry(s + 2, 1); G.pl.inv = 2.6; }); return; } G.die('fall'); }
  finish() { const G = this; if (G.S.finale) { G.S.finale(G); return; } G.hunt.stop(); G.ex.clear(); G.kids.forEach(k => { if (k.st === 'loose') { k.st = 'back'; k.t = 0; } }); G.hud.kids(); G.map.leave(); }      // the rest of the way is on the map
  // round again: the same wood, another night, and all of it quicker
  nightfall() { const G = this; G.setNight(G.night + 1); if (G.hearts < 5) { G.hearts++; G.hud.hearts(); } G.after(.6, () => { G.hud.word('Night ' + G.night, 1.8); G.sfx('bell', .8); }); }
  // ---------------------------------------------------------------- putting everyone where they are
  mat(a, s, x, h, yaw, pitch, roll, k = 1, flat = 0) {
    const S = this.S, e = 1.0, tr = S.track; const t = tr.t(s), l = tr.l(s), u = tr.u(s); const sl = flat ? 0 : (S.top(s + e, x) - S.top(s - e, x)) / (2 * e), cr = flat ? 0 : (S.top(s, x + .7) - S.top(s, x - .7)) / 1.4; const f = t.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(l, Math.sin(yaw)); const n = u.clone().addScaledVector(t, -sl).addScaledVector(l, -cr * .75).normalize(); const L = new V3().crossVectors(n, f).normalize(); f.crossVectors(L, n); const M = new THREE.Matrix4().makeBasis(f, L, n); const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(roll, -pitch, 0, 'ZYX')); const piv = new THREE.Matrix4().makeTranslation(0, 0, .8), pi2 = new THREE.Matrix4().makeTranslation(0, 0, -.8); M.multiply(piv).multiply(R).multiply(pi2).scale(new V3(k, k, k)); const P = tr.w(s, x, S.top(s, x) + h); a.g.matrix.copy(M.premultiply(new THREE.Matrix4().makeTranslation(P.x, P.y, P.z))); a.g.matrixWorldNeedsUpdate = true; return P;
  }
  pose(dt) {
    const G = this, p = G.pl, S = G.S, m = G.mum, K = G.KM, wind = S.wind; let clip = 'run', ph = p.ph;
    p.ph += p.v * dt / 16; const fr = p.v / Math.max(1, p.V);
    if (G.rest) { clip = 'idle'; ph = G.t / 4; } else if (S.climb) { clip = 'climb'; ph = S.cph || 0; } else if (G.scr?.clip) { [clip, ph] = G.scr.clip(); } else if (p.glide) { clip = 'glide'; ph = G.t * .8; } else if (!p.on) { clip = 'air'; ph = clamp(.5 - .5 * p.vh / Math.max(8, p.v0 || JV)); } else if (p.duck > 0) { clip = 'slide'; ph = G.t * 1.5; } else if (p.skid > 0) { clip = 'skid'; ph = G.t * 1.3; } else if (S.slip && p.on) { clip = 'ice'; ph = G.t * 1.15; } else if (p.v < 3) { clip = 'idle'; ph = G.t / 4; }
    const fade = clip === 'run' ? .15 : clip === 'air' ? .08 : clip === 'slide' ? .09 : .16; const lean = clamp(-p.vx / 12, -1, 1); m.play(clip, fade); m.sample(K, clip, ph, 0, m.R, m.P); if (clip === 'glide' && p.glide) { const w = Math.abs(lean) * .9; if (w > .02) m.sample(K, lean > 0 ? 'glideR' : 'glideL', ph, 0, m.R, m.P, 1, w); } const low_ = clip === 'slide', skw = low_ ? clamp(Math.abs(lean) * 1.5) : clip === 'skid' ? clamp(Math.abs(lean) * 1.25) : 0, skc = (low_ ? 'slide' : 'skid') + ((Math.abs(lean) > .06 ? lean : (p.lastL || 1)) > 0 ? 'R' : 'L'); if (Math.abs(lean) > .06) p.lastL = lean; if (skw > .02) m.sample(K, skc, ph, 0, m.R, m.P, 1, skw); m.mix(dt);
    p.yaw = damp(p.yaw, G.rest ? 0 : Math.atan2(p.vx, Math.max(9, p.v)) * (S.slip ? 1.25 : .85), 10, dt); p.pit = damp(p.pit || 0, p.on ? 0 : p.glide ? -.10 : clamp(p.vh / 40, -.35, .3), 9, dt); p.rol = damp(p.rol || 0, p.on ? lean * .16 : lean * (p.glide ? .62 : .35), 9, dt); if (G.gift.flying && !G.scr) { p.pit = G.wing.pt; p.rol = G.wing.bk; } const low = p.duck > 0 && p.on && !p.glide; p.dn = damp(p.dn || 0, low ? 1 : 0, 16, dt); const sq = p.land > 0 ? Math.sin(p.land / .22 * Math.PI) * .16 * (p.sq || 0) : 0; let P;
    if (G.scr?.mat) P = G.scr.mat(m, dt); else if (S.mat) P = S.mat(m, dt); else P = G.mat(m, p.s, p.x, p.h - sq, p.yaw, p.pit, p.rol + (G.scr || !G.wing.rolling ? 0 : G.wing.roll - G.wing.bk), 1, p.h > 2 || p.on === false && p.h < -.2); if (G.sprung) { const o = G.sprung, u = smooth(0, .45, o.t += dt), q = new THREE.Quaternion().setFromRotationMatrix(m.g.matrix); if (u >= 1) G.sprung = null; else { P = o.p.clone().lerp(P, u); m.g.matrix.compose(P, o.q.clone().slerp(q, u), new V3(1, 1, 1)); m.g.matrixWorldNeedsUpdate = true; } } G.mp = P; m.g.matrixWorld.copy(m.g.matrix);
    const at = G.rest ? (G.eyeAt ||= G.watched()).lerp(G.watched(), 1 - Math.exp(-9 * G.rdt)) : (G.eyeAt = null), nod = (a, k) => { const [y, z] = a.toward(at), f = a.nd ||= [0, 0], w = 1 - Math.exp(-5 * G.rdt); f[0] += (clamp(y * k, -.42, .42) - f[0]) * w; f[1] += (clamp(z * k - .05, -.24, .20) - f[1]) * w; a.turn(a.k.ix.nek, f[0], f[1], 0, G.neckBones); };
    if (G.rest) nod(m, G.ptr ? .42 : .22); else m.turn(K.ix.nek, -p.vx * -.018, G.scr?.nod ? G.scr.nod() : G.mode === 'title' ? -.30 : 0, 0, G.neckBones); m.low = damp(m.low || 0, G.rest ? 0 : clip === 'slide' ? 1 : clip === 'ice' ? .75 : clip === 'run' || clip === 'skid' ? .62 : 0, clip === 'slide' ? 14 : 5, dt); m.lowS = damp(m.lowS || 0, (p.lastL || 1) > 0 ? 1 : -1, 3, dt); m.tail(Math.max(dt, .001), wind); m.upload(); const hot = G.kids.find(k => k.st === 'loose'); m.face(dt, G.scr?.gaze ? G.scr.gaze : G.rest ? at : hot ? hot.w : S.at(p.s + 14, p.x, 1.2), G.rest ? .45 : 0); m.ends(dt, wind.map((x, i) => x * .8 - (i < 2 ? [S.track.t(p.s).x, S.track.t(p.s).y][i] * p.v * .0 : 0)), G.t, clip === 'glide' ? 20 : 0); m.wing.forEach(w => w.visible = clip === 'glide' && m.fade > .3);
    for (const k of G.kids) {
      const a = k.a; k.t += k.st === 'back' ? Math.max(dt, G.rdt * .75) : dt; if (k.st === 'on' || k.st === 'back') { a.play(clip, fade); a.sample(K, clip, ph, a.who, a.R, a.P); if (clip === 'glide' && p.glide && Math.abs(lean) > .02) a.sample(K, lean > 0 ? 'glideR' : 'glideL', ph, a.who, a.R, a.P, 1, Math.abs(lean) * .9); if (skw > .02) a.sample(K, skc, ph, a.who, a.R, a.P, 1, skw); a.mix(dt); a.g.matrix.copy(m.g.matrix); if (k.st === 'back') { const u = clamp(k.t / .28), e = 1 - (1 - u) * (1 - u); const c = a.point(K.ix.che, 1, 0, 1); a.g.matrix.premultiply(new THREE.Matrix4().makeTranslation(...k.w.clone().sub(c).multiplyScalar(1 - e).toArray())); if (u >= 1) { k.st = 'on'; } } a.g.matrixWorldNeedsUpdate = true; a.show(true); }
      else if (k.st === 'loose') { const u = k.t / k.T, s = p.s + 1.0 + 5.2 * Math.sin(Math.min(1, u * 1.04) * Math.PI) * (1 - .25 * u) + (u > 1 ? -(u - 1) * 9 : 0), x = lerp(k.x0, k.x, smooth(0, .5, u)), base = G.scr?.leap ? p.h * .93 : S.solid(p.s, p.x) ? 0 : p.h * .6, h = base + 1.3 + 3.4 * Math.sin(Math.PI * Math.pow(clamp(u), .85)) - .8 * u - (u > 1 ? (u - 1) * 14 : 0); a.play('fall', .08); a.sample(G.KK, 'fall', k.t * .9, 0, a.R, a.P); a.mix(dt); G.mat(a, s, x, h, Math.PI * (.8 + .5 * u), .25 * Math.sin(k.t * 3), .3 * Math.sin(k.t * 2.3), .44, 1); k.w = new V3().setFromMatrixPosition(a.g.matrix).addScaledVector(up3, .4); const near = Math.abs(p.x - k.x) < 1.3; G.glow.add(k.w, 1.0 + .75 * clamp(1 - u), near ? [.10, .26, .13] : [.30, .15, .035]); if (!G.scr?.leap) G.glow.add(S.at(p.s + 3.6, k.x, .12), 1.0, near ? [.06, .2, .09] : [.21, .10, .025]); if (u > .52 && near && G.mode === 'play') G.caught(k); else if (u > 1.12) G.missed(k); }
      else if (k.st === 'lost') a.show(false); else if (k.pose) k.pose(dt, a, k);
      a.g.matrixWorld.copy(a.g.matrix); if (a.vis) { if (G.rest && k.st === 'on') nod(a, .55); a.tail(Math.max(dt, .001), wind); a.upload(); a.face(dt, k.look ? k.look() : k.st === 'loose' ? m.head() : G.rest ? at : null, G.rest ? .45 : 0); }
    }
    if (p.on && clip === 'run' && p.v > 8) { const n = Math.floor(p.ph * 4); if (n !== p.nf) { p.nf = n; if (!S.slip && S.dust !== false) for (const q of [-1, 1]) G.prints.add(S, p.s + (n % 2 ? 1.1 : -.5), p.x + q * (n % 2 ? .26 : .48), n % 2 ? .17 : .20, n % 2 ? .20 : .30, 0, p.yaw); G.feet(n % 2 ? 2 : 4, 1.6 + p.v * .05, .32 + .1 * (n % 2 ? 0 : 1)); G.sfx(S.stepS || 'step', .16 + .06 * (n % 2), .92 + .16 * Math.random()); } }
  }
  // one picture from the first step to the last. everything leans it, nothing cuts it
  // sliding or skidding, the picture swings out a little to the side she is going, leans with her, and comes back when she grips again
  drift(dt) {
    const G = this, p = G.pl, S = G.S, C = G.cam, on = G.mode === 'play' && !G.scr && p.on && p.v > 12, k = !on ? 0 : p.duck > 0 || p.skid > 0 ? 1 : .55 * clamp((Math.abs(p.vx) - 7) / 3.5); C.sk ??= 0; if (k > .2 && C.sk < .2) { const d = Math.abs(p.vx) > .8 ? Math.sign(p.vx) : (p.lastL || 1) > 0 ? -1 : 1; if (!C.sd || C.sk < .06) C.sd = d; } C.sd ||= 1; spr(C, 'sk', k, k > C.sk ? 7.5 : 3.6, dt);
    if (k < .3 || S.dust === false) return; const t = S.track.t(p.s), l = S.track.l(p.s), o = -C.sd; C.sp = (C.sp || 0) + dt * 46 * k;      // powder curling off the paws on the outside, and a few flakes of it hanging in the light
    while (C.sp > 1) { C.sp--; const r = Math.random(), w = S.at(p.s - .6 + r * 1.5, p.x + o * (.55 + .2 * r), .07), v = 3.2 + 3.4 * Math.random(); G.puffs.burst(w, 1, .5, .42 + .5 * r, .62, 0, [t.x * p.v * .42 + l.x * o * v, t.y * p.v * .42 + l.y * o * v, .7 + 1.3 * r], .20, .16); if (r < .42) G.puffs.burst(w, 1, .8, .035, .9, 1, [t.x * p.v * .55 + l.x * o * v * 1.3, t.y * p.v * .55 + l.y * o * v * 1.3, 2.4 + 3 * Math.random()], .9, .1); }
  }
  camera(dt) {
    const G = this, p = G.pl, S = G.S, C = G.cam, asp = G.gfx.cam.aspect, tall = asp < 1, tr = S.track; let P, T, f, roll = 0, k = 12; const V = G.vw; if (V && (V.t -= G.scr?.own && !V.own ? dt * 4 : dt) <= 0) G.vw = null; const v = G.vw;
    if (G.rest) G.face(dt); else { const w = v?.k || 2.9, big = Math.abs(C.az || 0) > 1.4 ? 2.5 : w; spr(C, 'az', v?.az || 0, v ? big : 4, dt); spr(C, 'db', v?.db || 0, w, dt); spr(C, 'dh', v?.dh || 0, w, dt); spr(C, 'df', v?.df || 0, w, dt); spr(C, 'tx', 0, 3, dt); spr(C, 'tz', v?.tz || 0, 3, dt); } spr(C, 'rl', v?.roll || 0, 4, dt);
    const lk = v?.look && v.look(); if (lk) { if (!C.lk || (C.lw || 0) < .02) C.lk = lk.clone(); else C.lk.lerp(lk, 1 - Math.exp(-9 * dt)); } spr(C, 'lw', lk ? v.lw : 0, v?.lk || 3.6, dt);
    if (p.on || p.h < 1.6 || G.scr || G.mode !== 'play') G.gift.hang = 0; const own = G.scr?.cam || S.cam, sc = G.scr?.cam || ((G.gift.flying || G.gift.hang) && G.mode === 'play' && !G.scr ? G.gift.cam ||= dt => G.wing.cam(dt, G.gift.e, { hard: 15, kx: .88 }) : null); if (sc !== C.src) { C.src = sc; C.kt = C.init ? 0 : 9; } C.kt = (C.kt ?? 9) + dt;
    if (sc) [P, T, f, k = 9, roll = 0] = sc(dt); else {
      const cw = S.cam ? S.cam(p, tall, dt) : null, fast = clamp((p.v - 24) / 16), low = p.duck > 0 && p.on ? 1 : p.skid > 0 ? .55 : 0; spr(C, 'low', low, 9, dt); spr(C, 'pun', G.punch ? 1 : 0, G.punch ? 15 : 5, dt); if (C.pun > .7) G.punch = 0; G.drift(dt); const sk = C.sk * C.sd, az = C.az + sk * (tall ? .17 : .25) * Math.max(0, Math.cos(C.az));
      const b0 = (tall ? 7.8 : 6.9) + .5 * fast - .5 * C.low - .6 * C.pun - .55 * C.sk + (cw?.b || 0), h = (tall ? 4.7 : 3.9) - .75 * C.low - .3 * C.pun - .30 * C.sk + C.dh; const b = Math.max(1.6, b0 + C.db), hh = Math.max(p.h, -3), up_ = hh * .62 + S.top(p.s, 0) * .8, ca = Math.cos(az), sa = Math.sin(az);
      P = tr.w(p.s - b * ca, p.x * lerp(1, S.cx ?? .78, Math.max(0, ca)) + b * sa + (cw?.x || 0), 0).addScaledVector(up3, h + up_ + (hh * .38) * (1 - Math.max(0, ca))); T = tr.w(p.s + 9, p.x * .86 + (cw?.tx || 0), 0).addScaledVector(up3, .5 + up_ - .2 * C.low);
      if (S.cage) { const c = S.cage(P, C, dt), z0 = tr.w(p.s, 0, 0).z; C.cz = c.z < 90 ? damp(Math.min(C.cz ?? 9, P.z - z0 + 1), c.z, 26, dt) : damp(C.cz ?? 9, 9, 5, dt); if (P.z - z0 > C.cz) P.z = z0 + C.cz; C.cxw = damp(C.cxw || 0, c.x === null ? 0 : 1, c.x === null ? 4 : 14, dt); if (c.x !== null) C.cxx = c.x; if (C.cxw > .01) { const l = tr.l(p.s - b), d = (C.cxx - p.x * (S.cx ?? .78)) * C.cxw; P.x += l.x * d; P.y += l.y * d; } C.cap = z0 + C.cz; C.lo = C.lo === undefined || c.lo > C.lo ? damp(Math.max(C.lo ?? -12, -12), c.lo, 24, dt) : damp(C.lo, Math.max(c.lo, -14), 5, dt); C.hi = C.hi === undefined || c.hi < C.hi ? damp(Math.min(C.hi ?? 12, 12), c.hi, 24, dt) : damp(C.hi, Math.min(c.hi, 14), 5, dt); C.lb = b; } else C.cap = 1e9;
      const hd = G.mum.head(), q = smooth(.10, 1.25, Math.abs(C.az)); if (q > 0) T.lerp(hd.clone().lerp(S.at(p.s, p.x, 1.15 + p.h), G.rest || C.az > 1.6 ? .55 : .3), q); if (C.tx) T.addScaledVector(tr.l(p.s), C.tx); if (C.tz) T.addScaledVector(up3, C.tz);
      f = (tall ? 74 : 61) + 7 * fast + 3 * C.low + 4 * C.pun + 2.5 * C.sk + C.df; roll = clamp(p.vx * .0066, -.10, .10) + sk * .050 + (cw?.roll || 0); k = 13; if (G.mode === 'lost' && p.h < -2 && C.init) { P = C.p.clone(); T = G.mp.clone(); k = 6; } }
    if (C.lw > .004 && C.lk) {      // a look at something far off, as long as she stays well inside the picture
      T.lerp(C.lk, C.lw); const L = T.distanceTo(P), d = T.clone().sub(P).normalize(), m = S.at(p.s, p.x, p.h + 1).sub(P).normalize(), vf = f * .00873, hf = Math.atan(Math.tan(vf) * asp), y0 = Math.atan2(m.y, m.x), z0 = Math.asin(m.z), dy = Math.atan2(d.y, d.x) - y0, ya = Math.atan2(Math.sin(dy), Math.cos(dy)), pi = Math.asin(d.z) - z0, e = Math.hypot(ya / (.56 * hf), pi / (.72 * vf));
      if (e > 1) { const y = y0 + ya / e, z = z0 + pi / e; T = new V3(Math.cos(y) * Math.cos(z), Math.sin(y) * Math.cos(z), Math.sin(z)).multiplyScalar(L).add(P); } }
    roll += C.rl;
    if (G.scr?.cam && tall) {      // upright phones: a wider lens, turned a little to keep her in the picture
      const hd = G.mum.head(), d = T.clone().sub(P), L = d.length(), m = hd.sub(P), t0 = Math.tan(f * .00873); d.normalize(); m.normalize(); const c = d.dot(m), w = t0 * 1.9; if (c > .2 && Math.sqrt(1 - c * c) / c < w) T = P.clone().addScaledVector(d.lerp(m, .62).normalize(), L); f = 2 * Math.atan(Math.min(.98, t0 * clamp(.80 / asp, 1, 1.75))) * 57.296; }
    const z = C.init ? 1 - Math.exp(-lerp(2.2, k, smooth(0, .75, C.kt)) * dt) : 1; const run = p.on && p.v > 10 && G.mode === 'play' && !G.scr; C.bob = damp(C.bob || 0, run ? 1 : 0, 6, dt); const bb = Math.sin(p.ph * 12.566) * .030 * C.bob; const mv = G.mp && C.mp && C.init ? G.mp.clone().sub(C.mp) : new V3(); C.p.add(mv); C.t.add(mv); C.mp = G.mp?.clone(); C.p.lerp(P, z); C.t.lerp(T, z); C.f = lerp(C.f, f, z); C.roll = lerp(C.roll, roll, z); C.init = 1;
    if (G.gift.t.cane > 0) G.shk = Math.max(G.shk, .035); G.shk = damp(G.shk, 0, 5.5, dt); const c = G.gfx.cam, n = (a, b) => W.vn(G.rt * a, b) * G.shk; c.position.copy(C.p).add(new V3(n(9, 1), n(9, 5), n(9, 9) + bb)); if (S.cage && !G.scr && !G.rest && C.lb) { if (c.position.z > C.cap) c.position.z = C.cap; const o = tr.w(Math.max(0, p.s - C.lb), 0, 0), l = tr.l(Math.max(0, p.s - C.lb)), e = c.position.clone().sub(o).dot(l), g = clamp(e, Math.min(C.lo, C.hi), Math.max(C.lo, C.hi)); if (g !== e) { c.position.addScaledVector(l, g - e); } } c.fov = C.f; c.up.set(0, 0, 1); c.lookAt(C.t.x + n(8, 20) * .8, C.t.y + n(8, 25) * .8, C.t.z + n(8, 30) * .8); c.rotateZ(C.roll + n(6, 40) * .05); c.updateProjectionMatrix(); const vv = C.last ? c.position.clone().sub(C.last).multiplyScalar(1 / Math.max(dt, 1e-3)) : new V3(); if (vv.length() > 90) vv.set(0, 0, 0); C.last = c.position.clone(); C.v = vv;
  }
  frame(rdt) {
    const G = this, fx = G.gfx.fx; let S = G.S; if (!S) return; G.rt = (G.rt || 0) + rdt; G.rdt = rdt; G.ts = damp(G.ts, G.tsT, G.tsT < G.ts ? 12 : 6, rdt); const dt = rdt * G.ts; let p = G.pl; G.t += dt; U.uTime.value = G.t; if (G.q2) { G.q2 = G.q2.filter(q => { q[0] -= rdt; if (q[0] <= 0) { q[1](); return false; } return true; }); }
    G.glow.begin(); if (G.mode === 'play' || G.mode === 'lost' || G.fates.f) { if (G.mode === 'play') { G.lvT += rdt; G.watch(rdt); } const n = Math.max(1, Math.ceil(dt / .012)); for (let i = 0; i < n && G.S === S; i++) G.step(dt / n); } G.map.step(rdt); if (G.S !== S) { S = G.S; p = G.pl; }
    { const q = G.pl.s; if (G.mode === 'play' && q > G.far) { if (q - G.far < 12) G.dist += (q - G.far) * .5; G.far = q; } }
    { const u = G.snow.u, h = G.mp || G.cam.t; u.uAl.value = (S.snowK ?? 1) * .8 * (G.storm ? 1.25 : 1); U.uHer.value.set(h.x, h.y, h.z + .9, G.rest || G.scr?.solid || G.solid || 0 ? 0 : 1); }
    S.update(dt); G.pose(dt); G.scr?.late?.(dt); G.hunt.step(dt); G.fates.tick(dt); G.ex.step(dt); G.gift.step(dt); G.camera(rdt); { const m = G.mz ||= { k: 0, n: 0, w: 1, on: 0 }, f = G.ft; if (!m.on) m.k = Math.max(0, m.k - rdt * 1.6); m.on = 0; let k = m.k, n = m.n, w = m.w; if (f) { f.t += rdt; const q = f.t < 0 ? 0 : f.t < f.a ? smooth(0, f.a, f.t) : 1 - smooth(0, f.b, f.t - f.a), e = smooth(f.a, f.a + f.b, f.t); if (q > k) { k = q; n = lerp(.2, 20, e); w = lerp(2, 120, e); } if (f.t > f.a + f.b) G.ft = null; } U.uMist.value.set(k, n, w); } G.items(dt); G.glow.end(); G.puffs.step(dt); G.snow.step(dt, S.wind.map((w, i) => w * (G.wk2 || 1) + (i === 2 ? G.gust || 0 : 0)), G.cam.v || new V3());
    for (let i = 0; i < U.uLP.value.length; i++) {
      const l = S.lights[i] || G.trailLights[i - S.lights.length];
      if (l) {
        U.uLP.value[i].set(l.p.x, l.p.y, l.p.z, l.r);
        U.uLC.value[i].set(...l.c);
      } else U.uLP.value[i].set(0, 0, -9999, 1);
    }
    U.uBlob.value.set(G.mp.x, G.mp.y, G.mp.z - Math.max(0, p.h), 1.25 + p.h * .3);
    fx.speed = damp(fx.speed, (clamp((p.v - 24) / 26) + .12 * (G.cam.sk || 0)) * (p.glide ? 1.4 : 1) * (G.rest ? 0 : 1), 3, rdt); fx.hurt = damp(fx.hurt, 0, 2.6, rdt); fx.slow = damp(fx.slow, clamp((.85 - G.tsT) * 1.6), 6, rdt); fx.bars = 0; fx.flash = damp(fx.flash, 0, 6, rdt); fx.vig = 1; fx.beams = (S.beams ?? 1) * .55 * (1 - .85 * U.uMist.value.x); fx.expo = S.expo ?? 1.04; fx.fade = Math.min(G.lit, fx.fade + rdt * 1.2);
    G.snd.step(rdt, G); G.hud.step(rdt); G.gfx.render(S.focus?.(p) || S.at(p.s + 5, p.x * .5, 0), S.shSize || 17);
  }
  items(dt) {
    const big = this.air, G = this, S = G.S, p = G.pl, M = new THREE.Matrix4();
    const lights = G.trailLights ||= [];
    lights.length = 0;
    celebrateTrail(G);
    let n = 0;
    for (const a of S.pick) {
      const d = a.s - p.s;
      if (a.got || (G.scr && d < 9) || d < -6 || d > 85 || n >= 200) continue;
      const k = (a.gold ? 1.45 : 1) * (big ? 1.6 : 1) * smooth(-5.4, -1.4, d);
      if (k < .02) continue;
      const w = S.at(a.s, a.x, a.h + .1 * Math.sin(G.t * 3 + a.ph), a.point ||= new V3());
      M.makeRotationZ(G.t * 2.4 + a.ph);
      M.scale(new V3(k, k, k));
      M.setPosition(w);
      G.ac.setMatrixAt(n++, M);
      if (d >= 70) continue;
      const f = a.gold ? smooth(-1, 5, d) : smooth(-.5, 4, d);
      if (f > .01) G.glow.add(w, a.gold ? 1.35 : .85, a.gold ? [.70 * f, .38 * f, .08 * f] : [.55 * f, .27 * f, .05 * f]);
      if (G.mode === 'play') lightTrail(G, a, w, lights);
    }
    G.ac.count = n;
    G.ac.instanceMatrix.needsUpdate = true;
  }
}
