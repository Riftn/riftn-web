import * as T from 'three';
import type { Corner } from './wire';

/** How many moments of a voice are kept, how many a second, and how many of them lie on one metre of ground. */
const KEPT = 84, RATE = 24, METRE = 6;

/**
 * A host's voice, as light. What they said a moment ago runs up from the ring
 * they stand on, down the steps and out over the wet stones. One corner at a
 * time: the one you can hear.
 */
export function speaking(corners: Corner[], tints: T.Color[]) {
  const said = { value: new Float32Array(KEPT) }, speaker = { value: new T.Vector4(0, 0, 1, 0) }, spoken = { value: new T.Vector4(1, 1, 1, 0) };
  // Whoever asked for less motion sees half as much of it.
  const much = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.5 : 1;
  let ask: (() => Promise<number>) | null = null, asking = false, since = 0, heard = 0, most = 0, loud = 0, at = -1;
  return {
    /** For the shaders. speaker: where from, the size of the corner, how loud now. spoken: the colour, and how far the moments are on their way to the next place. */
    uniforms: { said, speaker, spoken },
    get corner() { return at; },
    get loud() { return loud; },
    /** Listens to a corner. level says how loud its host is, from nought to one. */
    hear(corner: number, level: (() => Promise<number>) | null) {
      ask = level; heard = 0;
      if (corner < 0 || corner === at) return;
      const { x, z, s } = corners[corner], { r, g, b } = tints[corner];
      at = corner; loud = most = 0; said.value.fill(0); speaker.value.set(x, z, s, 0); spoken.value.set(r, g, b, 0);
    },
    step(dt: number) {
      since += dt;
      if (ask && !asking && since > 0.07) {
        const mine = ask; asking = true; since = 0;
        void mine().then(level => { if (mine === ask) heard = level; }).catch(() => { heard = 0; }).finally(() => { asking = false; });
      }
      // Someone far from their microphone counts for as much as someone right on top of it.
      most = Math.max(0.04, heard, most * Math.exp(-dt / 6));
      const aim = heard < 0.006 ? 0 : (heard / most) ** 0.6 * much;
      loud += (aim - loud) * (1 - Math.exp(-(aim > loud ? 24 : 13) * dt)); speaker.value.w = loud;
      let part = spoken.value.w + dt * RATE;
      for (; part >= 1; part--) { said.value.copyWithin(1, 0); said.value[0] = loud; }
      spoken.value.w = part;
    },
  };
}
export type Speaking = ReturnType<typeof speaking>;

/** How loud it was when what now lies `run` corner sizes from the middle was said, and how that changes outwards. */
export const wave = `
  uniform float said[${KEPT}]; uniform vec4 speaker, spoken;
  vec2 wave(float run) {
    float k = (run - .88) * ${METRE.toFixed(1)} - spoken.w; if (k >= ${(KEPT - 2).toFixed(1)}) return vec2(0.);
    int i = int(max(k, 0.)); float a = said[i], b = said[i + 1], f = clamp(k - float(i), 0., 1.), f2 = f * f * (3. - 2. * f); return vec2(mix(a, b, f2), (b - a) * 6. * f * (1. - f)) * smoothstep(${(KEPT - 2).toFixed(1)}, ${(KEPT * 0.2).toFixed(1)}, k);
  }`;
