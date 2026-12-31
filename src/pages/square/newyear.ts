import * as T from 'three';

/** Seconds of fireworks off the roof once the year has turned. */
export const TOAST = 180;
const DAY = 86_400, MINUTE = 60;
const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('newyear');
let shift = asked === null ? 0 : NaN;
/** The time in the square: the visitor's own. `?newyear=20` walks in twenty seconds before midnight on New Year's Eve. */
export function clock() {
  if (Number.isNaN(shift)) { const now = Date.now(), before = Math.min(DAY, Math.max(0, Number(asked) || 20)); shift = new Date(new Date(now).getFullYear() + 1, 0, 1).getTime() - before * 1000 - now; }
  return Date.now() + shift;
}
/** The square is up. A preview starts counting here, however long the loading took. */
export const arrived = () => { if (asked !== null) shift = NaN; };

/** Seconds until the year turns where the visitor is. */
export const until = (now: number) => (new Date(new Date(now).getFullYear() + 1, 0, 1).getTime() - now) / 1000;
/** Seconds since it did. */
export const since = (now: number) => (now - new Date(new Date(now).getFullYear(), 0, 1).getTime()) / 1000;
/** Whether the square is dressed for it: the day before, the last day and the first. */
export const near = (now: number) => until(now) <= 2 * DAY || since(now) < DAY;
/** The last minute and the fireworks after it, when nobody should look anywhere else. */
export const turning = (now: number) => until(now) <= MINUTE || since(now) < TOAST;
const two = (value: number) => String(value).padStart(2, '0');
/** What is left, as a clock on New Year's Eve and as a bare number in the last minute. */
export function left(now: number) {
  const seconds = Math.ceil(until(now)), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60;
  return seconds > DAY ? '' : seconds < MINUTE ? String(seconds) : hours ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`;
}
/** What stands over the square: the countdown, then the new year for a day. */
export const sign = (now: number) => since(now) < DAY ? String(new Date(now).getFullYear()) : left(now);

const PARTS = 8, WIDE = 0.68, NARROW = 0.36;
const width = (text: string) => [...text].reduce((sum, letter) => sum + (letter === ':' ? NARROW : WIDE), 0);
/** How tall it stands and where its middle is: bigger in the last minute, and as tall as the tower for the last ten. A phone held upright sees higher, but not as wide. */
const stance = (text: string, upright: boolean) => {
  const [tall, middle] = text.includes(':') ? [7, upright ? 29 : 24.5] : text.length > 2 ? [12, upright ? 27 : 23] : Number(text) > 10 ? [15, upright ? 24 : 21] : [21, upright ? 23 : 18.5];
  return [Math.min(tall, (upright ? 30 : 60) / width(text)), middle];
};

/** Where the lamps of one figure go, a square grid of them, as many as fit. */
function figures() {
  const known = new Map<string, Float32Array>(), art = document.createElement('canvas'); art.width = 96; art.height = 128;
  const pen = art.getContext('2d', { willReadFrequently: true })!;
  const find = (letter: string, gap: number) => {
    pen.clearRect(0, 0, 96, 128); pen.font = '800 132px Manrope, system-ui, sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic'; pen.fillText(letter, 48, 112, 92);
    const { data } = pen.getImageData(0, 0, 96, 128), inside = (x: number, y: number) => data[(Math.round(y) * 96 + Math.round(x)) * 4 + 3] > 128;
    const spots: number[] = []; for (let y = gap / 2; y < 127; y += gap) for (let x = gap / 2; x < 95; x += gap) if (inside(x, y)) spots.push((x - 48) / 96, (64 - y) / 96);
    return new Float32Array(spots);
  };
  /** As close together as the fullest figures allow, and then the same for all of them. */
  const gaps = new Map<number, number>(), space = (most: number) => { let gap = gaps.get(most); if (!gap) { gap = 2.4; while ([...'0689'].some(letter => find(letter, gap!).length / 2 > most)) gap += 0.15; gaps.set(most, gap); } return gap; };
  return {
    of(letter: string, most: number) { const key = letter + most; let spots = known.get(key); if (!spots) known.set(key, spots = find(letter, space(most))); return spots; },
    /** How far apart they are, for a figure one high. */
    apart: (most: number) => space(most) / 96,
    forget() { known.clear(); gaps.clear(); },
  };
}

/**
 * The countdown to New Year: a swarm of lamps in the air before the town hall
 * that flies from one number to the next, and jets of sparks along its roof
 * that light one by one in the last ten seconds and all go at midnight.
 */
export function newYear(time: { value: number }, high: { value: number }, { fine, hall }: { fine: boolean; hall: number }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, group = new T.Group(), art = figures();
  const count = (fine ? 260 : 170) * PARTS, from = new T.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage), to = new T.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage), seeds = new Float32Array(count).map(() => Math.random());
  const lamps = new T.BufferGeometry(); lamps.setAttribute('position', to); lamps.setAttribute('from', from); lamps.setAttribute('seed', new T.BufferAttribute(seeds, 1));
  const look = { time, high, moved: { value: -99 }, flight: { value: 1 }, size: { value: 0.3 }, beat: { value: 0 }, party: { value: 0 } };
  const swarm = new T.Points(lamps, new T.ShaderMaterial({
    uniforms: look, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, high, moved, flight, size, beat, party; attribute vec4 from; attribute vec4 to4; attribute float seed; varying vec3 c;
      void main() {
        float part = clamp((time - moved) / flight * 1.35 - seed * .35, 0., 1.), e = part * part * (3. - 2. * part), way = sin(part * 3.14159);
        vec3 p = mix(from.xyz, position, e); p += vec3(sin(seed * 81.), cos(seed * 57.), 2. * sin(seed * 33.)) * way * min(3., distance(from.xyz, position) * .22);
        p += vec3(sin(time * .9 + seed * 40.), cos(time * .8 + seed * 30.), 0.) * .035;
        vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; float want = high * projectionMatrix[1][1] * .5 * size * (1. + .35 * beat) / max(-q.z, 1.); gl_PointSize = clamp(want, 2.2, 64.);
        float on = mix(from.w, to4.x, e) * min(1., want / 2.2) * (.86 + .14 * sin(time * 5. + seed * 60.));
        // White gold while it counts. The new year runs through every colour.
        vec3 gold = mix(vec3(1.7, 1.12, .5), vec3(2.3, 2., 1.6), beat), many = .75 + .75 * cos(6.28318 * (p.x * .022 + p.y * .012 - time * .12 + vec3(0., .33, .67)));
        // The wet ground gathers them, so there they are fainter.
        c = mix(gold, many * 1.5 + .25, party) * on * (cameraPosition.y < 0. ? .3 : 1.);
      }`,
    fragmentShader: 'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2., f = max(0., 1. - d); gl_FragColor = vec4(c * (smoothstep(.62, .3, d) + .35 * f * f), 1.); }',
  }));
  const lit = new T.BufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage); lamps.setAttribute('to4', lit);
  swarm.frustumCulled = false; swarm.renderOrder = 9; group.add(swarm);

  // The jets, from the middle outwards on both sides: on the big roof, its corners and the wings.
  const roof = [[9.5, 17.4, -1], [13.4, 13.6, -1], [17.5, 9.8, -1], [21.5, 9.8, -1], [25.5, 9.8, -1]], each = fine ? 260 : 140, places: number[] = [], spray: number[] = [];
  roof.forEach(([x, y, z], i) => { for (const side of [-1, 1]) for (let k = 0; k < each; k++) { places.push(x * side, y, z + hall); spray.push(i * 2 + (side > 0 ? 1 : 0), Math.random()); } });
  const jets = new T.BufferGeometry(); jets.setAttribute('position', new T.Float32BufferAttribute(places, 3)); jets.setAttribute('spray', new T.Float32BufferAttribute(spray, 2));
  const flame = { time, high, burning: { value: 0 }, power: { value: 0 } };
  const sparks = new T.Points(jets, new T.ShaderMaterial({
    uniforms: flame, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, high, burning, power; attribute vec2 spray; varying vec3 c;
      void main() {
        float a = fract(time * .8 + spray.y) * 1.25, turn = fract(spray.y * 917.), lean = fract(spray.y * 373.) - .5; vec3 p = position + vec3(lean * 3.4 + sin(spray.x * 2.1 + time * 1.3) * .8 * power, (7. + 7. * power) * (.75 + .5 * turn), (turn - .5) * 2.) * a - vec3(0., 6.5 * a * a, 0.);
        vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; float want = high * projectionMatrix[1][1] * .5 * .46 / max(-q.z, 1.); gl_PointSize = clamp(want, 1.8, 40.);
        c = mix(vec3(2.6, 2., 1.2), vec3(1.6, .5, .1), a) * smoothstep(1.25, .3, a) * step(spray.x + .5, burning) * min(1., want / 1.8);
      }`,
    fragmentShader: 'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * exp(-d * d * 4.) * smoothstep(1., .8, d), 1.); }',
  }));
  sparks.frustumCulled = false; sparks.renderOrder = 8; sparks.visible = false; group.add(sparks);

  let shown = '', stood = false;
  const write = (text: string, upright: boolean) => {
    const quick = shown && text.length === shown.length, [tall, middle] = stance(text, upright), parts = text.length, most = parts > 4 ? count / PARTS : Math.floor(count / parts), scale = tall / 0.98;
    let x = -width(text) * scale / 2, at = 0;
    from.array.set(to.array); for (let i = 0; i < count; i++) from.array[i * 4 + 3] = lit.array[i];
    lit.array.fill(0);
    // Counted from the right, so a figure that stays the same keeps its lamps.
    for (const [n, letter] of [...text].entries()) {
      const cell = (letter === ':' ? NARROW : WIDE) * scale, spots = art.of(letter, most); at = (parts - 1 - n) * most;
      for (let i = 0; i < most; i++) { const on = i * 2 < spots.length, k = on ? i * 2 : i * 2 % spots.length; to.array.set([x + cell / 2 + spots[k] * scale, middle + spots[k + 1] * scale, hall + 13], (at + i) * 4); lit.array[at + i] = on ? 1 : 0; }
      x += cell;
    }
    look.size.value = scale * art.apart(most) * 1.5; look.moved.value = time.value; look.flight.value = calm ? 0.01 : quick ? 0.4 : 0.8; shown = text; stood = upright;
    from.needsUpdate = to.needsUpdate = lit.needsUpdate = true;
  };
  void document.fonts?.load('800 132px Manrope').then(() => { art.forget(); shown = ''; }).catch(() => undefined);
  return {
    group,
    /** How far the lamps of the house and the sky are down: the last minute belongs to the number. */
    dark: 0,
    /** Whether the number has the air to itself, so that the signs of the free corners step back. */
    alone: 0,
    step(now: number, upright: boolean) {
      const text = sign(now), rest = until(now), gone = since(now), last = rest <= 10; group.visible = !!text; this.dark = rest <= MINUTE ? Math.min(1, (MINUTE - rest) / 3) : Math.max(0, 1 - gone / 2); this.alone = rest <= MINUTE ? this.dark : gone < TOAST ? Math.min(1, (TOAST - gone) / 3) : 0;
      if (!text) return;
      if (text !== shown || upright !== stood) write(text, upright);
      look.beat.value = last && !calm ? Math.exp(-(1 - rest % 1) * 4) : 0; look.party.value = gone < DAY ? Math.min(1, gone / 1.5) : 0;
      const toast = gone < TOAST; sparks.visible = !calm && (last || toast); flame.burning.value = toast ? 10 : last ? 11 - Math.ceil(rest) : 0;
      // All of them at midnight, then they breathe, and stop a moment before the end.
      flame.power.value = toast ? 0.55 + 0.45 * Math.sin(gone * 0.8 + 1.5) : 0; if (toast && gone > TOAST - 4) flame.burning.value = 0;
    },
  };
}
