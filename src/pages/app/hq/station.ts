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
/** The building: a station deck above the city, with heavy frames, hull panels and tall leaning windows. */
export function station(scene: T.Scene, { part, glow }: Tools) {
  const under = add(scene, new T.PlaneGeometry(60, 60), new T.MeshBasicMaterial({ color: 0x060b13 }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.03;
  const outline = (grow: number, points = [[-5.75, 0], [-6.55, 1.5], [-5.15, 4.5], [-2.7, 5.55], [2.7, 5.55], [5.15, 4.5], [6.55, 1.5], [5.75, 0]]) =>
    points.map(([x, y]) => new T.Vector2(x + Math.sign(x) * grow, y ? y + grow * (y > 4 ? 1 : 0) : -0.2));
  const hull = matte(0x2a3240, 0.38, 0.72), pale = matte(0xaab3c1, 0.32, 0.25), frames: T.BufferGeometry[] = [], rims: T.BufferGeometry[] = [], lines: T.BufferGeometry[] = [];
  const frame = (outer: number, inner: number, depth: number, z: number) => {
    const shape = new T.Shape(outline(outer)); shape.holes.push(new T.Path(outline(inner)));
    const solid = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 });
    solid.translate(0, 0, z - depth / 2);
    return solid;
  };
  for (let i = -4; i <= 4; i++) {
    const z = i * 2.4;
    frames.push(frame(0.5, 0, 0.42, z)); rims.push(frame(0.02, -0.13, 0.2, z)); lines.push(frame(-0.125, -0.15, 0.05, z));
  }
  add(scene, mergeGeometries(frames), hull); add(scene, mergeGeometries(rims), pale); add(scene, mergeGeometries(lines), light());
  const windows: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    for (let i = -4; i < 4; i++) {
      const z = i * 2.4 + 1.2;
      // Hull below the window, stepped like armour, with a slot of light.
      part(s * 6.2, 0.55, z, 0.16, 1.24, 1.9, 0x2a3240, false, 'box', 0, 0, s * -0.49);
      part(s * 6.02, 0.36, z, 0.1, 0.62, 1.5, 0xaab3c1, false, 'box', 0, 0, s * -0.49);
      part(s * 5.98, 0.78, z, 0.02, 0.03, 1.5, 0xf6f8ff, true, 'box', 0, 0, s * -0.49);
      // Roof panels in three layers either side of the skylight.
      part(s * 4.05, 5.22, z, 2.5, 0.12, 1.95, 0x2a3240, false, 'box', 0, 0, s * -0.4);
      part(s * 3.95, 5.1, z, 1.6, 0.1, 1.3, 0xaab3c1, false, 'box', 0, 0, s * -0.4);
      part(s * 3.93, 5.03, z, 1.1, 0.02, 0.05, 0xf6f8ff, true, 'box', 0, 0, s * -0.4);
      part(s * 2.15, 5.6, z, 0.9, 0.14, 1.95, 0x2a3240);
      const window = new T.PlaneGeometry(1.95, 3.3).rotateX(-0.44).rotateY(s * -Math.PI / 2);
      windows.push(window.translate(s * 5.86, 3, z));
    }
    // Pipes and rails that run the length of the deck.
    part(s * 5.35, 0.09, 0, 0.5, 0.16, 19.4, 0x2a3240); part(s * 5.08, 0.12, 0, 0.03, 0.05, 19.4, 0xf6f8ff, true);
    part(s * 1.62, 5.42, 0, 0.09, 19.4, 0.09, 0xc4cad3, false, 'tube', Math.PI / 2); part(s * 1.45, 5.46, 0, 0.03, 0.03, 19.4, 0xf6f8ff, true);
    part(s * 6.28, 1.52, 0, 0.09, 19.4, 0.09, 0xc4cad3, false, 'tube', Math.PI / 2);
    part(s * 0.8, 0.012, 0, 0.12, 0.012, 19, 0x2a3240); part(s * 0.8, 0.02, 0, 0.03, 0.008, 19, 0xf6f8ff, true);
    for (let j = 0; j < 10; j++) part(s * 0.62, 0.014, j * 1.9 - 8.6, 0.16, 0.008, 0.5, 0xf6f8ff, true, 'box', 0, s * 0.6);
  }
  add(scene, mergeGeometries(windows), pane());
  glow(0, 5.4, 0, 3, 1.4, 0xdfe8ff, 0.1);
}
