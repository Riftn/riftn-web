import * as T from 'three';
import { annex } from './floor';
import { at, ease, matte } from './kit';
import { mark } from './mark';

export type Litter = { left(): T.Vector3[]; sweep(from: T.Vector3, reach: number): void };
const bodies = [0x20242e, 0xe8ecf3, 0x24406b, 0x8c4632, 0x4a4f5b], rims = ['#a391fc', '#4de0ff', '#5dffa0', '#ff8a5c', '#f6f8ff'];
/** The strip under a desk is eight centimetres high, so they are a little lower than that. */
const RADIUS = 0.185, SPEED = 1.55, REACH = 0.44;

/** A little floor cleaner lives under every desk. After a party they roll out, sweep up the paper, and park again. */
export function cleaners(scene: T.Scene, desks: readonly { x: number; z: number }[], litter: Litter) {
  const shape = (points: number[][]) => new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), 40);
  const hull = shape([[0, 0.012], [0.16, 0.012], [RADIUS - 0.006, 0.02], [RADIUS, 0.03], [RADIUS, 0.044], [RADIUS - 0.006, 0.054], [0.168, 0.06], [0, 0.062]]), ring = new T.TorusGeometry(RADIUS - 0.012, 0.0045, 8, 48).rotateX(Math.PI / 2);
  const eye = new T.CylinderGeometry(0.034, 0.037, 0.011, 28), logo = new T.ShapeGeometry(mark(), 8); logo.scale(0.95, 0.95, 1); logo.rotateX(-Math.PI / 2).rotateY(Math.PI);
  const bumper = new T.TorusGeometry(RADIUS + 0.002, 0.009, 8, 28, Math.PI * 0.86).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.07), bristle = new T.BoxGeometry(0.1, 0.003, 0.007).translate(0.05, 0, 0);
  const black = matte(0x0a0b0f, 0.3, 0.3), straw = matte(0xd5dae4, 0.8), pale = new T.MeshBasicMaterial({ color: 0xf6f8ff }), inkDark = matte(0x14171e, 0.4);
  const crew = desks.map(({ x, z }, i) => {
    const root = new T.Group(), rim = new T.MeshBasicMaterial({ color: new T.Color(rims[i % rims.length]).multiplyScalar(1.15) }), add = (geometry: T.BufferGeometry, material: T.Material, px = 0, py = 0, pz = 0) => { const mesh = new T.Mesh(geometry, material); mesh.position.set(px, py, pz); mesh.castShadow = !(material instanceof T.MeshBasicMaterial); root.add(mesh); return mesh; };
    add(hull, matte(bodies[i % bodies.length], 0.24, 0.45)); add(ring, rim, 0, 0.0565, 0); add(bumper, black, 0, 0.034, 0); add(eye, black, 0, 0.066, 0.092); add(logo, i % 5 === 1 ? inkDark : pale, 0, 0.0635, -0.035);
    const brushes = [-1, 1].map(side => { const brush = new T.Group(); brush.position.set(side * 0.125, 0.012, 0.135); for (let k = 0; k < 3; k++) { const arm = new T.Mesh(bristle, straw); arm.rotation.y = k * Math.PI * 2 / 3; brush.add(arm); } root.add(brush); return brush; });
    const home = at(x + (i % 2 ? 0.45 : -0.45), 0, z);
    root.position.copy(home); root.visible = false; scene.add(root);
    return { root, brushes, home, gate: at(home.x, 0, z + 0.95), state: 'home' as 'home' | 'leaving' | 'sweeping' | 'back' | 'parking', wait: 0, speed: 0, goal: undefined as T.Vector3 | undefined, look: 0, tour: 0 };
  });
  let since = 0;
  return {
    /** The party is over: everyone out, one after the other. */
    begin() { since = 0; crew.forEach((one, i) => { if (one.state === 'home') { one.state = 'leaving'; one.wait = i * 0.55; one.root.rotation.y = 0; } else one.state = 'sweeping'; one.goal = undefined; one.tour = 0; }); },
    /** A new party: off the dance floor. */
    clear() { for (const one of crew) if (one.state === 'sweeping' || one.state === 'leaving') one.state = 'back'; },
    step(dt: number) {
      if (crew.every(one => one.state === 'home')) return;
      since += dt;
      const paper = litter.left();
      crew.forEach((one, i) => {
        const { root, brushes, home, gate } = one, here = root.position;
        if (one.state === 'home' || (one.wait -= dt) > 0) return;
        root.visible = true;
        let goal = one.goal, pace = SPEED;
        if (one.state === 'leaving') goal = gate;
        else if (one.state === 'back') { goal = gate; pace = SPEED * 1.2; }
        else if (one.state === 'parking') { goal = home; pace = 0.7; }
        else {
          // The nearest paper that is roughly ahead, and not where a colleague is already going.
          if ((one.look -= dt) <= 0 || !goal) {
            one.look = 0.5; let best = Infinity; goal = undefined;
            for (let k = i; k < paper.length; k += paper.length > 400 ? 5 : 1) {
              const spot = paper[k], x = spot.x - here.x, z = spot.z - here.z, gap = Math.hypot(x, z), aside = Math.abs(Math.atan2(Math.sin(Math.atan2(x, z) - root.rotation.y), Math.cos(Math.atan2(x, z) - root.rotation.y)));
              const crowd = crew.some(other => other !== one && other.goal && other.state === 'sweeping' && Math.hypot(other.goal.x - spot.x, other.goal.z - spot.z) < 1.3) ? 3 : 0, cost = gap + aside * 0.7 + crowd + Math.hypot(spot.x - gate.x, spot.z - gate.z) * 0.12;
              if (cost < best) { best = cost; goal = spot; }
            }
            // A clean floor, or long enough: one happy turn on the spot, and home.
            if (!goal || since > 38) { goal = undefined; one.tour += 0.5; if (one.tour > 1.4) one.state = 'back'; }
            one.goal = goal?.clone(); goal = one.goal;
          }
          litter.sweep(here, REACH);
        }
        const x = goal ? goal.x - here.x : 0, z = goal ? goal.z - here.z : 0, gap = Math.hypot(x, z), parking = one.state === 'parking';
        // It backs in under the desk, so it is ready to roll out next time.
        const want = parking ? 0 : goal ? Math.atan2(x, z) : root.rotation.y + 2.4, off = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
        root.rotation.y += T.MathUtils.clamp(off, -4.2 * dt, 4.2 * dt);
        one.speed += ((goal && Math.abs(off) < 0.9 ? pace * Math.min(1, 0.25 + gap) * Math.cos(off) : 0) - one.speed) * ease(7, dt);
        if (parking) { if (Math.abs(off) < 0.08) here.z -= Math.min(gap, pace * dt); here.x += (home.x - here.x) * ease(6, dt); }
        else { here.x = T.MathUtils.clamp(here.x + Math.sin(root.rotation.y) * one.speed * dt, -5.75, 5.75); here.z = T.MathUtils.clamp(here.z + Math.cos(root.rotation.y) * one.speed * dt, -8.7 - annex, 8.7); }
        // Colleagues make room for each other.
        if (one.state === 'sweeping') for (const other of crew) { const dx = here.x - other.root.position.x, dz = here.z - other.root.position.z, near = Math.hypot(dx, dz); if (other !== one && near > 0.001 && near < 0.42) { here.x += dx / near * (0.42 - near) * 0.5; here.z += dz / near * (0.42 - near) * 0.5; } }
        brushes.forEach((brush, k) => { brush.rotation.y += (k ? -1 : 1) * 13 * dt; });
        if (gap > 0.09) return;
        if (one.state === 'leaving') { one.state = 'sweeping'; one.goal = undefined; one.look = 0; }
        else if (one.state === 'back') one.state = 'parking';
        else if (parking) { one.state = 'home'; root.visible = false; here.copy(home); }
        else one.goal = undefined;
      });
    },
  };
}
