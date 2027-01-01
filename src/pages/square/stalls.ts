import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { crowd } from './crowd';
import { inward, STALLS, type Stall } from './ground';
import { block, board, box, GOLD, LAMP, PLAIN, SHINE, SNOW, VELVET, WARM, WHITE, type Paint, type Put } from './kit';
import { LONG } from './routines';
import { winter } from './season';
import { WEARS } from './costume';
import type { Play } from './troupe';

/**
 * Three stalls on the lawn round the square, each with somebody behind the
 * counter: hot chocolate, chestnuts and doughnuts. All of it is on the house,
 * and whoever comes up to the chocolate goes away with a cup.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Move = Parameters<People['direct']>[1];
/** After the dancers. */
export const SELLERS = 71030;
const WHO: Record<Stall, { n: number; body: number; does: Move; long: number; calls: string; treat: string[] }> = {
  cocoa: { n: SELLERS, body: 0, does: 'stir', long: LONG.stir, calls: 'h1', treat: ['h2', 'h3', 'h4', 'h5'] },
  chestnuts: { n: SELLERS + 1, body: 21, does: 'shake', long: LONG.shake, calls: 'i1', treat: ['i2', 'i3', 'i4', 'i5'] },
  doughnuts: { n: SELLERS + 2, body: 7, does: 'offer', long: LONG.offer, calls: 'j1', treat: ['j2', 'j3', 'j4', 'j5'] },
}, names = Object.keys(WHO) as Stall[];
/** What they say. The recordings go by the same names, in public/square/acts. */
export const PATTER: Record<string, string> = {
  h1: 'Hot chocolate! So thick the spoon has given up!', h2: 'There you go, my love. On the house. Mind, it is hot!', h3: 'Cream? Silly question. Of course you want cream.', h4: 'One marshmallow or eleven?', h5: 'Drink up. Your nose has gone pink.',
  i1: 'Chestnuts! Roasted, salted and mildly famous!', i2: 'Careful. They bite back.', i3: 'I was roasting these before your phone was born.', i4: 'Take a cone. Take two. Tell nobody.', i5: 'Stand by the fire a minute. That part is the best bit.',
  j1: 'Doughnuts! The hole costs nothing!', j2: 'The pink one? Good choice. Bad choice. Same thing.', j3: 'I put sprinkles on everything. Even the till.', j4: 'Six is a portion. I do not make the rules. I do, actually.', j5: 'Eat it over the snow. Less washing up.',
};
/** How far apart they call out, in seconds, and how long a line stays up. */
const CALLS = 47, UP = 4.6;
/** How high the lawn lies there, and the floor on top of it. */
const HIGH = 0.2;

const WOOD: Paint = [0.2, 0.095, 0.035], DARK: Paint = [0.1, 0.045, 0.02], COPPER: Paint = [0.3, 0.1, 0.045], CREAM: Paint = [0.72, 0.64, 0.5], RUST: Paint = [0.42, 0.1, 0.03], ROSE: Paint = [0.75, 0.2, 0.32], COCOA: Paint = [0.13, 0.05, 0.022], PINE: Paint = [0.03, 0.2, 0.13];
const COLOUR: Record<Stall, Paint> = { cocoa: [0.4, 0.014, 0.03], chestnuts: PINE, doughnuts: [0.6, 0.11, 0.24] };

