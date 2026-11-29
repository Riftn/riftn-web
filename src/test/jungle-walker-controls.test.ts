import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
// @ts-expect-error plain ES module vendored under public/
import { Walker } from '../../public/jungle-game/src/player/controller.js';

/* Flat ground, a straight trail, no corridor limit: only the input mapping is
   under test. W must move the walker where the camera is looking at any yaw. */
function makeWalker(yaw: number) {
  const terrain = {
    height: () => 0,
    normal: (_x: number, _z: number, out: THREE.Vector3) => out.set(0, 1, 0),
    sampleField: (_x: number, _z: number, q: { dist: number; t: number }) => { q.dist = 0; q.t = 0; },
  };
  const trail = {
    length: 1000,
    pointAt: (_t: number, out: THREE.Vector3) => out.set(0, 0, 0),
    tangentAt: (_t: number, out: THREE.Vector3) => out.set(0, 0, -1),
  };
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const w = new Walker(camera, terrain, trail);
  w.yaw = yaw;
  w.pitch = 0;
  return { w, camera };
}

function walk(yaw: number, key: string) {
  const { w, camera } = makeWalker(yaw);
  const start = w.pos.clone();
  w.keys[key] = true;
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  const moved = w.pos.clone().sub(start).setY(0).normalize();
  const look = new THREE.Vector3();
  camera.getWorldDirection(look);
  look.setY(0).normalize();
  return { moved, look };
}

describe('Jungle Trail walker controls', () => {
  for (const yaw of [0, 0.7, Math.PI / 2, 2.4, Math.PI, -1.2]) {
    it(`W walks where the camera looks (yaw ${yaw.toFixed(2)})`, () => {
      const { moved, look } = walk(yaw, 'KeyW');
      expect(moved.dot(look)).toBeGreaterThan(0.95);
    });
    it(`D steps to the camera's right (yaw ${yaw.toFixed(2)})`, () => {
      const { moved, look } = walk(yaw, 'KeyD');
      const right = new THREE.Vector3().crossVectors(look, new THREE.Vector3(0, 1, 0));
      expect(moved.dot(right)).toBeGreaterThan(0.95);
    });
  }
});
