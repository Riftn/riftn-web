import * as T from 'three';
import { bake, block, lit, matte, put } from './kit';

type Look = { coat: string; trim: string; shoe?: string; glow?: string };
type Motion = { time: number; stride?: number; pace?: number; typing?: number; wave?: number; carry?: number; air?: number };

/** A jointed figure that can walk, type, wave, carry and jump. */
export function person({ coat, trim, shoe = '#f4f1ea', glow = '#ffb070' }: Look) {
  const root = new T.Group(), hips = new T.Group(), chest = new T.Group(), head = new T.Group();
  root.add(hips); hips.add(chest); chest.add(head);
  hips.position.y = 0.92; head.position.y = 0.6;
  const cloth = matte(coat, 0.82), dark = matte(trim, 0.75), sole = matte(shoe, 0.5), light = lit(glow, 2);
  const visor = new T.MeshPhysicalMaterial({ color: '#16181d', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 });
  const turned = (profile: [number, number][], depth: number) => new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 28).scale(1, 1, depth);
  put(chest, turned([[0, -0.08], [0.17, -0.075], [0.185, -0.02], [0.172, 0.1], [0.178, 0.24], [0.2, 0.38], [0.196, 0.46], [0.15, 0.525], [0.075, 0.555], [0, 0.56]], 0.7), cloth);
  put(chest, turned([[0.07, 0.53], [0.085, 0.55], [0.083, 0.6], [0.06, 0.625], [0, 0.63]], 0.95), dark);
  put(chest, block(0.028, 0.42, 0.012, 0.005), dark, 0, 0.25, 0.134, -0.05);
  put(chest, block(0.035, 0.035, 0.012, 0.006), light, 0.085, 0.42, 0.128, -0.1, 0.3);
  put(head, new T.SphereGeometry(0.128, 32, 24).scale(0.92, 1.14, 1), visor, 0, 0.13, 0.01);
  put(head, new T.TorusGeometry(0.132, 0.013, 8, 32, Math.PI), dark, 0, 0.13, -0.005);
  for (const side of [-1, 1]) {
    put(head, new T.CylinderGeometry(0.046, 0.046, 0.035, 20).rotateZ(Math.PI / 2), cloth, side * 0.13, 0.125, -0.004);
    put(head, new T.TorusGeometry(0.03, 0.006, 8, 20).rotateY(Math.PI / 2), light, side * 0.149, 0.125, -0.004);
  }
  const limb = (parent: T.Group, x: number, y: number, radius: number, first: number, second: number, material: T.Material) => {
    const upper = new T.Group(), lower = new T.Group();
    upper.position.set(x, y, 0); lower.position.y = -first; parent.add(upper); upper.add(lower);
    put(upper, new T.CapsuleGeometry(radius, first - radius * 0.4, 6, 14), material, 0, -first / 2, 0);
    put(lower, new T.CapsuleGeometry(radius * 0.86, second - radius * 0.6, 6, 14), material, 0, -second / 2, 0);
    return { upper, lower };
  };
  const arms = [-1, 1].map(side => {
    const arm = limb(chest, side * 0.222, 0.445, 0.058, 0.27, 0.24, cloth);
    put(arm.lower, new T.SphereGeometry(0.05, 16, 12).scale(0.8, 1.2, 1), visor, 0, -0.285, 0);
    return arm;
  });
  const legs = [-1, 1].map(side => {
    const leg = limb(hips, side * 0.092, -0.03, 0.077, 0.41, 0.4, dark);
    put(leg.lower, block(0.105, 0.085, 0.25, 0.04), sole, 0, -0.42, 0.045);
    return leg;
  });
  const mix = T.MathUtils.lerp;
  return {
    root, chest, head,
    /** Call once dressed: each moving part becomes as few meshes as it has materials. */
    finish() { [chest, head, ...[...arms, ...legs].flatMap(({ upper, lower }) => [upper, lower])].forEach(part => bake(part, false)); },
    pose({ time, stride = 0, pace = 0, typing = 0, wave = 0, carry = 0, air = 0 }: Motion) {
      const swing = Math.sin(stride) * pace, bend = Math.cos(stride) * pace;
      legs[0].upper.rotation.x = -swing * 0.75 - air * 0.5; legs[1].upper.rotation.x = swing * 0.75 + air * 0.2;
      legs[0].lower.rotation.x = Math.max(0, bend) * 1.1 + air * 0.9; legs[1].lower.rotation.x = Math.max(0, -bend) * 1.1 + air * 0.5;
      hips.position.y = 0.92 + Math.abs(bend) * 0.035 + Math.sin(time * 1.7) * 0.004;
      chest.rotation.set(pace * 0.12, swing * 0.12, 0);
      arms.forEach(({ upper, lower }, i) => {
        const side = i ? 1 : -1, tap = Math.sin(time * 13 + i * 3) * typing;
        let lift = side * -swing * 0.7, elbow = -0.25 - pace * 0.7, out = side * 0.1;
        lift = mix(mix(lift, -0.72 + tap * 0.03, typing), -1.15, carry);
        elbow = mix(mix(elbow, -0.88 + tap * 0.06, typing), -0.6, carry);
        if (i) { lift = mix(lift, 0, wave); out = mix(out, 2.5, wave); elbow = mix(elbow, -0.2, wave); lower.rotation.z = Math.sin(time * 9) * 0.5 * wave; }
        upper.rotation.set(lift, 0, out); lower.rotation.x = elbow;
      });
    },
  };
}