/** What lies on each counter. `top` is how high that is. */
const GOODS: Record<Stall, (put: Put, top: number, round: number) => void> = {
  cocoa(put, top, round) {
    // A copper urn with a tap, cups in a row with cream on them, and a jar of marshmallows.
    put(new T.LatheGeometry([[0.13, 0], [0.19, 0.03], [0.2, 0.3], [0.17, 0.4], [0.06, 0.46], [0.03, 0.49], [0.045, 0.53], [0, 0.56]].map(([r, y]) => new T.Vector2(r, y)), round).translate(-0.72, top, 0.42), COPPER, SHINE); put(new T.TorusGeometry(0.2, 0.012, 6, round).rotateX(Math.PI / 2).translate(-0.72, top + 0.3, 0.42), GOLD, SHINE);
    put(new T.CylinderGeometry(0.014, 0.014, 0.1, 8).rotateX(Math.PI / 2).translate(-0.72, top + 0.09, 0.64), GOLD, SHINE);
    for (let i = 0; i < 5; i++) { const x = -0.3 + i * 0.17, z = 0.56 - (i % 2) * 0.09; put(new T.CylinderGeometry(0.045, 0.035, 0.1, 16).translate(x, top + 0.05, z), i % 2 ? CREAM : [0.45, 0.02, 0.04]); put(new T.SphereGeometry(0.041, 12, 8).scale(1, 0.75, 1).translate(x, top + 0.105, z), WHITE); put(new T.SphereGeometry(0.02, 10, 6).translate(x, top + 0.14, z), WHITE); }
    put(new T.CylinderGeometry(0.1, 0.1, 0.2, round, 1, true).translate(0.78, top + 0.1, 0.45), [0.3, 0.36, 0.42], SHINE); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.075 * Math.sqrt((i % 9) / 9); put(new T.CylinderGeometry(0.021, 0.021, 0.035, 8).rotateX(i).rotateZ(i * 1.7).translate(0.78 + Math.sin(a) * r, top + 0.04 + Math.floor(i / 6) * 0.05, 0.45 + Math.cos(a) * r), i % 3 ? WHITE : ROSE); }
  },
  chestnuts(put, top, round) {
    // A drum of glowing coals with a wide pan on it, and paper cones that are full already.
    put(new T.CylinderGeometry(0.3, 0.26, 0.16, round, 1, true).translate(-0.1, top + 0.08, 0.42), [0.03, 0.03, 0.035], SHINE); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put(new T.BoxGeometry(0.05, 0.035, 0.012).rotateY(a).translate(-0.1 + Math.sin(a) * 0.283, top + 0.08, 0.42 + Math.cos(a) * 0.283), [4, 1, 0.12], LAMP); }
    put(new T.CylinderGeometry(0.36, 0.3, 0.05, round, 1, true).translate(-0.1, top + 0.19, 0.42), [0.05, 0.05, 0.055], SHINE); put(new T.CircleGeometry(0.31, round).rotateX(-Math.PI / 2).translate(-0.1, top + 0.175, 0.42), [0.9, 0.2, 0.03], LAMP);
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.3 * Math.sqrt((i + 0.5) / 46); put(new T.SphereGeometry(0.032, 8, 6).scale(1, 0.72, 1).rotateY(i).translate(-0.1 + Math.sin(a) * r, top + 0.198 + (i % 4) * 0.006, 0.42 + Math.cos(a) * r), i % 3 ? [0.16, 0.055, 0.02] : [0.3, 0.13, 0.05], SHINE); }
    for (let i = 0; i < 5; i++) { const x = 0.45 + i * 0.13, z = 0.5 - (i % 2) * 0.1; put(new T.ConeGeometry(0.055, 0.17, 14, 1, true).rotateX(Math.PI).translate(x, top + 0.1, z), i % 2 ? CREAM : RUST); for (let k = 0; k < 4; k++) put(new T.SphereGeometry(0.024, 8, 6).translate(x + Math.sin(k * 1.7) * 0.022, top + 0.185 + (k === 3 ? 0.02 : 0), z + Math.cos(k * 1.7) * 0.022), [0.2, 0.07, 0.025], SHINE); } put(block(0.71, top + 0.03, 0.45, 0.72, 0.06, 0.26), WOOD);
  },
  doughnuts(put, top) {
    // Two stands with three tiers each, and a tray in front.
    const ICING: Paint[] = [ROSE, COCOA, CREAM, [0.2, 0.42, 0.6], [0.7, 0.45, 0.06]], ring = (x: number, y: number, z: number, i: number, lean = 0) => {
      const place = new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.PI / 2 + lean, 0, i * 0.7)).setPosition(x, y, z);
      put(new T.TorusGeometry(0.05, 0.027, 8, 18).applyMatrix4(place), [0.45, 0.2, 0.06]); put(new T.TorusGeometry(0.05, 0.0275, 8, 18).translate(0, 0, -0.008).applyMatrix4(place), ICING[i % 5], SHINE);
      for (let k = 0; k < 7; k++) { const a = k * 0.9 + i; put(new T.BoxGeometry(0.014, 0.004, 0.004).rotateZ(k * 2).translate(Math.sin(a) * 0.05, Math.cos(a) * 0.05, -0.036).applyMatrix4(place), ICING[(i + 1 + k) % 5]); }
    };
    for (const side of [-1, 1]) { const x = side * 0.72; put(new T.CylinderGeometry(0.012, 0.012, 0.56, 8).translate(x, top + 0.28, 0.42), GOLD, SHINE); for (const [tier, r, many] of [[0, 0.24, 8], [1, 0.18, 6], [2, 0.11, 4]]) { put(new T.CylinderGeometry(r, r, 0.012, 28).translate(x, top + 0.03 + tier * 0.2, 0.42), WHITE, SHINE); for (let i = 0; i < many; i++) { const a = i / many * Math.PI * 2; ring(x + Math.sin(a) * (r - 0.055), top + 0.065 + tier * 0.2, 0.42 + Math.cos(a) * (r - 0.055), i + tier * 2 + (side > 0 ? 1 : 0), 0); } } put(new T.SphereGeometry(0.028, 10, 8).translate(x, top + 0.58, 0.42), GOLD, SHINE); }
    put(block(0, top + 0.012, 0.52, 0.74, 0.024, 0.3), WOOD); for (let i = 0; i < 10; i++) ring(-0.28 + (i % 5) * 0.14, top + 0.052, 0.455 + Math.floor(i / 5) * 0.14, i * 2 + 1);
  },
};

