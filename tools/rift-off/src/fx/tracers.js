import { P } from './atlas.js';
import { resetSpawn } from './particles.js';

/**
 * Energy bolts: a bright streak in the colour of the gun that fired it, a softer
 * glow around it and a white-hot head. They travel, slowly enough to be seen
 * crossing the square and, for the ones coming at you, to be dodged by eye.
 */

const MIN_SPEED = 55;
const MAX_SPEED = 340;

const rgb = { r: 1, g: 0.52, b: 0.18 };

export function spawnTracer(fx, from, to, speed, color) {
  if (color !== undefined) {
    rgb.r = ((color >> 16) & 255) / 255;
    rgb.g = ((color >> 8) & 255) / 255;
    rgb.b = (color & 255) / 255;
  }
  const rng = fx.rng;
  let dx = to.x - from.x;
  let dy = to.y - from.y;
  let dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.35) return;
  dx /= dist;
  dy /= dist;
  dz /= dist;
  const v = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed || 260));
  const life = dist / v;
  // Start a little out of the bore so the tracer is not born inside the flash.
  const ox = from.x + dx * 0.25;
  const oy = from.y + dy * 0.25;
  const oz = from.z + dz * 0.25;

  // core streak
  let s = resetSpawn();
  s.x = ox; s.y = oy; s.z = oz;
  s.vx = dx * v; s.vy = dy * v; s.vz = dz * v;
  s.tile = P.STREAK;
  s.size0 = 0.075;
  s.size1 = 0.06;
  s.stretch = 0.26;
  s.life = life;
  s.drag = 0.02;
  s.gravity = 0;
  s.r0 = rgb.r; s.g0 = rgb.g; s.b0 = rgb.b; s.i0 = 26;
  s.r1 = rgb.r; s.g1 = rgb.g; s.b1 = rgb.b; s.i1 = 16;
  s.alphaCurve = 0.25;
  s.soft = 0.1;
  s.seed = rng.float();
  fx.emitAdd(s);

  // afterglow: longer, dimmer, sits behind the core
  s = resetSpawn();
  s.x = ox; s.y = oy; s.z = oz;
  s.vx = dx * v; s.vy = dy * v; s.vz = dz * v;
  s.tile = P.STREAK;
  s.size0 = 0.15;
  s.size1 = 0.11;
  s.stretch = 0.6;
  s.life = life;
  s.drag = 0.02;
  s.gravity = 0;
  s.r0 = rgb.r; s.g0 = rgb.g; s.b0 = rgb.b; s.i0 = 6;
  s.r1 = rgb.r; s.g1 = rgb.g; s.b1 = rgb.b; s.i1 = 2.5;
  s.alphaCurve = 0.3;
  s.soft = 0.14;
  s.seed = rng.float();
  fx.emitAdd(s);

  // incandescent head
  s = resetSpawn();
  s.x = ox; s.y = oy; s.z = oz;
  s.vx = dx * v; s.vy = dy * v; s.vz = dz * v;
  s.tile = P.SPARK;
  s.size0 = 0.05;
  s.size1 = 0.042;
  s.life = life;
  s.drag = 0.02;
  s.gravity = 0;
  s.r0 = 0.5 + rgb.r * 0.5; s.g0 = 0.5 + rgb.g * 0.5; s.b0 = 0.5 + rgb.b * 0.5; s.i0 = 30;
  s.r1 = 0.3 + rgb.r * 0.7; s.g1 = 0.3 + rgb.g * 0.7; s.b1 = 0.3 + rgb.b * 0.7; s.i1 = 18;
  s.alphaCurve = 0.2;
  s.soft = 0.08;
  s.seed = rng.float();
  fx.emitAdd(s);
}
