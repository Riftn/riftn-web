import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, lit, matte, surface } from './kit';
import { CHEST, HEAD, HIPS, sides, SPINE } from './skeleton';

/** The chart a jumper is knitted from: stitches round the body, rows down it, the rows of a sleeve under that, and a strip of rib last. */
const around = 96, body = 56, arm = 46, sleeve = 36, rib = 6, stitch = 12;
const top = 1.475, bottom = 0.872;

type Palette = Record<string, string>;
type Chart = { put(x: number, y: number, color: string): void; repeat(y: number, rows: string[], part?: 'body' | 'arm'): void; motif(x: number, y: number, half: string[]): void; fill(from: number, to: number, color: string, part?: 'body' | 'arm'): void };
export type Jumper = { base: string; trim: string; colors: Palette; draw: (chart: Chart) => void; wear: 'antlers' | 'beanie' | 'elf' | 'star' | 'santa'; nose?: boolean };

/** Motifs are charted from the middle stitch outwards, and knitted the same on both sides. */
const deer = ['.....a..a.', '..a..a..a.', '..a..aaaa.', '...aaaa...', '....aa....', 'ccccc.cc..', 'cccccccc..', 'cccccc....', 'ccecc.....', 'ccecc.....', 'ccccc.....', 'lllc......', 'rrll......', 'rrll......', 'llll......', 'lll.......'];
const ginger = ['ggg...', 'gwg...', 'ggg...', 'rgg...', 'gggggw', 'wggggw', 'ggg...', 'wgg...', 'ggg...', 'gggg..', '.ggg..', '.www..'];
const tree = ['y....', 'g....', 'gg...', 'ggg..', 'gg...', 'ggg..', 'gggg.', 'ggg..', 'gggg.', 'ggggg', 'b....', 'b....'];
const riftn = ['xx....', 'xx....', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', 'xx..xx', '....xx', '....xx', '...xxx', '..xxx.', '..xx..'];
const rose = Array.from({ length: 15 }, (_, row) => Array.from({ length: 8 }, (_, x) => { const y = Math.abs(row - 7), many = Math.max(x, y), few = Math.min(x, y); return few > 0 && few < 4 && many > few && many < few + 5 ? 'n' : '.'; }).join(''));
const star = ['s........', 's........', 'ss.......', 'ss.......', 'sss......', 'sssssssss', 'ssssssss.', 'ssssss...', 'sssss....', 'sssss....', 'ssssss...', 'sss.sss..', 'ss....ss.', '.......s.'];
const zigzag = (a: string) => [a + '...', a + a + '.' + a, a + a + a + a];

/** One each, in a colour close to their own, so you still know who is who from across the room. */
export const jumpers: Jumper[] = [
  // Echo: the loudest reindeer in the shop, with a nose that lights up.
  { base: '#6a4fb3', trim: '#f4efe4', wear: 'antlers', nose: true, colors: { a: '#f4e3c0', c: '#b9793f', l: '#f0d7b0', e: '#17131c', r: '#ff2f3a', w: '#f6f1e6', p: '#ff8fb0' },
    draw({ repeat, motif, fill }) {
      motif(48, 8, deer); motif(0, 8, deer);
      repeat(3, ['...w..', '......']); repeat(29, ['w.....', '......', '...w..']); fill(35, 36, 'w'); repeat(37, ['pp..', '.pp.', '..pp', 'p..p']); fill(42, 43, 'w'); repeat(44, zigzag('w'));
      for (let y = 3; y < 34; y += 7) repeat(y, ['w.....', '......', '......', '...w..'], 'arm');
      fill(35, 36, 'w', 'arm'); repeat(37, ['pp..', '.pp.'], 'arm');
    } },
  // Mira: white as fresh snow, one perfect star, everything in line.
  { base: '#e8eef8', trim: '#223a68', wear: 'beanie', colors: { n: '#223a68', i: '#7fb4e6', w: '#ffffff' },
    draw({ repeat, motif, fill }) {
      fill(0, 5, 'n'); repeat(2, ['w...', '....']); repeat(5, ['nnn.', '.n..']);
      for (const x of [0, 24, 48, 72]) motif(x, 10, rose);
      for (const x of [12, 36, 60, 84]) motif(x, 15, ['i..', '.i.', 'i.i', '.i.', 'i..']);
      repeat(28, ['i...', '....', 'n.n.']); fill(33, 40, 'n'); repeat(34, ['...i....', '..iwi...', '.iw.wi..', '..iwi...', '...i....']); repeat(42, ['n.n.', '....', 'i...']);
      for (let y = 6; y < 30; y += 6) repeat(y, ['n.....', '......', '......', '...i..'], 'arm');
      fill(30, 36, 'n', 'arm'); repeat(32, ['i...', '....', '..i.'], 'arm');
    } },
  // Kai: gingerbread people holding hands all the way round.
  { base: '#1f6d47', trim: '#c9303c', wear: 'elf', colors: { g: '#c07a3e', w: '#fbf4e6', r: '#e2404b' },
    draw({ repeat, motif, fill }) {
      repeat(3, ['w...', '....', '..w.']); fill(7, 8, 'r');
      for (let x = 0; x < around; x += 12) motif(x, 10, ginger);
      fill(24, 25, 'r'); repeat(27, zigzag('w')); fill(30, 34, 'w'); repeat(31, ['rr..', '..rr']); repeat(34, zigzag('w').reverse()); repeat(41, ['w...', '....', '..w.']);
      for (let y = 5; y < 26; y += 5) repeat(y, ['w.....', '......', '...w..'], 'arm');
      fill(29, 34, 'w', 'arm'); repeat(30, ['rr..', '..rr', 'rr..'], 'arm');
    } },
  // Juno: top of the bill. A gold star in front, candy cane sleeves.
  { base: '#c3202f', trim: '#fff6ea', wear: 'star', colors: { s: '#ffc94a', w: '#fff6ea', d: '#8f1220' },
    draw({ put, repeat, motif, fill }) {
      motif(48, 9, star); motif(0, 9, star);
      for (const x of [16, 24, 32, 64, 72, 80]) motif(x, 13 + (x % 16 ? 5 : 0), ['s..', 's..', 'sss', 's..', 's..']);
      repeat(3, ['..w...', '......', 'w.....']); fill(28, 29, 'w'); repeat(30, ['ww......', '.ww.....', '..ww....', '...ww...', '....ww..', '.....ww.', '......ww', 'w......w']); fill(39, 40, 'w'); repeat(42, ['s...', '....', '..s.']);
      for (let y = 0; y < arm; y++) for (let x = 0; x < sleeve; x++) if ((x + y) % 12 < 6) put(x, body + y, 'w');
    } },
  // Atlas: the good wool one, older than the building. Trees, and the mark in the middle.
  { base: '#59616f', trim: '#7d1f2d', wear: 'santa', colors: { x: '#fdf6e6', w: '#efe6d2', g: '#2c8a5b', y: '#ffd15c', b: '#8b5a35', r: '#a82b3a' },
    draw({ repeat, motif, fill }) {
      fill(0, 4, 'r'); repeat(1, ['w...', '..w.']); repeat(5, ['w.w.', '....']);
      motif(48, 10, riftn); motif(0, 10, riftn);
      for (const x of [12, 24, 36, 60, 72, 84]) motif(x, 10, tree);
      repeat(25, ['w.w.', '....']); fill(27, 34, 'r'); repeat(28, ['...w....', '..w.w...', '.w...w..', '..w.w...', '...w....']); repeat(36, ['w.w.', '....']); repeat(41, ['w.......', '........', '....w...']);
      fill(26, 33, 'r', 'arm'); repeat(27, ['..w...', '.w.w..', 'w...w.', '.w.w..', '..w...'], 'arm'); repeat(6, ['w.....', '......', '......', '...w..', '......', '......', 'w.....', '......', '......', '...w..'], 'arm');
    } },
];

/** Every stitch is a small V of two strands, so the chart reads as knitting even up close. */
function strands(g: CanvasRenderingContext2D, x: number, y: number, paint: (lean: number) => string) {
  for (const lean of [-1, 1]) {
    g.fillStyle = paint(lean); g.beginPath();
    g.ellipse(x + stitch * (0.5 + lean * 0.235), y + stitch * 0.5, stitch * 0.215, stitch * 0.66, lean * 0.42, 0, Math.PI * 2); g.fill();
  }
}
let relief: T.CanvasTexture | undefined;
/** How high the strands stand, for the light to catch. */
function bumps() {
  if (relief) return relief;
  const { ctx: g, map } = surface(stitch * 8, stitch * 8);
  g.fillStyle = '#000'; g.fillRect(0, 0, stitch * 8, stitch * 8);
  for (let y = -1; y < 9; y++) for (let x = 0; x < 8; x++) strands(g, x * stitch, y * stitch, lean => lean < 0 ? '#e8e8e8' : '#c4c4c4');
  map.colorSpace = T.NoColorSpace; map.wrapS = map.wrapT = T.RepeatWrapping; map.repeat.set(around / 8, (body + arm + rib) / 8);
  return relief = map;
}
function knit({ base, trim, colors, draw }: Jumper) {
  const rows = body + arm + rib, chart = new Array<string>(around * rows).fill(base);
  const put = (x: number, y: number, color: string) => { if (y >= 0 && y < rows) chart[y * around + (x + around) % around] = colors[color] ?? color; };
  const span = (part: 'body' | 'arm') => part === 'arm' ? { wide: sleeve, down: body } : { wide: around, down: 0 };
  draw({
    put,
    fill(from, to, color, part = 'body') { const { wide, down } = span(part); for (let y = from; y < to; y++) for (let x = 0; x < wide; x++) put(x, y + down, color); },
    repeat(from, lines, part = 'body') { const { wide, down } = span(part); lines.forEach((line, y) => { for (let x = 0; x < wide; x++) if (line[x % line.length] !== '.') put(x, from + y + down, line[x % line.length]); }); },
    motif(middle, from, half) { half.forEach((line, y) => [...line].forEach((color, x) => { if (color !== '.') { put(middle + x, from + y, color); put(middle - x, from + y, color); } })); },
  });
  // Hem, cuffs and collar are ribbed.
  const ribbed = (y: number) => (y >= body - 6 && y < body) || (y >= body + arm - 6);
  const { ctx: g, map } = surface(around * stitch, rows * stitch), shade = new T.Color();
  g.fillStyle = '#' + shade.set(base).multiplyScalar(0.35).getHexString(); g.fillRect(0, 0, around * stitch, rows * stitch);
  for (let y = 0; y < rows; y++) for (let x = 0; x < around; x++) {
    const color = ribbed(y) ? trim : chart[y * around + x], deep = ribbed(y) && x % 3 === 2 ? 0.42 : 1, wool = 0.93 + 0.12 * ((Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1);
    strands(g, x * stitch, y * stitch, lean => '#' + shade.set(color).multiplyScalar(deep * wool * (lean < 0 ? 1 : 0.8)).getHexString());
  }
  return new T.MeshPhysicalMaterial({ map, bumpMap: bumps(), bumpScale: 2.2, roughness: 0.94, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new T.Color(base).lerp(new T.Color('#ffffff'), 0.5) });
}

type Weigh = (y: number) => [bone: number, other: number, share: number];
/** A knitted tube round a joint or two, soft where they meet. `spots` runs from the top down: how wide, and how high. */
function tube(spots: [number, number][], x: number, depth: number, weigh: Weigh, chart: { from: number; rows: number; wide: number; turn?: number }) {
  const curve = new T.CatmullRomCurve3(spots.map(([r, y]) => at(r, y, 0)), false, 'centripetal'), points = curve.getPoints(44), round = 40;
  const shape = new T.LatheGeometry(points.map(({ x: r, y }) => new T.Vector2(Math.max(0, r), y)), round, Math.PI).toNonIndexed().scale(1, 1, depth).translate(x, 0, 0);
  const place = shape.attributes.position, uv = shape.attributes.uv, many = place.count, bones = new Uint16Array(many * 4), shares = new Float32Array(many * 4), high = spots[0][1], low = spots[spots.length - 1][1], total = body + arm + rib;
  for (let i = 0; i < many; i++) {
    const y = place.getY(i), [one, two, share] = weigh(y);
    bones.set([one, two, 0, 0], i * 4); shares.set([1 - share, share, 0, 0], i * 4);
    uv.setXY(i, (uv.getX(i) * chart.wide) / around, 1 - (chart.from + (high - y) / (high - low) * chart.rows) / total);
  }
  shape.setAttribute('skinIndex', new T.BufferAttribute(bones, 4)); shape.setAttribute('skinWeight', new T.BufferAttribute(shares, 4));
  // Turned inside out by a profile that runs downwards, so the light falls on the right side.
  for (let i = 0; i < many; i += 3) for (const { array, itemSize } of [place, uv, shape.attributes.normal, shape.attributes.skinIndex, shape.attributes.skinWeight] as T.BufferAttribute[])
    for (let k = 0; k < itemSize; k++) { const a = (i + 1) * itemSize + k, b = (i + 2) * itemSize + k, was = array[a]; array[a] = array[b]; array[b] = was; }
  shape.computeVertexNormals(); smooth(shape);
  return shape;
}
/** Flat triangles again as one smooth surface: every corner in the same place shares its light. */
function smooth(shape: T.BufferGeometry) {
  const place = shape.attributes.position, normal = shape.attributes.normal, sums = new Map<string, T.Vector3>(), key = (i: number) => [place.getX(i), place.getY(i), place.getZ(i)].map(v => Math.round(v * 5000)).join();
  for (let i = 0; i < place.count; i++) { const k = key(i), sum = sums.get(k) ?? at(); sum.add(at(normal.getX(i), normal.getY(i), normal.getZ(i))); sums.set(k, sum); }
  for (const sum of sums.values()) sum.normalize();
  for (let i = 0; i < place.count; i++) { const { x, y, z } = sums.get(key(i))!; normal.setXYZ(i, x, y, z); }
}

/** The jumper itself, cut to the figure in people.ts. */
export function garment(jumper: Jumper): { shape: T.BufferGeometry; material: T.Material } {
  const step = (y: number, from: number, to: number) => T.MathUtils.smoothstep(y, from, to);
  const trunk: Weigh = y => y < 1.03 ? [HIPS, SPINE, step(y, 0.93, 1.03)] : [SPINE, CHEST, step(y, 1.05, 1.17)];
  const pieces = [
    tube([[0.092, top], [0.15, 1.456], [0.186, 1.43], [0.207, 1.385], [0.214, 1.31], [0.209, 1.24], [0.197, 1.15], [0.19, 1.07], [0.193, 1], [0.202, 0.95], [0.198, 0.922], [0.186, 0.912], [0.184, bottom]], 0, 0.76, trunk, { from: 0, rows: body, wide: around }),
    // A rolled collar.
    tube([[0.074, 1.532], [0.096, 1.534], [0.104, 1.512], [0.102, 1.482], [0.1, 1.462]], 0, 0.95, () => [CHEST, CHEST, 0], { from: body + arm, rows: rib, wide: around }),
  ];
  for (const { sign, upper, lower } of sides)
    pieces.push(tube([[0, 1.432], [0.036, 1.424], [0.062, 1.396], [0.073, 1.35], [0.071, 1.28], [0.067, 1.18], [0.066, 1.09], [0.067, 1], [0.066, 0.94], [0.061, 0.914], [0.05, 0.903], [0.051, 0.85]], sign * 0.22, 1, y => [lower, upper, step(y, 1.04, 1.14)], { from: body, rows: arm, wide: sleeve }));
  return { shape: mergeGeometries(pieces), material: knit(jumper) };
}

type Wear = (joint: number, shape: T.BufferGeometry, material: T.Material, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void;
/** A soft pointed hat that tips over: rings along a bend, each smaller than the last. */
function pointed(wide: number, bend: T.Vector3[], stripes = false) {
  const curve = new T.CatmullRomCurve3(bend), many = 26, round = 28, spots: number[] = [], faces: number[] = [];
  for (let i = 0; i <= many; i++) {
    const t = i / many, middle = curve.getPoint(t), along = curve.getTangent(t), turn = new T.Quaternion().setFromUnitVectors(at(0, 1, 0), along), r = wide * (1 - t * 0.86) * (1 + (stripes ? 0 : 0.03 * Math.sin(t * 21)));
    for (let j = 0; j <= round; j++) { const a = j / round * Math.PI * 2, p = at(Math.cos(a) * r, 0, Math.sin(a) * r * 1.08).applyQuaternion(turn).add(middle); spots.push(p.x, p.y, p.z); }
  }
  for (let i = 0; i < many; i++) for (let j = 0; j < round; j++) { const a = i * (round + 1) + j, b = a + round + 1; faces.push(a, b, a + 1, a + 1, b, b + 1); }
  const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); shape.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(spots.length / 3 * 2), 2)); shape.setIndex(faces); shape.computeVertexNormals();
  return { shape, tip: bend[bend.length - 1] };
}
/** Fluff: a ball of many small balls. */
function fluff(size: number, many = 26) {
  return mergeGeometries(Array.from({ length: many }, (_, i) => { const y = 1 - (i + 0.5) / many * 2, a = i * 2.39996, r = Math.sqrt(1 - y * y); return new T.SphereGeometry(size * 0.42, 8, 6).translate(Math.cos(a) * r * size * 0.66, y * size * 0.66, Math.sin(a) * r * size * 0.66); }));
}
const brim = (wide: number, thick: number) => mergeGeometries(Array.from({ length: 34 }, (_, i) => { const a = i / 34 * Math.PI * 2; return new T.SphereGeometry(thick * (0.95 + 0.14 * Math.sin(i * 4.7)), 9, 7).translate(Math.cos(a) * wide, Math.sin(i * 2.3) * 0.002, Math.sin(a) * wide * 1.08); }));

