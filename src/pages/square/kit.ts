import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HAND, held } from './arms';
import { ACTS, heading, type Act } from './ground';
import { haze, nowhere, thin, type Lights } from './light';
import { winter } from './season';
import { JOINT } from './wraps';

export type Paint = [r: number, g: number, b: number];
type Three = [x: number, y: number, z: number];
/** What a part is made of: painted, a lamp, something that shines, the sign, velvet, the lining of the cape, or crystal. */
export const PLAIN = 0, LAMP = 1, SHINE = 2, SIGN = 3, VELVET = 4, LINED = 5, CRYSTAL = 6;
export const GOLD: Paint = [0.62, 0.36, 0.08], NIGHT: Paint = [0.035, 0.02, 0.1], BLACK: Paint = [0.012, 0.012, 0.017], RED: Paint = [0.42, 0.012, 0.03], WARM: Paint = [3.4, 1.9, 0.75], STONE: Paint = [0.5, 0.47, 0.45], SNOW: Paint = [0.62, 0.68, 0.79], WHITE: Paint = [0.7, 0.68, 0.64], BRONZE: Paint = [0.36, 0.2, 0.075];
/** How high each of them stands: on a stage, on a plinth, on the stones. */
export const HIGH: Record<Act, number> = { magician: 0.16, statue: 0.45, mime: 0, crier: 0.3, juggler: 0.28, teller: 0.17 };
/** Where the hat for tips lies, before the performer who owns it, and the hat on the magician's table. */
export const JAR: Record<Act, Three> = { magician: [-1, 0.24, 1.35], statue: [0.52, 0.12, 0.86], mime: [0.85, 0.08, 0.7], crier: [0.62, 0.12, 0.72], juggler: [0.95, 0.12, 0.8], teller: [0.95, 0.3, 1.1] }, TABLE: Three = [0.4, 1.02, 0.72];

/** Collects shapes with their paint into one. */
export function box() {
  const parts: T.BufferGeometry[] = [];
  const put = (shape: T.BufferGeometry, paint: Paint, kind = PLAIN) => {
    const many = shape.attributes.position.count; if (!shape.index) shape.setIndex(Array.from({ length: many }, (_, i) => i));
    shape.setAttribute('paint', new T.Float32BufferAttribute(Array.from({ length: many }, () => [...paint, kind]).flat(), 4)); parts.push(shape); return shape;
  };
  return { put, parts };
}
export type Put = ReturnType<typeof box>['put'];
export const block = (x: number, y: number, z: number, w: number, h: number, d: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);
/** Cloth in folds, `wide` by `high`, hanging down from (0, 0). */
const folds = (wide: number, high: number, many: number, deep: number, fine: boolean) => {
  const shape = new T.PlaneGeometry(wide, high, many * (fine ? 8 : 5), 6).translate(0, -high / 2, 0), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) { const x = at.getX(i) / wide + 0.5, down = -at.getY(i) / high; at.setZ(i, Math.sin(x * many * Math.PI * 2 + 0.7 * Math.sin(x * 9)) * deep * (0.55 + 0.45 * down)); }
  shape.computeVertexNormals(); return shape;
};
/** A top hat, open end up or on a head. */
const topper = (put: Put, move: T.Matrix4, felt: Paint, band: Paint, round: number) => {
  put(new T.CylinderGeometry(0.112, 0.1, 0.19, round, 1, true).translate(0, 0.095, 0).applyMatrix4(move), felt, SHINE); put(new T.CircleGeometry(0.112, round).rotateX(-Math.PI / 2).translate(0, 0.19, 0).applyMatrix4(move), felt, SHINE);
  put(new T.CylinderGeometry(0.1035, 0.1015, 0.035, round, 1, true).translate(0, 0.022, 0).applyMatrix4(move), band);
  const rim = new T.RingGeometry(0.098, 0.172, round, 2).rotateX(-Math.PI / 2), at = rim.attributes.position; for (let i = 0; i < at.count; i++) at.setY(i, 0.02 * (Math.abs(at.getX(i)) / 0.17) ** 2.4); rim.computeVertexNormals(); put(rim.applyMatrix4(move), felt, SHINE);
};
const upside = (x: number, y: number, z: number, lean = 0) => new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.PI + lean, 0, lean * 0.6)).setPosition(x, y, z);
/** What people have given already. */
const coins = (put: Put, [x, y, z]: Three, r: number, many: number) => { for (let i = 0; i < many; i++) { const a = i * 2.4, far = Math.sqrt((i + 0.5) / many) * r; put(new T.CylinderGeometry(0.024, 0.024, 0.006, 14).rotateX(0.5 * Math.sin(i * 5)).rotateZ(0.5 * Math.cos(i * 7)).translate(x + Math.sin(a) * far, y + (i % 3) * 0.007, z + Math.cos(a) * far), GOLD, SHINE); } };

/** What the signs say, one under the other in one picture. */
const SIGNS: [string, string][] = [['MAGIC', 'The Great Riftini'], ['FORTUNES', 'Madame Rosa sees all'], ['HOT CHOCOLATE', 'Mind the cream'], ['CHESTNUTS', 'Hot from the fire'], ['DOUGHNUTS', 'Six is a portion'], ['SCOOTERS', 'Tap to ride. Free for everyone']];
/** A plane with one of them on it. */
const lettered = (which: number, wide: number) => { const shape = new T.PlaneGeometry(wide, wide * 0.19), uv = shape.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (which + 1 - uv.getY(i)) / SIGNS.length); return shape; };
/** A sign on a board of its own. */
export const board = (put: Put, which: number, x: number, y: number, z: number, wide: number, paint: Paint) => { put(block(x, y, z, wide + 0.1, wide * 0.19 + 0.1, 0.05), paint); for (const side of [-1, 1]) put(block(x, y + side * (wide * 0.095 + 0.05), z + 0.01, wide + 0.12, 0.025, 0.06), GOLD, SHINE); put(lettered(which, wide).translate(x, y, z + 0.03), [1, 1, 1], SIGN); };

