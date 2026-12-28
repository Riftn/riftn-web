import * as T from 'three';
import { airy, bake, ease, matte, put, surface } from './kit';
import { turned } from './screens';

/** How full the server is before the team starts to worry, and before they really do. */
export const FULL = { warn: 75, high: 85 } as const;
export type Level = 'fine' | 'warn' | 'high';
export const levelOf = (used: number): Level => used >= FULL.high ? 'high' : used >= FULL.warn ? 'warn' : 'fine';
const tones: Record<Level, string> = { fine: '#35d6ff', warn: '#ffa51f', high: '#ff3a2e' };

const LONG = 1.08, WIDE = 0.034, CELLS = 25;

/** A glass tube on top of Atlas's screen that fills with light as the server fills up, with a metal ring where each warning begins. */
export function spaceGauge(scene: T.Scene, { x, z }: { x: number; z: number }) {
  const s = Math.sign(x), root = new T.Group(), solid = new T.Group();
  // A little towards Atlas, out from under the lamp.
  root.position.set(x + s * 0.46, 1.862, z + 0.02); root.rotation.y = s * turned; root.visible = false;
  const chrome = matte(0x8a93a3, 0.36, 0.95), dark = matte(0x12151d, 0.35, 0.6), cap = matte(0x1d222d, 0.62, 0.35), sideways = Math.PI / 2;
  const round = (r: number, h: number) => new T.CylinderGeometry(r, r, h, 32);
  for (const e of [-1, 1]) {
    put(solid, round(0.052, 0.034), cap, e * (LONG / 2 + 0.012), 0, 0, 0, 0, sideways);
    put(solid, round(0.03, 0.012), dark, e * (LONG / 2 + 0.034), 0, 0, 0, 0, sideways);
    put(solid, round(0.009, 0.1), cap, e * (LONG / 2 + 0.012), -0.07);
    put(solid, round(0.022, 0.01), cap, e * (LONG / 2 + 0.012), -0.107);
  }
  for (const mark of [FULL.warn, FULL.high]) put(solid, new T.TorusGeometry(0.047, 0.0042, 10, 36), chrome, (mark / 100 - 0.5) * LONG, 0, 0, 0, sideways);
  bake(solid);
  const light = new T.ShaderMaterial({
    uniforms: { fill: { value: 0 }, time: { value: 0 }, tone: { value: new T.Color(tones.fine) }, breath: { value: 0 } },
    vertexShader: 'varying vec2 at; varying float facing; void main() { at = uv; facing = abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float fill, time, breath; uniform vec3 tone; varying vec2 at; varying float facing;
      void main() {
        float along = at.y * ${CELLS}., cell = fract(along), soft = min(.2, fwidth(along) * 1.5);
        float block = smoothstep(.05, .05 + soft, cell) * (1. - smoothstep(.95 - soft, .95, cell));
        float lit = clamp(fill * ${CELLS}. - floor(along), 0., 1.);
        float flow = .5 + .5 * sin(at.y * 16. - time * 1.6), pulse = 1. + breath * .28 * sin(time * 2.2);
        vec3 on = tone * (.7 + .4 * flow) * pulse * (.45 + .75 * facing) + vec3(.07) * smoothstep(.9, 1., facing);
        vec3 off = tone * .05 + vec3(.012, .016, .026);
        gl_FragColor = vec4(mix(vec3(.004), mix(off, on, lit), block), 1.);
      }`,
  });
  const core = airy(new T.Mesh(round(WIDE, LONG), light)); core.rotation.z = -sideways;
  const glass = put(root, round(0.043, LONG), new T.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.09, depthWrite: false }), 0, 0, 0, 0, 0, sideways);
  glass.renderOrder = 5;
  const sign = surface(1024, 272), face = new T.PlaneGeometry(LONG, LONG * 272 / 1024), ink = new T.MeshBasicMaterial({ map: sign.map, transparent: true, depthWrite: false });
  // Drawn after the wall behind it, which would cover it otherwise.
  for (const back of [0, Math.PI]) put(root, face, ink, 0, 0.083, back ? -0.05 : -0.046, 0, back).renderOrder = 4;
  root.add(solid, core); scene.add(root);
  let used: number | undefined, label = '', shown = 0;
  const { fill, time, tone, breath } = light.uniforms;

  return {
    /** How full it is, and what the sign calls it. Nothing stands there until the first number is in. */
    show(next: number | undefined, name: string) {
      if (next === undefined || (next === used && name === label)) return;
      used = Math.min(100, Math.max(0, next)); label = name; root.visible = true;
      const level = levelOf(used), g = sign.ctx;
      tone.value.set(tones[level]).multiplyScalar(1.2); breath.value = level === 'high' ? 1 : 0;
      g.clearRect(0, 0, 1024, 272); g.fillStyle = '#080d16'; g.beginPath(); g.roundRect(0, 0, 1024, 272, 30); g.fill();
      // The tube stands in front of this. From behind it is all there is to see.
      g.fillStyle = '#ffffff14'; g.fillRect(0, 186, 1024, 56); g.fillStyle = tones[level]; g.fillRect(0, 186, 1024 * used / 100, 56);
      g.textBaseline = 'alphabetic';
      g.textAlign = 'right'; g.font = '800 128px Manrope,system-ui'; g.fillStyle = tones[level];
      const number = Math.round(used) + '%', room = 920 - g.measureText(number).width;
      g.fillText(number, 988, 136);
      g.textAlign = 'left'; g.font = '700 62px Manrope,system-ui'; g.fillStyle = '#e6edf7'; g.fillText(name, 38, 110, room);
      sign.map.needsUpdate = true;
    },
    step(dt: number, clock: number) {
      if (used === undefined) return;
      shown += (used / 100 - shown) * ease(1.6, dt);
      fill.value = shown; time.value = clock;
    },
  };
}