/** What goes on their heads, and the nose on Echo's reindeer. */
export function extras({ wear: hat, base, trim, nose }: Jumper, wear: Wear) {
  const white = matte('#f7f5f0', 1), felt = (color: string) => matte(color, 0.95), gold = matte('#e6b13e', 0.25, 0.9);
  if (nose) for (const side of [1, -1]) wear(CHEST, new T.SphereGeometry(0.0165, 18, 14), lit('#ff2430', 2.1), 0, 1.475 - (20.9 / body) * (top - bottom) - 1.16, side * 0.166);
  if (hat === 'antlers') {
    const wood = matte('#8a5a32', 0.8);
    wear(HEAD, new T.TorusGeometry(0.142, 0.012, 10, 40, Math.PI), felt('#c3202f'), 0, 0.135, -0.004);
    for (const s of [1, -1]) {
      const branch = (points: [number, number, number][], thick: number) => wear(HEAD, new T.TubeGeometry(new T.CatmullRomCurve3(points.map(([x, y, z]) => at(s * x, y, z))), 18, thick, 9), wood);
      branch([[0.055, 0.262, -0.004], [0.078, 0.32, -0.004], [0.13, 0.36, -0.012], [0.148, 0.43, -0.02]], 0.0105); branch([[0.082, 0.325, -0.004], [0.075, 0.37, 0.004], [0.086, 0.41, 0.01]], 0.0085); branch([[0.13, 0.36, -0.012], [0.17, 0.372, -0.006], [0.19, 0.408, 0]], 0.008);
      for (const [x, y, z, r] of [[0.148, 0.43, -0.02, 0.0105], [0.086, 0.41, 0.01, 0.0085], [0.19, 0.408, 0, 0.008]]) wear(HEAD, new T.SphereGeometry(r, 10, 8), wood, s * x, y, z);
      // Soft ears under the antlers.
      wear(HEAD, new T.SphereGeometry(0.034, 16, 12).scale(1.25, 0.6, 0.45), felt('#b9793f'), s * 0.118, 0.262, 0, 0, 0, s * 0.35);
      wear(HEAD, new T.SphereGeometry(0.02, 12, 10).scale(1.25, 0.5, 0.4), felt('#f2b8b8'), s * 0.12, 0.262, 0.011, 0, 0, s * 0.35);
    }
  } else if (hat === 'beanie') {
    const wool = felt(trim), pale = felt('#e8eef8');
    wear(HEAD, new T.SphereGeometry(0.139, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.44).scale(0.95, 1.12, 1), wool, 0, 0.142, 0.002, -0.14);
    wear(HEAD, mergeGeometries(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2; return new T.CapsuleGeometry(0.0105, 0.03, 4, 8).translate(Math.cos(a) * 0.134, 0, Math.sin(a) * 0.141); })), pale, 0, 0.182, -0.002, -0.14);
    wear(HEAD, fluff(0.044), white, 0, 0.322, -0.024);
  } else if (hat === 'elf' || hat === 'santa') {
    const elf = hat === 'elf', { shape, tip } = pointed(0.118, elf ? [at(0, 0.196, -0.004), at(0, 0.285, -0.012), at(-0.03, 0.36, -0.022), at(-0.1, 0.4, -0.03), at(-0.165, 0.372, -0.03)] : [at(0, 0.196, -0.004), at(0.005, 0.28, -0.014), at(0.05, 0.345, -0.03), at(0.12, 0.345, -0.045), at(0.168, 0.272, -0.05), at(0.176, 0.205, -0.05)]);
    wear(HEAD, shape, felt(elf ? base : '#b91f2e'));
    if (elf) {
      wear(HEAD, new T.SphereGeometry(0.017, 14, 10), gold, tip.x - 0.008, tip.y - 0.008, tip.z);
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; wear(HEAD, new T.ConeGeometry(0.044, 0.062, 4).scale(1, 1, 0.3), felt('#c9303c'), Math.sin(a) * 0.121, 0.19, Math.cos(a) * 0.13 - 0.002, Math.PI, 0, 0); }
      wear(HEAD, new T.TorusGeometry(0.12, 0.011, 10, 40).rotateX(Math.PI / 2).scale(1, 1, 1.08), felt('#c9303c'), 0, 0.216, -0.003);
    } else {
      wear(HEAD, brim(0.113, 0.02), white, 0, 0.202, -0.002); wear(HEAD, fluff(0.034), white, tip.x, tip.y - 0.012, tip.z);
      // A beard worthy of the oldest one in the room.
      for (let row = 0; row < 5; row++) for (let i = 0; i <= 10 - row; i++) {
        const wide = 1.15 - row * 0.2, a = (i / (10 - row) - 0.5) * 2 * wide, r = 0.118 - row * 0.004;
        wear(HEAD, new T.SphereGeometry(0.0245 - row * 0.0012, 10, 8), white, Math.sin(a) * r * 0.95, 0.082 - row * 0.027 + Math.abs(a) * 0.03, Math.cos(a) * r + 0.012);
      }
      for (const s of [1, -1]) wear(HEAD, new T.SphereGeometry(0.022, 14, 10).scale(1.7, 0.72, 0.8), white, s * 0.031, 0.104, 0.137, 0, s * 0.3, s * -0.28);
    }
  } else {
    // A star for a star, on a band of tinsel.
    const spike = new T.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.03 : 0.07, a = i / 10 * Math.PI * 2 + Math.PI / 2; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
    wear(HEAD, new T.ExtrudeGeometry(spike, { depth: 0.012, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.008, bevelSegments: 2 }).translate(0, 0, -0.006), gold, 0, 0.362, -0.002);
    wear(HEAD, new T.CylinderGeometry(0.004, 0.004, 0.04, 8), gold, 0, 0.29, -0.004);
    wear(HEAD, mergeGeometries(Array.from({ length: 90 }, (_, i) => { const a = Math.PI * (0.06 + 0.88 * i / 89); return new T.ConeGeometry(0.0035, 0.034, 3).rotateX(i * 2.4).rotateY(i * 1.7).translate(Math.cos(a) * 0.14, Math.sin(a) * 0.146, 0); })), gold, 0, 0.135, -0.004);
  }
}