/** What stands still, each act looking along z from the middle of nowhere. */
function build(fine: boolean): Record<Act, T.BufferGeometry> {
  const round = fine ? 28 : 16, made = {} as Record<Act, T.BufferGeometry>;
  const act = (name: Act, make: (put: Put) => void) => { const { put, parts } = box(); make(put); made[name] = mergeGeometries(parts); parts.forEach(part => part.dispose()); };
  act('magician', put => {
    const floor = HIGH.magician, jar = JAR.magician;
    put(new T.CylinderGeometry(1.95, 2.02, floor, round * 2).translate(0, floor / 2, 0), NIGHT); put(new T.TorusGeometry(1.97, 0.022, 6, round * 2).rotateX(Math.PI / 2).translate(0, floor - 0.02, 0), GOLD, SHINE);
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; put(new T.SphereGeometry(0.026, 8, 6).translate(Math.sin(a) * 2.0, floor - 0.075, Math.cos(a) * 2.0), WARM, LAMP); }
    // The curtain between two posts, tied back drapes before it, and the sign over the top.
    for (const side of [-1, 1]) {
      put(new T.CylinderGeometry(0.045, 0.055, 2.75, 12).translate(side * 1.34, floor + 1.37, -0.95), GOLD, SHINE); put(new T.SphereGeometry(0.085, 14, 10).translate(side * 1.34, floor + 2.8, -0.95), GOLD, SHINE);
      const drape = folds(0.62, 2.12, 4, 0.045, fine), at = drape.attributes.position;
      for (let i = 0; i < at.count; i++) { const down = -at.getY(i) / 2.12, pinch = 1 - 0.68 * Math.exp(-(((down - 0.58) / 0.2) ** 2)); at.setX(i, side * (1.27 - (0.31 - side * at.getX(i)) * pinch)); at.setZ(i, at.getZ(i) - 0.8); at.setY(i, at.getY(i) + floor + 2.2); }
      drape.computeVertexNormals(); put(drape, GOLD, VELVET); put(new T.TorusGeometry(0.1, 0.014, 6, 16).rotateX(Math.PI / 2).translate(side * 1.17, floor + 0.98, -0.8), GOLD, SHINE);
    }
    put(folds(2.6, 2.2, 15, 0.038, fine).translate(0, floor + 2.24, -0.98), RED, VELVET);
    put(block(0, floor + 2.52, -0.95, 2.9, 0.66, 0.09), NIGHT); put(lettered(0, 2.74).translate(0, floor + 2.52, -0.9), [1, 1, 1], SIGN);
    for (let i = 0; i < 34; i++) { const along = i / 34 * 7.0, [x, y] = along < 2.86 ? [-1.43 + along, 0.31] : along < 3.5 ? [1.43, 0.31 - (along - 2.86)] : along < 6.36 ? [1.43 - (along - 3.5), -0.31] : [-1.43, -0.31 + (along - 6.36)]; put(new T.SphereGeometry(0.03, 8, 6).translate(x, floor + 2.52 + y, -0.885), WARM, LAMP); }
    if (winter) put(new T.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.42, 0.075, 0.075).translate(0, floor + 2.84, -0.95), SNOW);
    // The table under a cloth with a gold hem.
    const [tx, ty, tz] = TABLE, top = floor + ty - 0.19, cloth = new T.CylinderGeometry(0.25, 0.36, 0.8, 48, 5, true), at = cloth.attributes.position;
    for (let i = 0; i < at.count; i++) { const down = 0.5 - at.getY(i) / 0.8, a = Math.atan2(at.getX(i), at.getZ(i)), r = 1 + 0.13 * down * Math.sin(a * 9); at.setX(i, at.getX(i) * r); at.setZ(i, at.getZ(i) * r); }
    cloth.computeVertexNormals(); put(cloth.translate(tx, top - 0.4, tz), NIGHT, VELVET); put(new T.CylinderGeometry(0.255, 0.255, 0.016, round).translate(tx, top, tz), NIGHT); put(new T.TorusGeometry(0.254, 0.009, 6, round).rotateX(Math.PI / 2).translate(tx, top, tz), GOLD, SHINE);
    topper(put, upside(tx, floor + ty, tz), BLACK, RED, round); topper(put, upside(jar[0], floor + 0.195, jar[2], 0.1), BLACK, GOLD, round); coins(put, [jar[0], floor + 0.165, jar[2]], 0.078, 20);
  });
  act('teller', put => {
    const floor = HIGH.teller, [x, y, z] = JAR.teller, DEEP: Paint = [0.13, 0.02, 0.24], WINE: Paint = [0.3, 0.015, 0.11], SIDES = 12, WIDE = 1.5, TALL = 2.15, TOP = 3.35;
    put(new T.CylinderGeometry(WIDE + 0.25, WIDE + 0.3, 0.05, round * 2).translate(0, floor - 0.02, 0), DEEP);
    // A round tent with the front drawn aside: every other panel in another colour, and points along the edge of the roof.
    for (let i = 0; i < SIDES; i++) {
      const a = (i + 0.5) / SIDES * Math.PI * 2, open = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.9, paint = i % 2 ? DEEP : WINE, wide = 2 * WIDE * Math.tan(Math.PI / SIDES), turn = new T.Matrix4().makeRotationY(a);
      if (!open) put(folds(wide * 1.03, TALL, 3, 0.03, fine).translate(0, TALL + floor, WIDE).applyMatrix4(turn), paint, VELVET);
      const reach = WIDE + 0.22, half = reach * Math.tan(Math.PI / SIDES), roof = new T.BufferGeometry(); roof.setAttribute('position', new T.Float32BufferAttribute([-half, 0, reach, half, 0, reach, 0.05, TOP - TALL, 0.05, -half, 0, reach, 0.05, TOP - TALL, 0.05, -0.05, TOP - TALL, 0.05], 3)); roof.setAttribute('uv', new T.Float32BufferAttribute(new Array(12).fill(0), 2)); roof.computeVertexNormals();
      put(roof.translate(0, TALL + floor, 0).applyMatrix4(turn), paint, VELVET);
      const flag = new T.BufferGeometry(); flag.setAttribute('position', new T.Float32BufferAttribute([-half, 0, reach + 0.005, 0, -0.3, reach + 0.005, half, 0, reach + 0.005], 3)); flag.setAttribute('uv', new T.Float32BufferAttribute(new Array(6).fill(0), 2)); flag.computeVertexNormals(); put(flag.translate(0, TALL + floor, 0).applyMatrix4(turn), i % 2 ? GOLD : DEEP, VELVET);
      put(new T.SphereGeometry(0.028, 8, 6).translate(0, TALL + floor - 0.31, reach + 0.005).applyMatrix4(turn), WARM, LAMP);
      put(new T.CylinderGeometry(0.014, 0.014, half * 2, 6).rotateZ(Math.PI / 2).translate(0, TALL + floor, reach).applyMatrix4(turn), GOLD, SHINE);
    }
    for (const side of [-1, 1]) { const a = side * 0.9, px = Math.sin(a) * (WIDE + 0.05), pz = Math.cos(a) * (WIDE + 0.05); put(new T.CylinderGeometry(0.035, 0.04, TALL, 10).translate(px, floor + TALL / 2, pz), GOLD, SHINE); }
    put(new T.SphereGeometry(0.09, 14, 10).translate(0, TOP + floor + 0.06, 0), GOLD, SHINE);
    { const moon = new T.TorusGeometry(0.15, 0.035, 8, 24, Math.PI * 1.35).rotateZ(Math.PI * 0.82).translate(0, TOP + floor + 0.31, 0); put(moon, WARM, LAMP); }
    if (winter) put(new T.ConeGeometry(0.55, 0.38, SIDES, 1, true).translate(0, TOP + floor - 0.17, 0), SNOW);
    board(put, 1, 0, TALL + floor + 0.13, WIDE + 0.27, 1.9, DEEP);
    // Her table: a cloth to the ground, the ball on a stand of gold, cards and two candles.
    const top = floor + 0.9, tz = 0.58, cloth = new T.CylinderGeometry(0.44, 0.56, 0.9, 64, 5, true), at = cloth.attributes.position;
    for (let i = 0; i < at.count; i++) { const down = 0.5 - at.getY(i) / 0.9, a = Math.atan2(at.getX(i), at.getZ(i)), r = 1 + 0.09 * down * Math.sin(a * 13); at.setX(i, at.getX(i) * r); at.setZ(i, at.getZ(i) * r); }
    cloth.computeVertexNormals(); put(cloth.translate(0, top - 0.45, tz), WINE, VELVET); put(new T.CylinderGeometry(0.445, 0.445, 0.018, round * 2).translate(0, top, tz), WINE); put(new T.TorusGeometry(0.443, 0.01, 6, round * 2).rotateX(Math.PI / 2).translate(0, top, tz), GOLD, SHINE);
    put(new T.LatheGeometry([[0.1, 0], [0.09, 0.02], [0.05, 0.035], [0.075, 0.07]].map(([r, h]) => new T.Vector2(r, h)), 20).translate(0, top, tz - 0.08), GOLD, SHINE); put(new T.SphereGeometry(0.135, 28, 20).translate(0, top + 0.19, tz - 0.08), [0.5, 0.25, 1], CRYSTAL);
    for (const [cx, cz, lean] of [[-0.14, 0.26, 0.3], [0, 0.3, 0], [0.14, 0.26, -0.3]]) { put(new T.BoxGeometry(0.1, 0.005, 0.16).rotateY(lean).translate(cx, top + 0.014, tz + cz), WHITE); put(new T.BoxGeometry(0.078, 0.006, 0.136).rotateY(lean).translate(cx, top + 0.015, tz + cz), DEEP); put(new T.CylinderGeometry(0.02, 0.02, 0.007, 5).translate(cx, top + 0.016, tz + cz), GOLD, SHINE); }
    for (const side of [-1, 1]) { put(new T.CylinderGeometry(0.022, 0.026, side < 0 ? 0.14 : 0.1, 12).translate(side * 0.33, top + (side < 0 ? 0.08 : 0.06), tz + 0.08), WHITE); put(new T.SphereGeometry(0.016, 8, 8).scale(0.8, 1.9, 0.8).translate(side * 0.33, top + (side < 0 ? 0.185 : 0.145), tz + 0.08), [5, 2.6, 0.8], LAMP); }
    // A stool with a hat on it, for whoever liked what they heard.
    put(new T.CylinderGeometry(0.17, 0.17, 0.04, round).translate(x, y + 0.07, z), GOLD); for (const a of [0.5, 2.6, 4.7]) put(new T.CylinderGeometry(0.015, 0.018, y + 0.08, 8).translate(x + Math.sin(a) * 0.12, (y + 0.08) / 2, z + Math.cos(a) * 0.12), [0.14, 0.06, 0.02]);
    topper(put, upside(x, y + 0.285, z, 0.08), DEEP, GOLD, round); coins(put, [x, y + 0.255, z], 0.078, 17);
  });
  act('juggler', put => {
    const high = HIGH.juggler, [x, , z] = JAR.juggler, TEAL: Paint = [0.02, 0.2, 0.3];
    // A tub from the circus, in red and cream with a gold edge, and a few balls to spare.
    for (let i = 0; i < 16; i++) put(new T.CylinderGeometry(0.58, 0.68, high - 0.05, 3, 1, true, i / 16 * Math.PI * 2, Math.PI / 8).translate(0, high / 2 - 0.02, 0), i % 2 ? RED : WHITE);
    put(new T.CylinderGeometry(0.62, 0.62, 0.05, round * 2).translate(0, high - 0.025, 0), TEAL); put(new T.TorusGeometry(0.62, 0.016, 6, round * 2).rotateX(Math.PI / 2).translate(0, high - 0.025, 0), GOLD, SHINE); put(new T.TorusGeometry(0.685, 0.02, 6, round * 2).rotateX(Math.PI / 2).translate(0, 0.02, 0), GOLD, SHINE);
    for (const [bx, bz, paint] of [[-0.92, 0.42, RED], [-1.06, 0.55, GOLD], [-0.9, 0.6, TEAL]] as const) put(new T.SphereGeometry(0.075, 16, 12).translate(bx, 0.075, bz), [...paint], SHINE);
    topper(put, upside(x, 0.195, z, 0.08), BLACK, RED, round); coins(put, [x, 0.165, z], 0.078, 15);
  });
  act('crier', put => {
    const high = HIGH.crier, [x, , z] = JAR.crier, WOOD: Paint = [0.2, 0.095, 0.035], DARK: Paint = [0.1, 0.045, 0.02];
    // A crate to stand on, with his trade painted on a rope that hangs across it.
    for (let i = 0; i < 5; i++) put(block(0, high - 0.02, (i - 2) * 0.172, 0.86, 0.04, 0.16), i % 2 ? WOOD : [0.24, 0.115, 0.045]);
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) { put(block(0, 0.06 + i * 0.13, side * 0.415, 0.84, 0.1, 0.022), WOOD); put(block(side * 0.415, 0.06 + i * 0.13, 0, 0.022, 0.1, 0.84), WOOD); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(block(sx * 0.395, 0.13, sz * 0.395, 0.07, 0.26, 0.07), DARK);
    if (winter) for (const side of [-1, 1]) put(new T.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.4, 0.03, 0.05).translate(0, 0, side * 0.45), SNOW);
    topper(put, upside(x, 0.195, z, 0.08), BLACK, RED, round); coins(put, [x, 0.165, z], 0.078, 16);
  });
  act('statue', put => {
    const high = HIGH.statue, [x, , z] = JAR.statue;
    put(block(0, 0.05, 0, 1.12, 0.1, 1.12), STONE); put(block(0, high / 2 + 0.03, 0, 0.9, high - 0.12, 0.9), STONE); put(block(0, high - 0.04, 0, 1, 0.08, 1), STONE); put(block(0, 0.24, 0.452, 0.5, 0.15, 0.012), BRONZE, SHINE);
    if (winter) for (const [sx, sz, long, turn] of [[0, 0.525, 1, 0], [0, -0.525, 1, 0], [0.525, 0, 1, 1], [-0.525, 0, 1, 1]]) put(new T.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(long * 0.52, 0.035, 0.05).rotateY(turn * Math.PI / 2).translate(sx, 0.1, sz), SNOW);
    topper(put, upside(x, 0.195, z, 0.08), BRONZE, BLACK, round); coins(put, [x, 0.165, z], 0.078, 18);
  });
  act('mime', put => {
    const [x, , z] = JAR.mime;
    // Her striped case lies open, lined in red, with what people threw in.
    const turn = new T.Matrix4().makeRotationY(-0.22).setPosition(x, 0, z), lid = new T.Matrix4().makeRotationX(-0.3).setPosition(0, 0.12, -0.21), wide = 0.66, deep = 0.42;
    const part = (shape: T.BufferGeometry, paint: Paint, kind = PLAIN, up = false) => put((up ? shape.applyMatrix4(lid) : shape).applyMatrix4(turn), paint, kind);
    for (let i = 0; i < 8; i++) { const at = (i - 3.5) * wide / 8, paint = i % 2 ? BLACK : WHITE; for (const side of [-1, 1]) part(block(at, 0.06, side * deep / 2, wide / 8, 0.12, 0.018), paint); part(block(at, deep / 2, -0.05, wide / 8, deep, 0.018), paint, PLAIN, true); for (const y of [0.009, deep - 0.009]) part(block(at, y, -0.01, wide / 8, 0.018, 0.08), paint, PLAIN, true); }
    for (const side of [-1, 1]) { part(block(side * wide / 2, 0.06, 0, 0.018, 0.12, deep + 0.018), BLACK); part(block(side * wide / 2, deep / 2, -0.01, 0.018, deep, 0.08), BLACK, PLAIN, true); part(block(side * 0.2, 0.075, deep / 2 + 0.012, 0.045, 0.05, 0.012), GOLD, SHINE); }
    part(block(0, 0.022, 0, wide - 0.02, 0.02, deep - 0.02), RED, VELVET); part(block(0, deep / 2, -0.036, wide - 0.02, deep - 0.02, 0.012), RED, VELVET, true); part(new T.TorusGeometry(0.055, 0.011, 6, 14, Math.PI).rotateX(Math.PI / 2).translate(0, 0.07, deep / 2 + 0.012), RED);
    for (const [cx, cz, r, many] of [[-0.12, 0.03, 0.12, 22], [0.13, -0.03, 0.11, 18], [0.02, 0.1, 0.08, 9]]) { const spot = new T.Vector3(cx, 0.03, cz).applyMatrix4(turn); coins(put, [spot.x, spot.y, spot.z], r, many); }
  });
  return made;
}

