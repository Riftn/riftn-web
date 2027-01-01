/** The street wakes up machine by machine. Every pixel knows how far away it is and on which side, so the dark needs no outline drawn over it. */
import * as THREE from 'three';
import { powerUp } from '../street-lights';

const ROWS = 5, HALL = ROWS * 2, DARK = .045;
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

const HEAD = /* glsl */`
  uniform float powerLevel[${HALL + 1}]; uniform vec4 powerView; uniform float powerLens;
  float powered() {
    float far = 1. / gl_FragCoord.w;
    // Metres from the middle of the street. The machines stand clear of the soft part, the wet ground runs through it.
    float side = smoothstep(-4., 4., (gl_FragCoord.x - powerView.x) * far / powerLens);
    if (far > powerView.w) return powerLevel[${HALL}];
    float row = clamp((far - powerView.y) / powerView.z, 0., ${(ROWS - 1).toFixed(1)}), here = floor(row);
    int one = int(here) * 2, next = min(int(here) + 1, ${ROWS - 1}) * 2;
    return mix(mix(powerLevel[one], powerLevel[one + 1], side), mix(powerLevel[next], powerLevel[next + 1], side), smoothstep(.35, .65, row - here));
  }
`;

export interface Power {
  /** 0 to 1 for the machine at this index. */
  machine: (index: number) => number;
  hall: () => number;
  /** Draws `work` as if everything were lit. */
  lit: (work: () => void) => void;
  /** Whether it is all lit by now. `hurry`: somebody wants to walk already. */
  tick: (now: number, hurry: boolean) => boolean;
  /** Where the view is, in metres from the first pair and from the square, half its width in pixels, and how many of those a metre takes at one metre. */
  view: (half: number, lens: number, first: number, gap: number, hall: number) => void;
  wire: (parts: THREE.Object3D[]) => void;
}

export function streetPower(on: boolean): Power {
  const levels = new Float32Array(HALL + 1).fill(on ? 1 : 0), from = new Float32Array(HALL + 1);
  const level = { value: levels }, view = { value: new THREE.Vector4(1, 0, 1, 1e4) }, long = { value: 1 };
  let began = 0, hurried = 0, done = on;
  const dim = (shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) => {
    shader.uniforms.powerLevel = level;
    shader.uniforms.powerView = view;
    shader.uniforms.powerLens = long;
    shader.fragmentShader = HEAD + shader.fragmentShader.replace('#include <colorspace_fragment>',
      `gl_FragColor.rgb *= mix(${DARK}, 1., powered());\n#include <colorspace_fragment>`);
  };
  return {
    machine: (index) => levels[Math.min(ROWS - 1, Math.floor(index / 2)) * 2 + index % 2],
    hall: () => levels[HALL],
    lit: (work) => {
      const kept = levels.slice();
      levels.fill(1);
      work();
      levels.set(kept);
    },
    tick: (now, hurry) => {
      if (done) return true;
      began ||= now;
      if (hurry && !hurried) { hurried = now; from.set(levels); }
      for (let i = 0; i <= HALL; i++) {
        if (hurried) levels[i] = from[i] + (1 - from[i]) * ease((now - hurried) / 260);
        else if (i === HALL) levels[i] = ease((now - began - powerUp.hall) / (powerUp.end - powerUp.hall));
        else levels[i] = ease((now - began - powerUp.cabinet(i >> 1, i % 2 === 1)) / powerUp.warm);
      }
      done = levels.every((one) => one === 1);
      return done;
    },
    view: (half, lens, first, gap, hall) => { view.value.set(half, first, gap, hall); long.value = lens; },
    wire: (parts) => {
      const seen = new Set<THREE.Material>();
      for (const part of parts) part.traverse((one) => {
        const look = (one as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const material of look ? [look].flat() : []) if (!seen.has(material)) { seen.add(material); material.onBeforeCompile = dim; }
      });
    },
  };
}