/** A stall that looks along z from the middle of nowhere. */
function build(name: Stall, fine: boolean) {
  const { put, parts } = box(), floor = HIGH, top = floor + 0.96, round = fine ? 28 : 16, own = COLOUR[name], WIDE = 2.3, ROOF = floor + 2.3;
  put(block(0, floor - 0.1, 0, WIDE + 0.3, 0.2, 1.5), DARK); for (let i = 0; i < 7; i++) put(block(0, floor + 0.005, -0.64 + i * 0.213, WIDE + 0.3, 0.012, 0.2), WOOD);
  // The counter with upright boards, and a top that sticks out.
  for (let i = 0; i < 11; i++) put(block((i - 5) * 0.209, floor + 0.46, 0.66, 0.2, 0.9, 0.03), i % 2 ? own : CREAM); for (const side of [-1, 1]) put(block(side * 1.15, floor + 0.46, 0.42, 0.03, 0.9, 0.5), own); put(block(0, top - 0.025, 0.46, WIDE + 0.16, 0.05, 0.62), WOOD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(block(sx * 1.16, floor + 1.15, sz * 0.66, 0.07, 2.3, 0.07), DARK);
  for (let i = 0; i < 6; i++) put(block(0, floor + 0.3 + i * 0.3, -0.68, WIDE, 0.28, 0.025), i % 2 ? WOOD : [0.24, 0.115, 0.045]); put(block(0, floor + 1.35, -0.58, 1.9, 0.03, 0.2), DARK);
  for (let i = 0; i < 9; i++) put(new T.CylinderGeometry(0.05, 0.05, 0.16 + (i % 3) * 0.03, 12).translate(-0.8 + i * 0.2, floor + 1.45 + (i % 3) * 0.015, -0.58), [own, CREAM, COPPER][i % 3], SHINE);
  // Stripes overhead, with a scalloped edge.
  const many = 12, wide = (WIDE + 0.4) / many;
  for (let i = 0; i < many; i++) {
    const x = (i - (many - 1) / 2) * wide, paint = i % 2 ? CREAM : own; put(new T.BoxGeometry(wide, 0.025, 1.12).rotateX(0.3).translate(x, ROOF + 0.02, 0.5), paint, VELVET); put(new T.BoxGeometry(wide, 0.025, 0.95).rotateX(-0.35).translate(x, ROOF + 0.02, -0.46), paint, VELVET);
    put(new T.CircleGeometry(wide / 2, 12, Math.PI, Math.PI).translate(x, ROOF - 0.145, 1.035), paint, VELVET);
  }
  for (let i = 0; i <= many; i++) put(new T.SphereGeometry(0.027, 8, 6).translate((i - many / 2) * wide, ROOF - 0.18, 1.05), WARM, LAMP);
  if (winter) put(new T.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(WIDE / 2 + 0.1, 0.1, 0.24).translate(0, ROOF + 0.16, 0.02), SNOW);
  board(put, { cocoa: 2, chestnuts: 3, doughnuts: 4 }[name], 0, ROOF + 0.35, 0.28, 2.1, DARK);
  GOODS[name](put, top, round); const all = mergeGeometries(parts); parts.forEach(part => part.dispose()); return all;
}

/** Everything that stands still, for the one mesh all stands share. */
export const shops = (fine: boolean) => names.map(name => ({ part: build(name, fine), at: { ...STALLS[name], face: inward(STALLS[name]) } }));

/** Where a pot steams, from the middle of the stall. */
const STEAM: Record<Stall, [number, number, number] | null> = { cocoa: [-0.72, 1.72, 0.42], chestnuts: [-0.1, 1.42, 0.42], doughnuts: null };

export function sellers(people: People) {
  const at = (name: Stall, x: number, z: number): [number, number] => { const a = inward(STALLS[name]), c = Math.cos(a), s = Math.sin(a); return [STALLS[name].x + c * x + s * z, STALLS[name].z - s * x + c * z]; };
  for (const name of names) { const { n, body } = WHO[name]; people.cast(n, body, WEARS.seller, [...at(name, name === 'doughnuts' ? 0 : name === 'cocoa' ? -0.3 : -0.1, -0.18), inward(STALLS[name])], 1, HIGH); }
  const said = new Map<number, { line: string; at: number }>(), served = new Map<Stall, number>(), called = new Map<Stall, number>(); let count = Math.floor(Math.random() * 4);
  const say = (name: Stall, line: string, s: number, play?: Play, late = 0) => { const [x, z] = at(name, 0, 0); said.set(WHO[name].n, { line, at: s + late }); play?.(line, x, 1.7, z, -late); };
  let was = 0;
  return {
    /** now: the time of day in milliseconds. you: where you stand and which number you are, if you walk about. */
    step(now: number, play?: Play, you?: { n: number; x: number; z: number } | null) {
      const s = was = now / 1000;
      names.forEach((name, i) => {
        const { n, does, long, calls, treat } = WHO[name], { x, z, room } = STALLS[name], close = !!you && Math.hypot(you.x - x, you.z - z) < room + 2.7, last = served.get(name) ?? -1e3;
        if (close && s - last > 24) { served.set(name, s); say(name, treat[count++ % treat.length], s, play, 0.7); if (name === 'cocoa') people.treat(you!.n); }
        // In between they call out now and then, each at another moment.
        const turn = Math.floor((s + i * 15) / CALLS), t = s + i * 15 - turn * CALLS, serves = s - (served.get(name) ?? -1e3);
        if (t < 1.5 && called.get(name) !== turn && serves > 9) { called.set(name, turn); say(name, calls, s - t, play); }
        if (serves < 1) people.direct(n, 'wave', serves, 0.3); else if (serves < 5) people.direct(n, 'talk', serves - 1, 0.5); else if (t < 3) people.direct(n, 'wave', t, 0.4); else people.direct(n, t < CALLS - 9 ? does : 'ease', t % long, 0.6);
      });
    },
    says(n: number) { const one = said.get(n); return one && was >= one.at && was - one.at < UP ? PATTER[one.line] : ''; },
    is: (n: number) => n >= SELLERS && n < SELLERS + names.length,
    /** Steam, drawn with the other small lights, for whoever is near enough to see it. */
    steam(now: number, eye: { x: number; z: number }, mote: (p: [number, number, number], wide: number, r: number, g: number, b: number, a?: number) => void) {
      for (const name of names) {
        const from = STEAM[name]; if (!from || Math.hypot(STALLS[name].x - eye.x, STALLS[name].z - eye.z) > 24) continue;
        const [x, z] = at(name, from[0], from[2]); for (let i = 0; i < 9; i++) { const life = (now * 0.42 + i / 9) % 1, thin = Math.sin(life * Math.PI) * 0.2; mote([x + Math.sin(i * 2.4 + now * 0.6) * 0.09 * life, from[1] + life * 0.75, z + Math.cos(i * 1.7 + now * 0.5) * 0.09 * life], 0.13 + life * 0.36, 0.5 * thin, 0.45 * thin, 0.5 * thin, thin); }
      }
    },
  };
}