/** The signs over the stands. */
function sign() {
  const art = document.createElement('canvas'), pen = art.getContext('2d'); art.width = 1024; art.height = 194 * SIGNS.length; const map = new T.CanvasTexture(art); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const paint = () => {
    if (!pen) return;
    SIGNS.forEach(([name, below], row) => {
      const y = row * 194; pen.shadowBlur = 0; pen.fillStyle = '#1a0f3d'; pen.fillRect(0, y, 1024, 194); pen.textBaseline = 'middle'; pen.textAlign = 'center'; pen.fillStyle = '#ffd98a'; pen.shadowColor = '#ff9d2e'; pen.shadowBlur = 16;
      pen.letterSpacing = name.length > 6 ? '10px' : '26px'; let size = 104; do pen.font = `800 ${size}px Manrope, system-ui`; while (pen.measureText(name).width > 690 && (size -= 4) > 40); pen.fillText(name, name.length > 6 ? 517 : 525, y + 74); pen.letterSpacing = '4px'; pen.font = '600 40px Manrope, system-ui'; pen.shadowBlur = 6; pen.fillStyle = '#fff1d2'; pen.fillText(below, 514, y + 157);
      for (const x of [name.length > 6 ? 90 : 130, name.length > 6 ? 934 : 894]) for (const [dx, dy, r] of [[0, 74, 34], [-62, 128, 15], [58, 32, 13]]) { pen.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, far = i % 2 ? r * 0.34 : r; pen.lineTo(x + dx + Math.sin(a) * far, y + dy - Math.cos(a) * far); } pen.fillStyle = '#ffd98a'; pen.fill(); }
    });
    map.needsUpdate = true;
  };
  paint(); void document.fonts?.load('800 104px Manrope').then(paint).catch(() => undefined); return map;
}

