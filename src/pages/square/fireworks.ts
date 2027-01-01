import * as T from 'three';
import type { Lights } from './light';
import { dawn } from './dawn';
import { near, since, TOAST } from './newyear';

const COLORS = ['#58d8ff', '#ffab5e', '#63f0ae', '#b796ff', '#ff86b4', '#ffd36b', '#ff5a4a'].map(color => new T.Color(color)), GOLD = new T.Color('#ffb84d'), RISE = 1.5;
/** Where a shell opens, whether it crackles, and how many seconds from now, and how loud. */
export type Bang = (at: T.Vector4, crackles: boolean, after: number, loud: number) => void;
/** Seconds of show at the turn of the hour, and at every other quarter. */
const LONG = 60, SHORT = 20, QUARTER = 900_000;
/** How loud the shells are that keep going until the sun comes up, beside the radio and the busker, and how much they light the square. */
const HUSH = 0.25, DIM = 0.12;

/**
 * Fireworks behind the town hall. They go by the clock, so everyone in the
 * square looks up at the same one without a word from the server, and a few go
 * up whenever somebody starts to speak. Every spark finds its own way from the
 * time alone, and each shell lights the square for a moment.
 */
export function fireworks(time: { value: number }, high: { value: number }, light: Lights, { fine, hall, now = 0 }: { fine: boolean; hall: number; now?: number }) {
  // New Year fills the sky, so there is room for more.
  const many = Math.ceil((fine ? 14 : 9) * (near(now) ? 2.5 : 1)), GAP = 0.62, RUSH = fine ? 0.4 : 0.55, each = fine ? 170 : 110, count = many * each * 4, ways = new Float32Array(count * 3), sparks = new Float32Array(count * 4), index: number[] = []; let at = 0;
  for (let k = 0; k < many; k++) for (let i = 0; i < each; i++) {
    const y = 1 - (i + 0.5) / each * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, seed = Math.random(); index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
    for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { ways.set([Math.cos(a) * r, y, Math.sin(a) * r], at * 3); sparks.set([k, end, seed, side], at * 4); at++; }
  }
  const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.BufferAttribute(ways, 3)); shape.setAttribute('spark', new T.BufferAttribute(sparks, 4)); shape.setIndex(index);
  const shells = Array.from({ length: many }, () => new T.Vector4(0, 0, 0, -99)), looks = shells.map(() => new T.Vector4()), ends = shells.map(() => new T.Color());
  const points = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { time, high, shells: { value: shells }, looks: { value: looks }, ends: { value: ends } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `uniform float time, high; uniform vec4 shells[${many}], looks[${many}]; uniform vec3 ends[${many}]; attribute vec4 spark; varying vec3 c; varying vec2 u;
      vec4 shell, look; vec3 way; float big; bool willow, roof;
      /** Where a spark is so long after its shell burst: fast at first, then the air holds it and it falls. */
      vec3 flown(float a) { return shell.xyz + way * big * (1. - exp(-a * (willow ? 1.5 : 2.6))) - vec3(0., a * .4 + a * a * (willow ? 1.15 : .75), 0.); }
      vec3 climb(float a) { float e = clamp(a / ${RISE.toFixed(1)}, 0., 1.), up = 1. - (1. - e) * (1. - e); vec3 end = vec3(shell.x + sin(e * 11. + shell.x) * .3, shell.y, shell.z); return mix(roof ? vec3(shell.x * .24, 14., ${(hall - 6).toFixed(1)}) : vec3(end.x, 0., end.z), end, up); }
      void main() {
        int k = int(spark.x + .5); shell = shells[k]; look = looks[k]; roof = look.w > 3.5; if (roof) look.w -= 4.; float t = time - shell.w, seed = spark.z; gl_Position = vec4(2., 2., 2., 1.); c = vec3(0.); u = vec2(spark.w, spark.y); vec3 head, tail;
        if (t < 0. || t > ${RISE.toFixed(1)} + 4.) return;
        if (t < ${RISE.toFixed(1)}) {
          // On the way up: one bright streak, and a few sparks that drop off it.
          if (seed > .16) return; bool lead = seed < .02; float late = lead ? t : t - seed * 3.; if (late < 0.) return;
          head = climb(late) + (lead ? vec3(0.) : position * (t - late) * 1.6); tail = lead ? climb(max(late - .28, 0.)) : head - vec3(0., .5, 0.); c = vec3(1., .66, .34) * (lead ? 4. : 1.4 * (1. - seed * 5.)) * (1.15 - t / ${RISE.toFixed(1)} * .6);
        } else {
          willow = look.w > .5 && look.w < 1.5; bool ring = look.w > 1.5 && look.w < 2.5, crackle = look.w > 2.5; float a = t - ${RISE.toFixed(1)}; big = (14. + 6. * fract(shell.x * .37)) * (.86 + .28 * seed); way = position;
          if (ring && seed > .35) { float lean = sin(shell.x * 9.) * .95, tilt = shell.x * .7; vec2 hoop = normalize(way.xz + 1e-4); way = vec3(hoop.x, hoop.y * cos(lean), hoop.y * sin(lean)); way.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * way.xy; big = 19.; } // a hoop, turned towards the square else if (ring) big *= .42;
          head = flown(a); tail = flown(max(0., a - (willow ? .62 : .3)));
          float life = willow ? 3.7 : 2.1 + seed * .8, show = smoothstep(life, life * .35, a); if (crackle && a > .7) { show *= step(.5, fract(seed * 91. + floor(time * 15.) * .377)) * 2.4; tail = mix(head, tail, .25); }
          c = mix(mix(vec3(1.7), look.rgb, smoothstep(0., .18, a)), ends[k], smoothstep(.7, 1.3, a)) * show * (willow ? 1.5 : 2.3);
        }
        // A streak is a strip as wide as the spark, turned to face you. It never gets thinner than a dot of the screen, only fainter.
        vec4 p = projectionMatrix * viewMatrix * vec4(head, 1.), q = projectionMatrix * viewMatrix * vec4(tail, 1.); if (p.w < 1. || q.w < 1.) { c = vec3(0.); return; }
        float wide_ = projectionMatrix[1][1] / projectionMatrix[0][0], want = projectionMatrix[1][1] * .19 / p.w, least = 2.4 / high; vec2 run = (p.xy / p.w - q.xy / q.w) * vec2(wide_, 1.); float long_ = length(run); run = long_ > 1e-5 ? run / long_ : vec2(0., 1.);
        float w = max(want, least); c *= min(1., want / least); vec2 off = (vec2(-run.y, run.x) * spark.w + run * (spark.y * 2. - 1.)) * w; gl_Position = spark.y > .5 ? p : q; gl_Position.xy += off / vec2(wide_, 1.) * gl_Position.w;
      }`,
    fragmentShader: 'varying vec3 c; varying vec2 u; void main() { float along = u.y * u.y; gl_FragColor = vec4(c * exp(-u.x * u.x * 3.2) * (along * .75 + along * along * along * 1.5) * smoothstep(1., .93, u.y), 1.); }',
  }));
  points.frustumCulled = false; points.renderOrder = 1; points.visible = false;
  // For whoever asked for less motion there are half as many, and they light the square half as much.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let next = 0, sent = -1, show = -1, last = -99, loud = 1, heard: Bang | null = null; const sunrise = dawn(Intl.DateTimeFormat().resolvedOptions().timeZone), REST = fine ? 1.3 : 1.9;
  /** some: any number, always the same shell for the same one. late: how long ago it went up. roof: from the roof of the town hall, to the left (-1) or the right (1). beside: from behind it, but higher and to one side, clear of the year that stands over the square. */
  const send = (some: number, late: number, tint?: T.Color, roof = 0, beside = 0) => {
    const roll = (n: number) => { const s = Math.sin(some * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s); }, kind = Math.floor(roll(1) * 4), first = tint ?? (kind === 1 ? GOLD : COLORS[Math.floor(roll(2) * COLORS.length)]);
    shells[next].set(roof ? roof * (7 + roll(3) * 38) : beside ? beside * (9 + roll(3) * 38) : (roll(3) - 0.5) * 104, (beside ? 31 : 21) + roll(4) * 14, hall - 12 - roll(5) * 20, time.value - late); looks[next].set(first.r, first.g, first.b, kind + (roof ? 4 : 0)); ends[next].copy(kind === 1 ? GOLD : tint ?? COLORS[Math.floor(roll(6) * COLORS.length)]);
    last = Math.max(last, time.value - late); next = (next + 1) % many;
    if (late < RISE) heard?.(shells[(next + many - 1) % many], kind === 3, RISE - late, loud);
  };
  return {
    points,
    /** Who wants to know when one goes off. */
    hear(bang: Bang) { heard = bang; },
    /** Someone has just stepped up: three in their colour. */
    greet(tint: string) { const color = new T.Color(tint), some = Math.random() * 1e4; for (let i = 0; i < (calm ? 1 : 3); i++) send(some + i, -0.2 - i * 0.55, color); },
    step(now: number) {
      const quarter = Math.floor(now / QUARTER), into = (now % QUARTER) / 1000, long = quarter % 4 ? SHORT : LONG;
      // The first minutes of the year are the visitor's own. They come off the roof of the town hall, one to each side: a rush, a breather and a finale.
      const year = since(now), toast = year < TOAST, night = !toast && year < sunrise && into >= long, turn = toast ? -2 : night ? -3 : quarter, gone = toast || night ? year : into, gap = toast ? RUSH : night ? REST : GAP; loud = night ? HUSH : 1;
      if (turn !== show) { show = turn; sent = Math.floor(gone / gap) - 1; }
      if (toast) for (let i = sent + 1; i <= gone / gap; i++) { sent = i; const at = i * gap; if (calm ? i % 3 : at > 50 && at < TOAST - 35 && i % 3) continue; for (const side of [-1, 1]) send(i * 0.618 + 77, gone - at, undefined, side); }
      // Until the sun comes up there is always one in the air, and now and then three of a colour.
      else if (night) for (let i = sent + 1; i <= gone / REST; i++) { sent = i; if (calm && i % 2) continue; const three = !calm && i % 7 === 0; for (let k = 0; k < (three ? 3 : 1); k++) send(i * 0.618 + 303 + k * 41, gone - i * REST - k * 0.35, three ? COLORS[i % COLORS.length] : undefined, 0, (i + k) % 2 ? 1 : -1); }
      // One shell after another, and half as many again for the end.
      else if (into < long) for (let i = sent + 1; i <= into / GAP; i++) { sent = i; if (calm && i % 2) continue; const late = into - i * GAP; send(quarter % 9973 + i * 0.618, late); if (fine && i % 2 && i * GAP > long * 0.6) send(quarter % 9973 + i * 0.618 + 500, late - 0.3); }
      points.visible = time.value - last < RISE + 4; const { value: flash } = light.flash; flash.setRGB(0, 0, 0);
      if (points.visible) shells.forEach((shell, i) => { const a = time.value - shell.w - RISE; if (a > 0 && a < 2.4) { const power = (calm ? 0.17 : toast ? 0.2 : night ? DIM : 0.34) * Math.min(1, a * 9) * Math.exp(-a * 2.1), { x, y, z } = looks[i]; flash.r += x * power; flash.g += y * power; flash.b += z * power; } });
    },
    dispose() { shape.dispose(); },
  };
}
