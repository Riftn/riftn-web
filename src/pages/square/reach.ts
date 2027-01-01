import { Vector3, type PerspectiveCamera } from 'three';
import { CASE } from './busker';
import { ACTS, BUSKER, DOCKS, FOUNTAIN, heading, STAND, type Act } from './ground';
import { onMap, SET } from './indoors';
import { JAR } from './kit';

/** What you can tap in the square besides a microphone. */
export type Thing = Act | 'busker' | 'fountain' | 'radio' | 'lounge' | 'scooters' | 'rack';
type Place = { x: number; z: number; /** What counts as touching it: this far round, and this high. */ wide: number; high: number; /** A narrower part that stands up out of it. */ up?: { wide: number; high: number }; /** Where the coins go, and nothing where there are none. */ box?: [number, number]; /** How close you come to them, where that is not right next to them. */ reach?: number };
type You = { x: number; z: number };

const round = (at: You, [x, , z]: readonly number[]): [number, number] => { const a = heading(at), c = Math.cos(a), s = Math.sin(a); return [at.x + c * x + s * z, at.z - s * x + c * z]; };
export const THINGS: Record<Thing, Place> = {
  magician: { ...ACTS.magician, wide: 1.7, high: 3.2, box: round(ACTS.magician, JAR.magician) },
  statue: { ...ACTS.statue, wide: 0.8, high: 2.5, box: round(ACTS.statue, JAR.statue) },
  mime: { ...ACTS.mime, wide: 1.1, high: 2, box: round(ACTS.mime, JAR.mime) },
  crier: { ...ACTS.crier, wide: 0.8, high: 2.4, box: round(ACTS.crier, JAR.crier) },
  juggler: { ...ACTS.juggler, wide: 0.9, high: 2.6, box: round(ACTS.juggler, JAR.juggler) },
  teller: { ...ACTS.teller, wide: 1.5, high: 2.9, box: round(ACTS.teller, JAR.teller), reach: 2.9 },
  busker: { ...BUSKER, wide: 1.3, high: 2, box: round(BUSKER, [CASE.x, 0, CASE.z]) },
  fountain: { ...FOUNTAIN, wide: FOUNTAIN.room - 0.8, high: 1, up: { wide: 2.2, high: 5 }, box: [FOUNTAIN.x, FOUNTAIN.z] },
  radio: { ...STAND, wide: 2.5, high: 3.3 },
  /** The same radio in the Lounge of the Town Hall. */
  lounge: { x: onMap(SET.x, SET.z)[0], z: onMap(SET.x, SET.z)[1], wide: 0.9, high: 1.6 },
  /** Scooters to take, near the way in and by the Town Hall. */
  scooters: { ...DOCKS[0], wide: 1.6, high: 2.6, box: round(DOCKS[0], [0, 0, 1.2]) },
  rack: { ...DOCKS[1], wide: 1.6, high: 2.6, box: round(DOCKS[1], [0, 0, 1.2]) },
};
const ALL = Object.keys(THINGS) as Thing[];

/** From how far a tap counts, and how far you can go before it is forgotten again. */
export const TAP = 16, GONE = 19;
/** Half as wide as a finger needs, in pixels. */
const FINGER = 24;
const way = new Vector3();

/** How far you are from something. The fountain is so large that it counts from its rim. */
const away = (thing: Thing, you: You) => Math.hypot(THINGS[thing].x - you.x, THINGS[thing].z - you.z) - (thing === 'fountain' ? FOUNTAIN.room : 0);
/** How far to the side of where the camera looks a place is, as an angle, seen from somewhere. */
const aside = (x: number, z: number, camera: PerspectiveCamera, from: You = camera.position, back = 0) => {
  camera.getWorldDirection(way); const flat = back / (Math.hypot(way.x, way.z) || 1), dx = x - from.x + way.x * flat, dz = z - from.z + way.z * flat;
  return Math.abs(Math.atan2(way.x * dz - way.z * dx, way.x * dx + way.z * dz));
};

/** What is at a point on the screen, near enough to you and no further from the camera than `least`, or nothing. Each is a pillar of air, a finger wider than it looks. */
export function touched(x: number, y: number, across: number, down: number, camera: PerspectiveCamera, you: You, may: (thing: Thing) => boolean, least = Infinity): Thing | '' {
  const { x: ex, y: ey, z: ez } = camera.position, pixel = 2 * Math.tan(camera.fov * Math.PI / 360) / down;
  way.set(x / across * 2 - 1, 1 - y / down * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  const { x: dx, y: dy, z: dz } = way, flat = dx * dx + dz * dz; let best: Thing | '' = '';
  for (const thing of ALL) for (const { wide, high } of [THINGS[thing], THINGS[thing].up ?? []].flat()) {
    const { x: cx, z: cz } = THINGS[thing], ox = ex - cx, oz = ez - cz, far = Math.hypot(ox, oz), spare = FINGER * pixel * far, r = wide + spare;
    if (far <= r || away(thing, you) > TAP || !may(thing)) continue;
    const b = ox * dx + oz * dz, root = b * b - flat * (far * far - r * r); if (root < 0 || b > 0) continue;
    const from = (-b - Math.sqrt(root)) / flat, to = (-b + Math.sqrt(root)) / flat, one = ey + dy * from, two = ey + dy * to;
    if (Math.max(one, two) > -spare && Math.min(one, two) < high + spare && from < least) { least = from; best = thing; }
  }
  return best;
}

/** Whether something is still on your screen and not far off. */
export const inSight = (thing: Thing, you: You, camera: PerspectiveCamera) => {
  const { x, z, wide } = THINGS[thing], half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  return away(thing, you) < GONE && aside(x, z, camera) < half + Math.atan2(wide, Math.hypot(x - camera.position.x, z - camera.position.z));
};

/** Whether you stand right next to where the coins go and look straight at it. `now` is for who already did: they may turn and step a little. */
export const facing = (thing: Thing, you: You, camera: PerspectiveCamera, now = false) => {
  const { box } = THINGS[thing]; if (!box) return false;
  const near = thing === 'fountain' ? away(thing, you) < 1.6 + +now * 0.6 : Math.hypot(box[0] - you.x, box[1] - you.z) < (THINGS[thing].reach ?? 2.2) + +now * 0.6;
  // Seen from a step behind you. The camera hangs so far back that what is beside you looks ahead of it.
  return near && aside(...box, camera, you, 1) < 0.34 + +now * 0.16;
};
/** The one of them that you stand in front of like that. */
export const before = (you: You, camera: PerspectiveCamera) => ALL.find(thing => facing(thing, you, camera)) ?? '';
/** What is right beside you, whichever way you look. */
export const beside = (you: You) => ALL.find(thing => away(thing, you) < (thing === 'fountain' ? 1.6 : thing === 'radio' ? 6.5 : thing === 'lounge' ? 2.6 : 4.2)) ?? '';