/** The stands of the street performers and the hats for tips. One mesh for all of it. */
export function kit(light: Lights, time: { value: number }, fine: boolean, more: { part: T.BufferGeometry; at: { x: number; z: number; face: number } }[] = []) {
  const parts = build(fine), all = [...(Object.keys(ACTS) as Act[]).map(name => ({ part: parts[name], at: ACTS[name] })), ...more].map(({ part, at }) => {
    const { warm, from } = light.at(at.x, at.z, nowhere()), many = part.attributes.position.count; part.rotateY(heading(at)).translate(at.x, 0, at.z);
    part.setAttribute('warm', new T.Float32BufferAttribute(Array.from({ length: many }, () => [warm.r, warm.g, warm.b]).flat(), 3)); part.setAttribute('from', new T.Float32BufferAttribute(Array.from({ length: many }, () => from.toArray()).flat(), 3)); return part;
  });
  const mesh = new T.Mesh(mergeGeometries(all), surface(light, time)); mesh.frustumCulled = false; return mesh;
}

/** What all stands are painted with. With `spots`, each part of the mesh goes to a place of its own, and w says how far it has fallen over. */
export function surface(light: Lights, time: { value: number }, spots?: { value: T.Vector4[] }) {
  return new T.ShaderMaterial({
    uniforms: { flash: light.flash, time, map: { value: sign() }, ...(spots ? { spots } : {}) }, side: T.DoubleSide,
    vertexShader: spots ? `attribute vec4 paint; attribute vec3 warm, from; attribute float man; uniform vec4 spots[${spots.value.length}]; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying vec2 vUv;
      void main() { vec4 to = spots[int(man + .5)]; float c = cos(to.w), s = sin(to.w); mat3 fall = mat3(c, s, 0., -s, c, 0., 0., 0., 1.); vAt = fall * position + to.xyz + vec3(0., .025 * s, 0.); vN = fall * normal; vPaint = paint; vWarm = warm; vFrom = from; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }` : 'attribute vec4 paint; attribute vec3 warm, from; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying vec2 vUv; void main() { vAt = position; vN = normal; vPaint = paint; vWarm = warm; vFrom = from; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 flash; uniform float time; uniform sampler2D map; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying vec2 vUv; ${haze} ${thin}
      void main() {
        if (thin(vAt, .7, 1.8)) discard;
        float kind = vPaint.a; if (kind > .5 && kind < 1.5) { gl_FragColor = vec4(hazy(vPaint.rgb * (.72 + .4 * sin(time * 5. - (vAt.x + vAt.z) * 5.)), vAt), 1.); return; }
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), l = normalize(vFrom), base = vPaint.rgb; if (dot(n, v) < 0.) n = -n;
        if (kind > 2.5 && kind < 3.5) { vec3 lit = texture2D(map, vUv).rgb; gl_FragColor = vec4(hazy(lit * lit * 1.5 + lit * .12, vAt), 1.); return; }
        if (kind > 5.5) {
          // Something moves inside the crystal.
          vec3 q = n * 2.4 + v * 1.3; float mist = 0.; for (int i = 0; i < 4; i++) { q += .55 * sin(q.yzx * 1.7 + time * vec3(.5, -.37, .43)); mist += sin(q.x * 1.9 + q.y) * .25; } float edge_ = pow(1. - max(dot(n, v), 0.), 2.);
          vec3 glow = mix(vec3(.16, .05, .5), vec3(.35, .75, 1.5), .5 + .5 * mist) + vec3(1.2, .5, 1.5) * pow(max(mist, 0.), 3.) + vec3(.9, .7, 1.4) * edge_; vec3 r = reflect(-v, n);
          gl_FragColor = vec4(hazy(glow * (.85 + .15 * sin(time * 1.9)) + vec3(1.5, 1.2, .9) * pow(max(dot(r, normalize(vec3(.3, .8, .4))), 0.), 60.), vAt), 1.); return;
        }
        float rim = pow(1. - max(dot(n, v), 0.), 3.), lit = max(dot(n, l) * .62 + .38, 0.), close = smoothstep(0., .5, vAt.y);
        vec3 lamp = vWarm * 1.6 * lit + vec3(.2, .22, .38) * (.6 + .4 * n.y) + flash * .7, r = reflect(-v, n);
        vec3 c = base * lamp * (.6 + .4 * close);
        if (kind > 3.5) c += base * vWarm * rim * 1.6; else c += (kind > 1.5 ? base * 3. + .03 : vec3(.05)) * (vWarm * pow(max(dot(r, l), 0.), 18.) + vec3(.3, .22, .3) * smoothstep(.0, .9, r.y) * step(1.5, kind) + vec3(.15, .1, .14) * rim);
        gl_FragColor = vec4(hazy(c, vAt), 1.);
      }`,
  });
}

const HIPS = 0, CHEST = 3, HEAD = 5, WHOSE = Object.keys(ACTS) as Act[];
/** The left hand is the right one in a mirror. */
const OTHER = HAND - 11;
/** Who wears what: where the middle of the head is under the hat, and which bone carries it. */
type Worn = Record<Act, { row: number; crown: Three; wide: number }>;
/** What they have on: a top hat, a cape, a bow tie and a wand, a hat of bronze, a beret, and the crier's hat, tails, bell and scroll. It moves with the bones, as a scarf does. */
export function worn(who: Worn, shared: Record<string, T.IUniform>, fine: boolean) {
  const { put, parts } = box(), round = fine ? 28 : 16, hold: number[] = []; let own: Act = 'magician', bone = HEAD;
  const add: Put = (shape, paint, kind) => { put(shape, paint, kind); for (let i = 0; i < shape.attributes.position.count; i++) hold.push(who[own].row, bone, WHOSE.indexOf(own), own === 'magician' && bone === HAND ? 1 : 0); return shape; };
  const head = (lean: number, tilt = 0) => { const { crown, wide } = who[own]; return new T.Matrix4().makeRotationFromEuler(new T.Euler(lean, 0, tilt)).scale(new T.Vector3(wide, 1, wide * 1.14)).setPosition(...crown); };
  topper(add, head(-0.1), BLACK, RED, round);
  bone = CHEST;
  const wide = 18, cape = new T.PlaneGeometry(1, 1, wide, 10), at = cape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    // Round the shoulders at the top, wide and in folds at the hem.
    const u = at.getX(i) * 2, down = 0.5 - at.getY(i), a = u * (1.5 - 0.25 * down), r = T.MathUtils.lerp(0.085, 0.27, T.MathUtils.smoothstep(down, 0, 0.16)) + 0.17 * down + 0.02 * down * Math.sin(u * 15);
    at.setXYZ(i, Math.sin(a) * r * 1.12, 1.525 - 0.075 * T.MathUtils.smoothstep(down, 0, 0.16) - 1.05 * down, -Math.cos(a) * r * 0.8 - 0.02);
  }
  cape.computeVertexNormals(); add(cape, BLACK, LINED);
  const collar = new T.CylinderGeometry(0.135, 0.092, 0.12, 20, 2, true, Math.PI * 0.42, Math.PI * 1.16).translate(0, 1.57, -0.015); add(collar, BLACK, LINED);
  for (const side of [-1, 1]) add(new T.ConeGeometry(0.03, 0.062, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.45).rotateZ(side * Math.PI / 2).translate(side * 0.032, 1.478, 0.108), RED, SHINE); add(new T.SphereGeometry(0.012, 8, 6).translate(0, 1.478, 0.112), RED, SHINE);
  bone = HAND;
  const { wrist, along, palm, side } = held[1], wand = new T.Matrix4().makeBasis(side, along.clone().addScaledVector(side, 0.25).normalize(), palm).setPosition(wrist.clone().addScaledVector(along, 0.1).addScaledVector(palm, 0.03));
  add(new T.CylinderGeometry(0.0065, 0.0065, 0.36, 8).translate(0, 0.13, 0).applyMatrix4(wand), BLACK, SHINE); for (const y of [-0.05, 0.31]) add(new T.CylinderGeometry(0.0075, 0.0075, 0.05, 8).translate(0, y, 0).applyMatrix4(wand), WHITE);
  own = 'statue'; bone = HEAD; topper(add, head(-0.06, 0.05), BRONZE, [0.15, 0.08, 0.03], round);
  own = 'mime'; const beret = new T.SphereGeometry(0.135, round, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1.06, 0.46, 1.06).translate(0, 0.045, 0), cloth = head(-0.16, 0.2); add(beret.applyMatrix4(cloth), RED); add(new T.CylinderGeometry(0.006, 0.008, 0.03, 6).translate(0, 0.115, 0).applyMatrix4(cloth), RED);
  own = 'teller'; {
    // A scarf round her hair with coins along it, and rings in her ears.
    bone = HEAD; const { crown: [, top, back] } = who.teller, SCARF: Paint = [0.34, 0.02, 0.12], COIN: Paint = [0.8, 0.5, 0.12], tilt = new T.Matrix4().makeRotationX(-0.16).setPosition(0, top + 0.095, back);
    add(new T.TorusGeometry(0.118, 0.022, 8, 40).scale(1, 1.12, 1.7).rotateX(Math.PI / 2).applyMatrix4(tilt), SCARF);
    for (let i = -4; i <= 4; i++) { const a = i * 0.24; add(new T.CylinderGeometry(0.0095, 0.0095, 0.003, 10).rotateX(Math.PI / 2).rotateY(a).translate(Math.sin(a) * 0.141, -0.03, Math.cos(a) * 0.155).applyMatrix4(tilt), COIN, SHINE); }
    for (const side of [-1, 1]) add(new T.TorusGeometry(0.022, 0.003, 6, 20).rotateY(0.4 * side).translate(side * 0.084, top - 0.09, 0.005), COIN, SHINE);
    bone = CHEST; for (const [r, y] of [[0.085, 1.44], [0.105, 1.42]]) for (let i = -5; i <= 5; i++) { const a = i * 0.2; add(new T.SphereGeometry(0.0085, 8, 6).translate(Math.sin(a) * r, y - 0.05 * Math.cos(a * 1.5), 0.05 + Math.cos(a) * r * 0.75), i % 2 ? COIN : RED, SHINE); }
  }
  own = 'juggler'; { bone = CHEST; const ruff = new T.TorusGeometry(0.105, 0.045, 8, 72), at = ruff.attributes.position; for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getY(i), at.getX(i)); at.setZ(i, at.getZ(i) * 0.75 + 0.016 * Math.sin(a * 18)); } ruff.computeVertexNormals(); add(ruff.rotateX(Math.PI / 2 - 0.18).translate(0, 1.535, -0.005), WHITE); }
  own = 'crier'; {
    // Three corners turned up, with gold along the edge.
    const top = head(-0.08), brim = (r: number, a: number) => 0.015 + 0.105 * T.MathUtils.smoothstep(r, 0.1, 0.2) * (0.35 + 0.65 * Math.abs(Math.cos(a * 1.5)) ** 0.7), GOLDEN: Paint = [0.75, 0.45, 0.1];
    put(new T.SphereGeometry(0.108, round, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.95, 1).translate(0, 0.01, 0).applyMatrix4(top), BLACK);
    for (let i = 0; i < parts[parts.length - 1].attributes.position.count; i++) hold.push(who.crier.row, HEAD, WHOSE.indexOf('crier'), 0);
    bone = HEAD;
    for (const [inner, outer, paint] of [[0.1, 0.19, BLACK], [0.186, 0.197, GOLDEN]] as const) { const rim = new T.RingGeometry(inner, outer, 48, 4).rotateX(-Math.PI / 2), at = rim.attributes.position; for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z), up = brim(r, a), in_ = 1 - 0.28 * (up / 0.12); at.setXYZ(i, x * in_, up, z * in_); } rim.computeVertexNormals(); add(rim.applyMatrix4(top), [...paint], paint === GOLDEN ? SHINE : PLAIN); }
    add(new T.SphereGeometry(0.018, 8, 6).translate(-0.1, 0.085, 0.085).applyMatrix4(top), RED);
    // White lace at the neck.
    bone = CHEST; for (let i = 0; i < 3; i++) add(new T.SphereGeometry(1, 12, 8).scale(0.032 + i * 0.011, 0.034, 0.02).translate(0, 1.5 - i * 0.042, 0.108 + i * 0.008), WHITE);
    // The tails of the coat, open at the front.
    bone = HIPS; const COAT: Paint = [0.36, 0.012, 0.02];
    for (const [from, to, paint] of [[0, 1, COAT], [0.955, 1.005, GOLDEN]] as const) { const tails = new T.PlaneGeometry(1, 1, 32, 6), at = tails.attributes.position; for (let i = 0; i < at.count; i++) { const u = at.getX(i) * 2, down = T.MathUtils.lerp(from, to, 0.5 - at.getY(i)), a = Math.PI + u * (2.55 - 0.3 * down), r = 0.172 + 0.1 * down + 0.014 * down * Math.sin(u * 19) + (paint === COAT ? 0 : 0.003); at.setXYZ(i, Math.sin(a) * r * 1.12, 1.03 - 0.5 * down, Math.cos(a) * r * 0.92 - 0.01); } tails.computeVertexNormals(); add(tails, [...paint], paint === COAT ? PLAIN : SHINE); }
    // The bell hangs out of the fist by its handle, upside down when the arm is up.
    const grip = (x: number) => new T.Matrix4().makeBasis(side.clone().multiplyScalar(x), along, palm).setPosition(wrist.clone().addScaledVector(along, 0.085).addScaledVector(palm, 0.03)), bell = grip(1).multiply(new T.Matrix4().makeRotationZ(-1.25));
    bone = HAND; add(new T.CylinderGeometry(0.013, 0.016, 0.13, 10).translate(0, 0.03, 0).applyMatrix4(bell), [0.12, 0.05, 0.02]);
    add(new T.LatheGeometry([[0.012, 0.09], [0.03, 0.1], [0.042, 0.13], [0.047, 0.18], [0.06, 0.215], [0.078, 0.235], [0.07, 0.236], [0.05, 0.205], [0.038, 0.14], [0.01, 0.11]].map(([r, y]) => new T.Vector2(r, y)), round).applyMatrix4(bell), GOLDEN, SHINE); add(new T.SphereGeometry(0.017, 10, 8).translate(0, 0.225, 0).applyMatrix4(bell), [0.1, 0.06, 0.03], SHINE);
    // The scroll in the other hand, curled at both ends.
    bone = OTHER; const PAPER: Paint = [0.72, 0.62, 0.42], roll = (shape: T.BufferGeometry) => { shape.applyMatrix4(grip(1)); const at = shape.attributes.position, n = shape.attributes.normal; for (let i = 0; i < at.count; i++) { at.setX(i, -at.getX(i)); n.setX(i, -n.getX(i)); } return shape; };
    const sheet = new T.PlaneGeometry(0.24, 0.42, 1, 14), on_ = sheet.attributes.position; for (let i = 0; i < on_.count; i++) on_.setZ(i, 0.025 * Math.cos(on_.getY(i) * 7)); sheet.computeVertexNormals(); add(roll(sheet.translate(0, 0.06, 0.02)), PAPER);
    for (const y of [-0.15, 0.27]) { add(roll(new T.CylinderGeometry(0.02, 0.02, 0.245, 12).rotateZ(Math.PI / 2).translate(0, y, 0.025)), PAPER); add(roll(new T.CylinderGeometry(0.009, 0.009, 0.31, 8).rotateZ(Math.PI / 2).translate(0, y, 0.025)), [0.12, 0.05, 0.02]); }
    for (let i = 0; i < 7; i++) add(roll(new T.PlaneGeometry(i === 6 ? 0.09 : 0.17, 0.008).translate(i === 6 ? -0.04 : 0, 0.2 - i * 0.045, 0.049)), [0.05, 0.03, 0.02]);
  }
  const shape = mergeGeometries(parts); shape.setAttribute('hold', new T.Float32BufferAttribute(hold.flatMap((_, i) => i % 4 ? [] : [hold[i], hold[i + 1]]), 2)); shape.setAttribute('whose', new T.Float32BufferAttribute(hold.flatMap((_, i) => i % 4 ? [] : [hold[i + 2], hold[i + 3]]), 2));
  const on = { value: WHOSE.map(() => 1) }, wands = { value: 0 };
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { ...shared, on, wand: wands }, side: T.DoubleSide,
    vertexShader: `${JOINT} uniform float on[${WHOSE.length}]; uniform float wand; attribute vec4 paint; attribute vec2 whose; varying vec3 vAt, vN; varying vec4 vPaint; flat varying int vRow;
      void main() {
        int bone = int(hold.y); vec3 p = pose(cell(1)), was_ = pose(cell(2)); vec4 stand = cell(0), q = swing(p, bone); float was = cell(10).x, low = smoothstep(1.4, .45, position.y); vec3 from = position;
        if (paint.a > 4.5) from += low * vec3(.02 * sin(time * 1.3 + position.x * 5.), 0., -.035 + .03 * sin(time * 1.7 + position.x * 9.));
        vec3 at = spin(q, from) + shift(p, bone), n = spin(q, normal); if (was > .002) at = mix(at, spin(swing(was_, bone), from) + shift(was_, bone), was);
        float c = cos(stand.z), s = sin(stand.z); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); at = turn * at * stand.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y);
        vAt = at; vN = turn * n; vPaint = paint; vRow = int(hold.x); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); if (on[int(whose.x)] < .5 || whose.y > wand) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `uniform sampler2D rows; uniform vec3 flash; varying vec3 vAt, vN; varying vec4 vPaint; flat varying int vRow; ${haze} ${thin}
      void main() {
        if (thin(vAt, .75, 1.2)) discard;
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), c = vPaint.rgb; bool inside = !gl_FrontFacing; if (inside) n = -n; if (vPaint.a > 4.5 && !inside) c = vec3(.17, .02, .3);
        vec4 a = texelFetch(rows, ivec2(4, vRow), 0), b = texelFetch(rows, ivec2(5, vRow), 0), d = texelFetch(rows, ivec2(6, vRow), 0); vec3 l = vec3(a.w, d.w, b.w), r = reflect(-v, n); float rim = pow(1. - max(dot(n, v), 0.), 3.);
        vec3 light = vec3(.05, .058, .1) * (.6 + .4 * n.y) + a.rgb * (.25 + .95 * max(dot(n, l), 0.)) + b.rgb * (.12 + .9 * max(dot(n, d.xyz), 0.)) + flash * .4, sum = c * light * 1.5 + (a.rgb * .16 + b.rgb * .14 + .02) * rim;
        if (vPaint.a > 1.5 && vPaint.a < 2.5) sum += (c * 2.4 + .035) * (a.rgb * pow(max(dot(r, l), 0.), 12.) * 1.6 + b.rgb * pow(max(dot(r, d.xyz), 0.), 10.) + vec3(.3, .25, .32) * smoothstep(-.1, .9, r.y));
        gl_FragColor = vec4(hazy(sum, vAt), 1.);
      }`,
  })); mesh.frustumCulled = false;
  return { mesh, on: on.value, wand: wands };
}

