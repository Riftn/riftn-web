import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { airy, matte } from './kit';

type Tools = {
  part: (x: number, y: number, z: number, w: number, h: number, d: number, tint: number, lit?: boolean, shape?: 'box' | 'leaf' | 'tube', pitch?: number, yaw?: number, roll?: number) => void;
  glow: (x: number, y: number, z: number, w: number, h: number, color: number, intensity: number) => void;
};

const light = () => new T.MeshBasicMaterial({ color: new T.Color(0xf6f8ff).multiplyScalar(1.15) });
const pane = () => new T.MeshPhysicalMaterial({ color: 0x9fc4d8, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.09, side: T.DoubleSide, depthWrite: false });

function add(scene: T.Scene, shape: T.BufferGeometry, material: T.Material) {
  const mesh = new T.Mesh(shape, material);
  if (material.transparent) airy(mesh);
  else mesh.castShadow = mesh.receiveShadow = !(material instanceof T.MeshBasicMaterial);
  scene.add(mesh);
  return mesh;
}
/** The right-hand half of the dome, from the floor up to the top. Wide enough that no frame reaches the glass at the back. */
const dome: [x: number, y: number][] = [[7.2, 0], [8.1, 1.5], [8.1, 4.1], [7.35, 6.3], [5.3, 8.1], [2.1, 9]];
const [[foot], [sill]] = dome, [crown, roof] = dome[dome.length - 1];
/** Where the roof is above a point this far from the middle. */
export const ceiling = (x: number) => {
  const from = Math.abs(x);
  if (from <= crown) return roof;
  const at = dome.findIndex(([edge], i) => i > 2 && edge <= from), [x1, y1] = dome[at - 1], [x2, y2] = dome[at];
  return y1 + (y2 - y1) * (from - x1) / (x2 - x1);
};

/** The building: a glass dome above the city, on slim frames with light in them, open to the stars. */
export function station(scene: T.Scene, { part, glow }: Tools) {
  const under = add(scene, new T.PlaneGeometry(60, 60), new T.MeshBasicMaterial({ color: 0x060b13 }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.03;
  const points = [...dome.map(([x, y]) => [-x, y]), ...[...dome].reverse()];
  const outline = (grow: number) => points.map(([x, y]) => new T.Vector2(x + Math.sign(x) * grow, y ? y + grow * (y > 7 ? 1 : 0) : -0.2));
  const hull = matte(0x2a3240, 0.38, 0.72), pale = matte(0xaab3c1, 0.32, 0.25), frames: T.BufferGeometry[] = [], rims: T.BufferGeometry[] = [], lines: T.BufferGeometry[] = [];
  const frame = (outer: number, inner: number, depth: number, z: number) => {
    const shape = new T.Shape(outline(outer)); shape.holes.push(new T.Path(outline(inner)));
    const solid = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 });
    solid.translate(0, 0, z - depth / 2);
    return solid;
  };
  for (let i = -4; i <= 4; i++) {
    const z = i * 2.4;
    frames.push(frame(0.3, 0, 0.42, z)); rims.push(frame(0.02, -0.13, 0.2, z)); lines.push(frame(-0.125, -0.15, 0.05, z));
  }
  add(scene, mergeGeometries(frames), hull); add(scene, mergeGeometries(rims), pale); add(scene, mergeGeometries(lines), light());
  const windows: T.BufferGeometry[] = [];
  for (let i = -4; i < 4; i++) windows.push(new T.PlaneGeometry(crown * 2, 1.95).rotateX(Math.PI / 2).translate(0, roof, i * 2.4 + 1.2));
  for (const s of [-1, 1]) {
    for (let i = -4; i < 4; i++) {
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
    part(s * (foot - 0.4), 0.09, 0, 0.5, 0.16, 19.4, 0x2a3240); part(s * (foot - 0.67), 0.12, 0, 0.03, 0.05, 19.4, 0xf6f8ff, true);
    part(s * (sill - 0.27), 1.52, 0, 0.09, 19.4, 0.09, 0xc4cad3, false, 'tube', Math.PI / 2);
    for (const [x, y] of [dome[3], dome[4], dome[5]]) part(s * (x + 0.06), y + 0.06, 0, 0.1, 19.4, 0.1, 0x2a3240, false, 'tube', Math.PI / 2);
    part(s * 0.8, 0.012, 0, 0.12, 0.012, 19, 0x2a3240); part(s * 0.8, 0.02, 0, 0.03, 0.008, 19, 0xf6f8ff, true);
    for (let j = 0; j < 10; j++) part(s * 0.62, 0.014, j * 1.9 - 8.6, 0.16, 0.008, 0.5, 0xf6f8ff, true, 'box', 0, s * 0.6);
  }
  add(scene, mergeGeometries(windows), pane());
  glow(0, roof - 0.15, 0, 3, 1.4, 0xdfe8ff, 0.1);
}
