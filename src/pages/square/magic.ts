import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { haze } from './light';
import { dealing, floating, LONG, pulling, rising } from './routines';

/** What is going on, in seconds since it began; null while it is not. */
export type Tricks = { cards: number | null; orb: number | null; doves: number | null; tap: number | null; silks: number | null; fire: number | null; stars: number | null; lift: number | null };
type Three = [x: number, y: number, z: number];
/** From where the magician stands to where that is in the square. */
export type Place = (at: Three) => T.Vector3;
/** Seconds the cards and the light are up, and how long the doves take to be gone. */
export const DEAL = LONG.cards * 2, GLOW = LONG.orb * 2, FLIGHT = 7;
const CARDS = 16, DOVES = 5, COINS = 48, MOTES = 260, FLY = 0.85;

const any = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const rise = T.MathUtils.smoothstep;

/** Everything that comes out of thin air: cards, a light, doves, smoke and the coins people throw. Each visitor's own device works it out from the time. */
export function magic(time: { value: number }, high: { value: number }) {
  const group = new T.Group(), spot = new T.Object3D(), hidden = new T.Matrix4().makeScale(0, 0, 0);
  const deck = new T.InstancedMesh(new T.PlaneGeometry(0.063, 0.088), new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vAt, vN; varying float vWhich; void main() { vUv = uv; vWhich = float(gl_InstanceID); vec4 at = instanceMatrix * vec4(position, 1.); vAt = at.xyz; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vAt, vN; varying float vWhich; ${haze}
      void main() {
        vec2 q = vUv - .5; float edge = step(max(abs(q.x), abs(q.y)), .44); vec3 red = vec3(.62, .02, .04), c;
        if (gl_FrontFacing) { vec2 p = vec2(abs(q.x), q.y) * vec2(1., 1.4); float heart = step(length(p - vec2(.11, .07)), .13) + step(abs(p.x) + abs(p.y + .06), .22) * step(p.y, .07); c = mix(vec3(.9), mod(vWhich, 2.) < .5 ? red : vec3(.02), min(heart, 1.)); }
        else c = mix(vec3(.9), red * (.6 + .5 * step(.5, fract((q.x + q.y) * 9.)) * step(.5, fract((q.x - q.y) * 9.))), edge);
        gl_FragColor = vec4(hazy(c * (.55 + .4 * abs(dot(normalize(vN), normalize(cameraPosition - vAt)))), vAt), 1.);
      }`,
  }), CARDS);
  // A dove: one smooth body from beak to tail, and wings of soft feathers that bend at the wrist as they beat.
  const shell = new T.LatheGeometry([[0, 0.165], [0.006, 0.152], [0.012, 0.144], [0.028, 0.13], [0.031, 0.112], [0.028, 0.092], [0.037, 0.068], [0.048, 0.03], [0.048, -0.01], [0.038, -0.055], [0.022, -0.095], [0.01, -0.13]].map(([r, y]) => new T.Vector2(r, y)).reverse(), 12).rotateX(Math.PI / 2), back = shell.attributes.position;
  for (let i = 0; i < back.count; i++) back.setY(i, back.getY(i) * 0.95 + 0.03 * rise(back.getZ(i), 0.03, 0.11)); shell.computeVertexNormals();
  /** kind: 0 the body, 1 a wing, 2 the tail. The corners of a wing say how far out and how far back they are, and the shader does the rest. */
  const part = (shape: T.BufferGeometry, kind: number) => { shape.setAttribute('kind', new T.Float32BufferAttribute(new Array(shape.attributes.position.count).fill(kind), 1)); return shape; };
  const wing = (side: number) => { const shape = new T.PlaneGeometry(1, 1, 12, 5).translate(0.5, 0, 0), at = shape.attributes.position; for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i), side, at.getY(i) + 0.5); return shape; };
  const tail = new T.PlaneGeometry(1, 0.15, 8, 3).rotateX(-Math.PI / 2), fan = tail.attributes.position; for (let i = 0; i < fan.count; i++) { const far = 0.5 - fan.getZ(i) / 0.15, a = fan.getX(i) * 0.95, r = 0.02 + 0.125 * far; fan.setXYZ(i, Math.sin(a) * r, 0.004 - 0.12 * Math.abs(a) * r, -0.085 - Math.cos(a) * r); } tail.computeVertexNormals();
  const doves = new T.InstancedMesh(mergeGeometries([part(shell, 0), part(tail, 2), part(wing(1), 1), part(wing(-1), 1)]), new T.ShaderMaterial({
    uniforms: { time }, side: T.DoubleSide,
    vertexShader: `uniform float time; attribute float kind; varying vec3 vAt, vN; varying vec2 vOn; varying float vKind;
      // Along the arm to the wrist, then on to the tips, which lag behind.
      vec3 wing(float out_, float back, float side) {
        float beat = time * 27. + float(gl_InstanceID) * 2.1, arm = .15 + .8 * sin(beat), tip = arm + .75 * sin(beat - 1.1) - .1, a = min(out_, .42) * .33, b = max(out_ - .42, 0.) * .33;
        vec2 to = vec2(.018, .018) + a * vec2(cos(arm), sin(arm)) + b * vec2(cos(tip), sin(tip));
        float front = .055 + .05 * sin(min(out_ / .42, 1.) * 1.57) - .15 * pow(max(out_ - .42, 0.) / .58, 1.7), chord = .115 * (1. - .25 * out_) * sqrt(max(1. - pow(out_, 5.), 0.));
        return vec3(to.x * side, to.y + .016 * sin(back * 3.14), front - chord * back);
      }
      void main() {
        vec3 p = position, n = normal; vKind = kind; vOn = uv;
        if (kind > .5 && kind < 1.5) { float o = abs(p.x), s = p.y, b = 1. - p.z; vec3 q = wing(o, b, s); n = normalize(cross(wing(min(o + .04, 1.), b, 1.) - wing(max(o - .04, 0.), b, 1.), wing(o, b - .1, 1.) - wing(o, b + .1, 1.))); n.x *= s; n = -n; p = q; vOn = vec2(o, b); }
        vec4 at = instanceMatrix * vec4(p, 1.); vAt = at.xyz; vN = mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `varying vec3 vAt, vN; varying vec2 vOn; varying float vKind; ${haze}
      void main() {
        float shade = 1.;
        if (vKind > .5) {
          // Single feathers: round at the end, a fine line between them, and light shining through where they are thin.
          float lines = vKind > 1.5 ? vOn.x * 8. : vOn.x * 15., f = abs(fract(lines) - .5) * 2., end = vKind > 1.5 ? 1. - vOn.y : vOn.y; if (end > 1. - .13 * f * f) discard;
          shade = (.9 + .1 * smoothstep(1., .75, f)) * mix(1., .9 + .1 * smoothstep(.0, .08, abs(end - .42)), step(vKind, 1.5));
        }
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); if (dot(n, v) < 0.) n = -n; float through = vKind > .5 ? .16 : 0.;
        vec3 light = vec3(.66, .64, .74) * (.62 + .38 * n.y) + vec3(.34, .24, .14) * max(n.z * .7 + n.x * .3, 0.) + through;
        gl_FragColor = vec4(hazy(vec3(1., .985, .97) * light * shade, vAt), 1.);
      }`,
  }), DOVES);
  // Light and smoke: a dot each, written anew with every picture. The colour is already times how solid it is, so one draw does both.
  const at = new Float32Array(MOTES * 3), tint = new Float32Array(MOTES * 4), size = new Float32Array(MOTES), dots = new T.BufferGeometry(); let used = 0;
  for (const [name, data, each] of [['position', at, 3], ['tint', tint, 4], ['size', size, 1]] as const) dots.setAttribute(name, new T.BufferAttribute(data, each).setUsage(T.DynamicDrawUsage));
  const motes = new T.Points(dots, new T.ShaderMaterial({
    uniforms: { high }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform float high; attribute vec4 tint; attribute float size; varying vec4 c; void main() { vec4 q = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = min(high * size * projectionMatrix[1][1] * .5 / max(-q.z, .3), 700.); c = tint * smoothstep(.4, 1.4, -q.z); }',
    fragmentShader: 'varying vec4 c; void main() { float d = 1. - length(gl_PointCoord - .5) * 2.; if (d < 0.) discard; gl_FragColor = c * (c.a > .001 ? d * (2. - d) * d : d * d * d + .6 * smoothstep(.7, 1., d)); }',
  })); motes.renderOrder = 9;
  // Coins, for whoever tips: thin and golden, spinning end over end so that they catch the light.
  const purse = new T.InstancedMesh(new T.CylinderGeometry(0.045, 0.045, 0.01, 18), new T.ShaderMaterial({
    vertexShader: 'varying vec3 vN, vAt, vOn; void main() { vOn = position; vec4 at = instanceMatrix * vec4(position, 1.); vAt = at.xyz; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: `varying vec3 vN, vAt, vOn; ${haze}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); float rim = smoothstep(.033, .036, length(vOn.xz)), glint = pow(max(dot(reflect(-v, n), normalize(vec3(.3, .8, .5))), 0.), 14.);
        gl_FragColor = vec4(hazy(vec3(1., .66, .16) * (.55 + .45 * abs(n.y) + .25 * rim) + vec3(1.6, 1.25, .6) * glint, vAt), 1.);
      }`,
  }), COINS);
  // Silk: one long band that falls from hand to hand, and a colour for every pull.
  const LINKS = 48, band = new T.PlaneGeometry(1, 1, LINKS, 1), cloth = new T.Mesh(band, new T.ShaderMaterial({
    uniforms: { time }, side: T.DoubleSide,
    vertexShader: 'attribute float along; varying float vAlong, vSide; varying vec3 vAt; void main() { vAlong = along; vSide = uv.y; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying float vAlong, vSide; varying vec3 vAt; ${haze}
      void main() {
        float k = mod(floor(vAlong / .55), 5.); vec3 c = k < 1. ? vec3(.85, .03, .07) : k < 2. ? vec3(.95, .55, .04) : k < 3. ? vec3(.05, .5, .2) : k < 4. ? vec3(.04, .2, .8) : vec3(.5, .06, .6);
        float fold = .62 + .38 * sin(vSide * 9. + vAlong * 7.), knot = smoothstep(0., .035, abs(fract(vAlong / .55 + .5) - .5) * .55);
        gl_FragColor = vec4(hazy(c * (.35 + .75 * fold) * (.55 + .45 * knot), vAt), 1.);
      }`,
  })); band.setAttribute('along', new T.BufferAttribute(new Float32Array((LINKS + 1) * 2), 1));
  for (const mesh of [deck, cloth, doves, purse, motes]) { mesh.frustumCulled = false; mesh.visible = false; group.add(mesh); }
  const mote = (p: Three | T.Vector3, wide: number, r: number, g: number, b: number, a = 0) => { if (used >= MOTES) return; const [x, y, z] = p instanceof T.Vector3 ? [p.x, p.y, p.z] : p; at.set([x, y, z], used * 3); tint.set([r, g, b, a], used * 4); size[used++] = wide; };

  const puffs: { x: number; y: number; z: number; at: number }[] = [], tossed: { from: Three; to: Three; at: number; many: number }[] = [];
  return {
    group,
    /** Smoke, in which somebody comes or goes. */
    puff(x: number, y: number, z: number, at: number) { if (puffs.length > 3) puffs.shift(); puffs.push({ x, y, z, at }); },
    /** Coins from a hand into a hat. */
    toss(from: Three, to: Three, at: number, many: number) { if (tossed.length > 5) tossed.shift(); tossed.push({ from, to, at, many: Math.min(many, COINS) }); },
    step(now: number, tricks: Tricks, place: Place, table: Three, turn: number, more?: (light: (p: T.Vector3 | Three, wide: number, r: number, g: number, b: number, a?: number) => void) => void) {
      used = 0; const { cards, doves: up, tap, silks, stars, lift } = tricks, hot = tricks.fire !== null, orb = tricks.orb ?? tricks.fire;
      deck.visible = cards !== null; if (cards !== null) {
        // From the right hand to the left, one after the other, in a high arc. They come out of one hand and end in the other.
        const [r, l] = dealing(cards);
        for (let i = 0; i < CARDS; i++) {
          const k = (cards * 0.95 + i / CARDS) % 1, begun = cards - k / 0.95; if (begun < 0.25 || begun + 1 / 0.95 > DEAL - 0.1) { deck.setMatrixAt(i, hidden); continue; }
          spot.position.copy(place([T.MathUtils.lerp(r[0] + 0.05, l[0] - 0.05, k), T.MathUtils.lerp(r[1], l[1], k) + Math.sin(k * Math.PI) * 0.2 + 0.04, T.MathUtils.lerp(r[2], l[2], k) + 0.06])); spot.rotation.set(0.25 + Math.sin(k * 6) * 0.3, turn, -k * 9.4, 'YXZ'); spot.rotateY(Math.sin(k * 9 + i) * 0.7); spot.scale.setScalar(1.25); spot.updateMatrix(); deck.setMatrixAt(i, spot.matrix);
        }
        deck.instanceMatrix.needsUpdate = true;
      }
      cloth.visible = silks !== null; if (silks !== null) {
        // From the closed hand over to the one that pulls, and down from there. It gets longer with every pull.
        const [fist, pull] = pulling(Math.min(silks, LONG.silks * 4 - 0.01)), each = LONG.silks / 2, many = Math.floor(silks / each), part = Math.min(1, (silks % each) / each / 0.62), spread = Math.hypot(pull[0] - fist[0], pull[1] - fist[1]), fed = Math.min(silks / each, 8) * 0.8, hang = Math.min(1.15, Math.max(0.04, (many + part) * 0.24)), gone = rise(silks, LONG.silks * 4 - 0.1, LONG.silks * 4 + 0.5), at = band.attributes.position as T.BufferAttribute, along = band.attributes.along as T.BufferAttribute;
        for (let i = 0; i <= LINKS; i++) {
          const far = i / LINKS * (spread + hang), over = Math.min(1, far / spread), down = Math.max(0, far - spread), wide = 0.055 * Math.min(1, 0.25 + Math.abs(over - 0.5) * 0.4 + over) * (1 - gone) * (1 + down * 0.7), wave = Math.sin(far * 9 - silks * 5) * 0.03 * (down + 0.25 * Math.sin(over * Math.PI));
          const x = T.MathUtils.lerp(fist[0], pull[0], over) + wave, y = T.MathUtils.lerp(fist[1], pull[1], over) - Math.sin(over * Math.PI) * 0.1 * (1 - spread) - down, z = T.MathUtils.lerp(fist[2], pull[2], over) + 0.05 + Math.cos(far * 8 - silks * 4) * 0.03 * down;
          for (const side of [0, 1]) { const o = side * (LINKS + 1) + i, sign = side ? -1 : 1, tilt = down > 0 ? 1 : 0.15, p = place([x + sign * wide * tilt, y + sign * wide * (1 - tilt), z + sign * wide * 0.4 * Math.sin(far * 5)]); at.setXYZ(o, p.x, p.y, p.z); along.setX(o, fed - far + 20); }
        }
        at.needsUpdate = along.needsUpdate = true;
      }
      if (stars !== null) for (let i = 0; i < 90; i++) {
        // A fountain of stars out of the hat.
        const life = (stars - any(i) * 4) / 1.9; if (life <= 0 || life >= 1) continue;
        const a = i * 2.4, far = (0.2 + any(i + 1) * 0.75) * life, [r, g, b] = [[3, 1.8, 0.5], [0.5, 1.4, 3], [2.8, 0.5, 1.6], [0.7, 2.6, 1]][i % 4], wink = (1 - life) * (0.6 + 0.4 * Math.sin(stars * 30 + i * 3));
        mote(place([table[0] + Math.sin(a) * far, table[1] + 0.1 + (2.9 + any(i + 2)) * life - 2.9 * life * life, table[2] + Math.cos(a) * far]), 0.09 + 0.08 * any(i + 3), r * wink, g * wink, b * wink);
      }
      if (lift !== null && rising(lift) > 0.05) for (let i = 0; i < 44; i++) { const life = (lift * (0.7 + any(i) * 0.5) + any(i + 9)) % 1, a = i * 2.4 + lift * 1.3, high = rising(lift), far = 0.18 + 0.34 * any(i + 2) + life * 0.15; mote(place([Math.cos(a) * far, high * (1 - life), Math.sin(a) * far]), 0.07 * (1 - life) + 0.01, 1.3 * (1 - life), 1.1 * (1 - life), 3 * (1 - life)); }
      if (orb !== null) {
        const strong = rise(orb, 0.4, 1.6) * (1 - rise(orb, GLOW - 1.2, GLOW - 0.2)), middle = floating(orb), beat = 1 + 0.12 * Math.sin(orb * 7) + 0.08 * Math.sin(orb * 17), hue = 0.5 + 0.5 * Math.sin(orb * 0.7);
        // The same light, blue or on fire.
        const shine = (p: T.Vector3, wide: number, r: number, g: number, b: number) => hot ? mote(p, wide, b, g * 0.72, r * 0.35) : mote(p, wide, r, g, b);
        const p = place(middle); shine(p, 1.5 * strong, 0.07 * strong, (0.12 + 0.05 * hue) * strong, 0.32 * strong); shine(p, 0.52 * beat * strong, 0.6 * strong, 1.3 * strong, 2.5 * strong); shine(p, 0.2 * beat * strong, 2.6 * strong, 2.8 * strong, 3 * strong);
        for (let i = 0; i < 26; i++) { const life = (orb * (0.5 + any(i) * 0.4) + any(i + 9)) % 1, a = i * 2.4 + orb * (1.6 + any(i + 3)), far = (0.1 + life * 0.2) * (hot ? 1 - life * 0.6 : 1), up_ = (any(i + 5) - 0.4) * 0.34 * life; shine(place([middle[0] + Math.cos(a) * far, middle[1] + up_ + (hot ? life * 0.4 : 0) + Math.sin(a * 1.7) * 0.05, middle[2] + Math.sin(a) * far]), 0.045 * (1 - life) * strong + 0.006, 1.1 * strong, (1.5 + hue) * strong, 3 * strong); }
      }
      if (tap !== null && tap < 2.6) for (let i = 0; i < 22; i++) { const life = (tap - 0.55 - any(i) * 0.9) / 1.1; if (life > 0 && life < 1) mote(place([table[0] + (any(i + 2) - 0.5) * 0.3 * (1 + life), table[1] + life * (0.25 + any(i + 4) * 0.5), table[2] + (any(i + 6) - 0.5) * 0.3 * (1 + life)]), 0.05 * (1 - life), 3, 2 - life, 0.6); }
      doves.visible = up !== null && up >= 0 && up < FLIGHT; if (doves.visible) {
        for (let i = 0; i < DOVES; i++) {
          const t = up! - i * 0.22; if (t < 0) { doves.setMatrixAt(i, hidden); continue; }
          // Straight up out of the hat, round over the heads, and away.
          const path = (s: number): Three => { const go = s * FLY, a = i * 1.9 + s * (0.9 + any(i) * 0.4) * (i % 2 ? -1 : 1), far = 0.7 * go * go / (1 + go * 0.25); return [table[0] + Math.sin(a) * far, table[1] + 0.1 + 1.6 * go + 0.28 * go * go, table[2] + Math.cos(a) * far + go * 0.5]; };
          spot.position.copy(place(path(t))); spot.lookAt(place(path(t + 0.1))); spot.rotateX(0.35); spot.scale.setScalar(1.05 * rise(t, 0, 0.35) * (1 - rise(t, FLIGHT - 2, FLIGHT - 1.1))); spot.updateMatrix(); doves.setMatrixAt(i, spot.matrix);
          if (t < 1.4) mote(spot.position, 0.05, 2, 1.7, 1.2);
        }
        doves.instanceMatrix.needsUpdate = true;
      }
      for (const { x, y, z, at: from } of puffs) {
        const t = now - from; if (t < 0 || t > 2.6) continue;
        const flash = Math.max(0, 1 - t / 0.22); if (flash) mote([x, y + 1, z], 3.4, 2.2 * flash, 1.8 * flash, 2.6 * flash);
        for (let i = 0; i < 30; i++) { const a = i * 2.4, up_ = any(i + 1), out = 1 - Math.exp(-t * 3.4), fade = Math.min(1, t * 14) * (1 - rise(t, 0.35 + any(i) * 0.6, 1.7 + any(i) * 0.9)) * 0.78, shade = 0.17 + 0.13 * up_; mote([x + Math.sin(a) * out * (0.25 + any(i + 2) * 0.6), y + 0.15 + up_ * 1.75 + t * 0.32, z + Math.cos(a) * out * (0.25 + any(i + 4) * 0.6)], 0.45 + 0.75 * out, shade * 1.1 * fade, shade * 0.86 * fade, shade * 1.35 * fade, fade); }
        for (let i = 0; i < 16; i++) { const life = t / (0.7 + any(i + 20)); if (life < 1) mote([x + (any(i + 30) - 0.5) * 2.6 * life, y + 0.7 + any(i + 40) * 1.6 * life + 0.4, z + (any(i + 50) - 0.5) * 2.6 * life], 0.055 * (1 - life), 3, 1.9, 0.5); }
      }
      more?.(mote); let coins = 0;
      for (const { from, to, at: begun, many } of tossed) for (let i = 0; i < many; i++) {
        const t = (now - begun - i * Math.min(0.11, 1.9 / many)) / 0.85; if (t < 0 || t > 1.9) continue;
        if (t < 1) { if (coins >= COINS) continue; const wink = 0.55 + 0.45 * Math.sin(t * 40 + i * 2); spot.position.set(T.MathUtils.lerp(from[0], to[0], t) + (any(i) - 0.5) * 0.1, T.MathUtils.lerp(from[1], to[1], t) + Math.sin(t * Math.PI) * (0.75 + any(i + 1) * 0.3), T.MathUtils.lerp(from[2], to[2], t) + (any(i + 2) - 0.5) * 0.1); spot.rotation.set(t * 15 + i, i * 2.4, 0, 'YXZ'); spot.scale.setScalar(1); spot.updateMatrix(); purse.setMatrixAt(coins++, spot.matrix); mote(spot.position, 0.11, 0.9 * wink, 0.55 * wink, 0.1 * wink); }
        else { const life = (t - 1) / 0.9; for (let k = 0; k < 3; k++) mote([to[0] + (any(i * 3 + k) - 0.5) * 0.5 * life, to[1] + 0.08 + life * (0.2 + any(i + k * 7) * 0.45), to[2] + (any(i * 5 + k) - 0.5) * 0.5 * life], 0.05 * (1 - life), 2.6, 1.6, 0.4); }
      }
      purse.visible = coins > 0; purse.count = coins; if (coins) purse.instanceMatrix.needsUpdate = true;
      motes.visible = used > 0; dots.setDrawRange(0, used); if (used) for (const name of ['position', 'tint', 'size']) { const data = dots.attributes[name] as T.BufferAttribute; data.clearUpdateRanges(); data.addUpdateRange(0, used * data.itemSize); data.needsUpdate = true; }
    },
  };
}