/** Hats for a crew of dancers: black, with a dip in the crown and a red band. `cloth` is what the others wear. */
export function trilbies(heads: { row: number; crown: Three; wide: number }[], cloth: T.Material) {
  const { put, parts } = box(), hold: number[] = [];
  for (const { row, crown, wide } of heads) {
    const at = new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.02, 0, -0.1)).scale(new T.Vector3(wide, 1, wide * 1.14)).setPosition(...crown), add: Put = (shape, paint, kind) => { shape.applyMatrix4(at); for (let i = 0; i < shape.attributes.position.count; i++) hold.push(row, HEAD); return put(shape, paint, kind); };
    const dome = new T.LatheGeometry([[0.102, 0], [0.1, 0.05], [0.09, 0.098], [0.068, 0.112], [0, 0.092]].map(([r, y]) => new T.Vector2(r, y)), 22), tip = dome.attributes.position; for (let i = 0; i < tip.count; i++) if (tip.getZ(i) > 0.02 && tip.getY(i) > 0.04) tip.setX(i, tip.getX(i) * 0.8); add(dome, BLACK);
    add(new T.CylinderGeometry(0.1035, 0.1045, 0.032, 22, 1, true).translate(0, 0.018, 0), RED, SHINE);
    const rim = new T.RingGeometry(0.098, 0.158, 22, 2).rotateX(-Math.PI / 2), edge = rim.attributes.position; for (let i = 0; i < edge.count; i++) { const z = edge.getZ(i); edge.setY(i, z > 0 ? -0.9 * z * z : 1.1 * z * z); } rim.computeVertexNormals(); add(rim, BLACK);
  }
  const shape = mergeGeometries(parts); parts.forEach(part => part.dispose()); shape.setAttribute('hold', new T.Float32BufferAttribute(hold, 2));
  // The statue never leaves the square, and neither do these.
  shape.setAttribute('whose', new T.Float32BufferAttribute(hold.map((_, i) => i % 2 ? 0 : 1), 2)); const mesh = new T.Mesh(shape, cloth); mesh.frustumCulled = false; return mesh;
}
