import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { annex } from './floor';
import { airy, matte } from './kit';
import { mark } from './mark';

type Tools = {
  part: (x: number, y: number, z: number, w: number, h: number, d: number, tint: number, lit?: boolean, shape?: 'box' | 'leaf' | 'tube', pitch?: number, yaw?: number, roll?: number) => void;
  glow: (x: number, y: number, z: number, w: number, h: number, color: number, intensity: number) => void;
};

const light = () => new T.MeshBasicMaterial({ color: new T.Color(0xf6f8ff).multiplyScalar(1.15) });
const pane = () => new T.MeshPhysicalMaterial({ color: 0x9fc4d8, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.09, side: T.DoubleSide, depthWrite: false });

function add(scene: T.Object3D, shape: T.BufferGeometry, material: T.Material) {
  const mesh = new T.Mesh(shape, material);
  if (material.transparent) airy(mesh);
  else mesh.castShadow = mesh.receiveShadow = !(material instanceof T.MeshBasicMaterial);
  scene.add(mesh);
  return mesh;
}
/** The right-hand half of the dome, from the floor up to the top. Wide enough that no frame reaches the glass at the back. */
export const dome: [x: number, y: number][] = [[7.2, 0], [8.1, 1.5], [8.1, 4.1], [7.35, 6.3], [5.3, 8.1], [2.1, 9]];
const [[foot], [sill]] = dome, [crown, roof] = dome[dome.length - 1];
/** Where the roof is above a point this far from the middle. */
export const ceiling = (x: number) => {
  const from = Math.abs(x);
  if (from <= crown) return roof;
  const at = dome.findIndex(([edge], i) => i > 2 && edge <= from), [x1, y1] = dome[at - 1], [x2, y2] = dome[at];
  return y1 + (y2 - y1) * (from - x1) / (x2 - x1);
};

