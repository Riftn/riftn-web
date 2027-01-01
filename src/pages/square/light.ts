import * as T from 'three';
import type { Corner } from './wire';

/**
 * Where the light in the square comes from. The stone and the buildings carry
 * theirs baked in. People move, so each one is told how the lamps and the
 * holograms reach the spot they stand on: two directions, two colours, and
 * which light throws their shadow. That keeps a thousand people as cheap as
 * one sum each, with no real lamps at all.
 */
export type Lamp = { x: number; y: number; z: number; color: T.Color; reach: number };
/** What reaches one spot: warm light and where from, hologram light and where from, the light behind the shadow, and the corner that shines brightest, if any does. */
export type Lit = { host: number; warm: T.Color; from: T.Vector3; holo: T.Color; beside: T.Vector3; caster: T.Vector3; dark: number };

export const nowhere = (): Lit => ({ host: -1, warm: new T.Color(), from: new T.Vector3(), holo: new T.Color(), beside: new T.Vector3(), caster: new T.Vector3(0, 9, 0), dark: 0 });

export function lights(lamps: Lamp[], corners: Corner[]) {
  /** x, height, z, power. A corner is bright while someone hosts there. */
  const places = corners.map(({ x, z, s }) => new T.Vector4(x, 3.6 * s, z, 0)), tints = corners.map(({ tint }) => new T.Color(tint)), reaches = corners.map(({ s }) => 7.5 * s);
  const add = (light: T.Color, way: T.Vector3, color: T.Color, amount: number, dx: number, dy: number, dz: number, away: number) => {
    light.r += color.r * amount; light.g += color.g * amount; light.b += color.b * amount;
    way.x += dx / away * amount; way.y += dy / away * amount; way.z += dz / away * amount;
  };
  return {
    lamps, places, tints, reaches, flash: { value: new T.Color(0, 0, 0) },
    /** up: how high they stand over the square. */
    at(x: number, z: number, out: Lit, up = 0) {
      out.warm.r = out.warm.g = out.warm.b = out.holo.r = out.holo.g = out.holo.b = 0; out.from.set(0, 0.001, 0); out.beside.set(0, 0.001, 0);
      let most = 0, all = 0.1, shone = 0; out.host = -1;
      const reach = (dx: number, dy: number, dz: number, size: number, power: number, color: T.Color, host: number) => {
        const away = Math.sqrt(dx * dx + dy * dy + dz * dz), amount = power / (1 + (away / size) ** 2 * 3) * Math.max(0, 1 - away / (size * 4));
        if (amount < 0.004) return;
        if (host >= 0 && amount > shone) { shone = amount; out.host = host; }
        add(host >= 0 ? out.holo : out.warm, host >= 0 ? out.beside : out.from, color, amount, dx, dy, dz, away); all += amount;
        // A light at the edge of its reach hands the shadow over gently.
        if (amount > most) { most = amount; out.caster.set(x + dx, 1.1 + dy, z + dz); }
      };
      for (const { x: lx, y, z: lz, color, reach: size } of lamps) reach(lx - x, y - 1.1 - up, lz - z, size, 1, color, -1);
      for (let i = 0; i < places.length; i++) if (places[i].w > 0.01) reach(places[i].x - x, places[i].y - 1.1 - up, places[i].z - z, reaches[i], places[i].w * 1.6, tints[i], i);
      out.from.normalize(); out.beside.normalize();
      out.dark = Math.min(0.64, most / all * 1.45) * Math.min(1, most * 9);
      return out;
    },
  };
}
export type Lights = ReturnType<typeof lights>;

/** Fireworks light everything at once, from over the town hall. They change flash, and every shader adds it. */
export const FROM = 'vec3(0., .62, -.78)';
/** What stands right in front of the camera is let through dot by dot, so a lamp post or a stranger never blocks the view. */
export const thin = `
  bool thin(vec3 at, float gone, float whole) { return fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.0671106, .0058372)))) > smoothstep(gone, whole, distance(cameraPosition, at)); }`;
/** Far things fade into the evening the same way everywhere, and a thin mist lies over the ground, lit by the lamps in it. */
export const HAZE = new T.Color(0.05, 0.058, 0.105);
export const haze = `
  vec3 hazy(vec3 c, vec3 at) {
    vec3 d = at - cameraPosition; float away = length(d), up = d.y * .4, low = exp(-max(cameraPosition.y, 0.) * .4) * (abs(up) > .01 ? (1. - exp(-up)) / up : 1.);
    c = mix(c, vec3(.15, .112, .135), 1. - exp(-max(away - 7., 0.) * .0125 * low)); return mix(c, vec3(${HAZE.toArray().map(v => v.toFixed(4)).join(',')}), 1. - exp(-away * away * .00006));
  }`;