/** The building: a glass dome above the city, on slim frames with light in them, open to the stars. */
export function station(scene: T.Object3D, { part, glow }: Tools) {
  // Four bays to the door and five to the back.
  const bays = 4 + Math.round(annex / 2.4), middle = -annex / 2, long = 19.4 + annex;
  const under = add(scene, new T.PlaneGeometry(16.4, 19.6 + annex), new T.MeshBasicMaterial({ color: 0x060b13 }));
  under.rotation.x = -Math.PI / 2; under.position.set(0, -0.03, middle);
  const points = [...dome.map(([x, y]) => [-x, y]), ...[...dome].reverse()];
  const outline = (grow: number) => points.map(([x, y]) => new T.Vector2(x + Math.sign(x) * grow, y ? y + grow * (y > 7 ? 1 : 0) : -0.2));
  const hull = matte(0x2a3240, 0.38, 0.72), pale = matte(0xaab3c1, 0.32, 0.25), frames: T.BufferGeometry[] = [], rims: T.BufferGeometry[] = [], lines: T.BufferGeometry[] = [];
  const frame = (outer: number, inner: number, depth: number, z: number) => {
    const shape = new T.Shape(outline(outer)); shape.holes.push(new T.Path(outline(inner)));
    const solid = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 });
    solid.translate(0, 0, z - depth / 2);
    return solid;
  };
  for (let i = -bays; i <= 4; i++) {
    const z = i * 2.4;
    frames.push(frame(0.3, 0, 0.42, z)); rims.push(frame(0.02, -0.13, 0.2, z)); lines.push(frame(-0.125, -0.15, 0.05, z));
  }
  add(scene, mergeGeometries(frames), hull); add(scene, mergeGeometries(rims), pale); add(scene, mergeGeometries(lines), light());
  const windows: T.BufferGeometry[] = [];
  for (let i = -bays; i < 4; i++) windows.push(new T.PlaneGeometry(crown * 2, 1.95).rotateX(Math.PI / 2).translate(0, roof, i * 2.4 + 1.2));
  for (const s of [-1, 1]) {
    for (let i = -bays; i < 4; i++) {
      const z = i * 2.4 + 1.2;
      // Hull below the window, stepped like armour, with a slot of light.
      part(s * (foot + 0.45), 0.55, z, 0.16, 1.24, 1.9, 0x2a3240, false, 'box', 0, 0, s * -0.49);
      part(s * (foot + 0.27), 0.36, z, 0.1, 0.62, 1.5, 0xaab3c1, false, 'box', 0, 0, s * -0.49);
      part(s * (foot + 0.23), 0.78, z, 0.02, 0.03, 1.5, 0xf6f8ff, true, 'box', 0, 0, s * -0.49);
      for (let k = 1; k < dome.length - 1; k++) {
        const [x1, y1] = dome[k], [x2, y2] = dome[k + 1];
        windows.push(new T.PlaneGeometry(1.95, Math.hypot(x2 - x1, y2 - y1)).rotateX(-Math.atan2(x1 - x2, y2 - y1)).rotateY(s * -Math.PI / 2).translate(s * (x1 + x2) / 2, (y1 + y2) / 2, z));
      }
    }
    // Pipes and rails that run the length of the deck.
    part(s * (foot - 0.4), 0.09, middle, 0.5, 0.16, long, 0x2a3240); part(s * (foot - 0.67), 0.12, middle, 0.03, 0.05, long, 0xf6f8ff, true);
    part(s * (sill - 0.27), 1.52, middle, 0.09, long, 0.09, 0xc4cad3, false, 'tube', Math.PI / 2);
    for (const [x, y] of [dome[3], dome[4], dome[5]]) part(s * (x + 0.06), y + 0.06, middle, 0.1, long, 0.1, 0x2a3240, false, 'tube', Math.PI / 2);
    part(s * 0.8, 0.012, middle, 0.12, 0.012, long - 0.4, 0x2a3240); part(s * 0.8, 0.02, middle, 0.03, 0.008, long - 0.4, 0xf6f8ff, true);
    for (let j = -1; j < 10; j++) part(s * 0.62, 0.014, j * 1.9 - 8.6, 0.16, 0.008, 0.5, 0xf6f8ff, true, 'box', 0, s * 0.6);
  }
  // The two ends of the hall: the same armour and rail as the sides, and glass above it.
  for (const s of [-1, 1]) {
    const z = s > 0 ? 9.32 : -9.32 - annex;
    for (let i = -3; i <= 3; i++) {
      if (s > 0 && !i) continue;
      part(i * 2.12, 0.55, z, 1.98, 1.24, 0.16, 0x2a3240, false, 'box', s * 0.3); part(i * 2.12, 0.36, z - s * 0.19, 1.6, 0.62, 0.1, 0xaab3c1, false, 'box', s * 0.3); part(i * 2.12, 0.8, z - s * 0.13, 1.6, 0.03, 0.02, 0xf6f8ff, true, 'box', s * 0.3);
    }
    part(0, 0.09, z - s * 0.3, 14.4, 0.16, 0.4, 0x2a3240); part(0, 0.12, z - s * 0.51, 14.4, 0.05, 0.03, 0xf6f8ff, true);
    part(0, 1.32, z, 15.4, 0.09, 0.09, 0xc4cad3);
    windows.push(new T.ShapeGeometry(new T.Shape(outline(0))).translate(0, 0, s > 0 ? 9.6 : -9.6 - annex));
  }
  // The way in: a round-shouldered airlock with the mark on its doors, and slim posts that carry the glass beside it.
  const front = 9.2, arch = (grow: number) => { const w = 1.32 + grow, h = 2.86 + grow, c = 0.5; return [[-w, 0], [-w, h - c], [-w + c, h], [w - c, h], [w, h - c], [w, 0]].map(([x, y]) => new T.Vector2(x, y)); };
  const surround = (outer: number, inner: number, depth: number, z: number) => { const shape = new T.Shape(arch(outer)); shape.holes.push(new T.Path(arch(inner))); return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, z); };
  add(scene, surround(0.34, 0.02, 0.4, front - 0.1), hull); add(scene, surround(0.1, 0, 0.1, front - 0.2), pale); add(scene, surround(0.015, -0.012, 0.03, front - 0.215), light());
  const leaf = new T.Shape(arch(0)); add(scene, new T.ExtrudeGeometry(leaf, { depth: 0.1, bevelEnabled: false }).translate(0, 0, front), matte(0x1a2130, 0.32, 0.6));
  for (const s of [-1, 1]) {
    part(s * 0.66, 0.72, front - 0.02, 1.08, 0.94, 0.05, 0x2a3240); part(s * 0.66, 2.32, front - 0.02, 1.02, 0.56, 0.05, 0x2a3240); part(s * 1.08, 0.72, front - 0.05, 0.03, 0.6, 0.02, 0xf6f8ff, true);
    for (const x of [1.72, 3.7, 5.7]) part(s * x, ceiling(x) / 2, 9.6, 0.09, ceiling(x), 0.12, 0x2a3240);
  }
  part(0, 1.4, front - 0.035, 0.018, 2.76, 0.02, 0x05070c); part(0, 4.3, 9.6, 14.8, 0.07, 0.1, 0x2a3240);
  add(scene, new T.CylinderGeometry(0.5, 0.5, 0.08, 56).rotateX(Math.PI / 2).translate(0, 1.55, front - 0.04), matte(0x0c1019, 0.28, 0.5));
  add(scene, mergeGeometries([new T.TorusGeometry(0.44, 0.011, 10, 72).translate(0, 1.55, front - 0.09), new T.ShapeGeometry(mark(), 12).rotateY(Math.PI).scale(6.2, 6.2, 1).translate(0, 1.55, front - 0.085)].map(shape => { const flat = shape.toNonIndexed(); return flat; })), light());
  glow(0, 1.55, front - 0.2, 2.2, 2.2, 0xdfe8ff, 0.12);
  add(scene, mergeGeometries(windows.map(shape => shape.toNonIndexed())), pane());
  glow(0, roof - 0.15, 0, 3, 1.4, 0xdfe8ff, 0.1);
}
