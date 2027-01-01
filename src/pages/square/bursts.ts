import * as T from 'three';
import { reactions } from './wire';

const MOST = 240, EACH = 4;

/** What people send up when they react: a handful of it rises from over their head. */
export function bursts(scene: T.Scene, time: { value: number }, high: { value: number }) {
  const art = document.createElement('canvas'), cell = 128; art.width = cell * reactions.length; art.height = cell;
  const pen = art.getContext('2d')!; pen.font = `${cell * 0.68}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle';
  reactions.forEach(([, face], i) => pen.fillText(face, cell * (i + 0.5), cell * 0.54));
  const map = new T.CanvasTexture(art); map.colorSpace = T.SRGBColorSpace; map.flipY = false;
  const start = new T.BufferAttribute(new Float32Array(MOST * 4).fill(-99), 4).setUsage(T.DynamicDrawUsage), kind = new T.BufferAttribute(new Float32Array(MOST * 2), 2).setUsage(T.DynamicDrawUsage), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array(MOST * 3), 3)); shape.setAttribute('start', start); shape.setAttribute('kind', kind);
  const points = new T.Points(shape, new T.ShaderMaterial({
    uniforms: { time, high, map: { value: map } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float time, high; attribute vec4 start; attribute vec2 kind; varying float vKind, vShow;
      void main() {
        float t = (time - start.w) / 2.6, seed = kind.y; vKind = kind.x; vShow = 0.; gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.;
        if (t > 0. && t < 1.) {
          float out_ = 1. - (1. - t) * (1. - t); vec3 at = vec3(start.x, start.y + out_ * (1. + seed * 1.3), start.z); at.xz += (vec2(sin(seed * 40.), cos(seed * 57.)) * .5 + vec2(sin(t * 7. + seed * 20.), cos(t * 6. + seed * 30.)) * .12) * out_;
          vec4 q = viewMatrix * vec4(at, 1.); gl_Position = projectionMatrix * q; vShow = smoothstep(0., .08, t) * smoothstep(1., .6, t) * smoothstep(1.2, 3., -q.z);
          gl_PointSize = min(high * projectionMatrix[1][1] * .5 * (.25 + seed * .1) * smoothstep(0., .14, t) * (1. + .3 * sin(min(t * 9., 3.1416))) / max(-q.z, 2.6), 120.) * step(1.2, -q.z);
        }
      }`,
    fragmentShader: `uniform sampler2D map; varying float vKind, vShow;
      void main() { vec4 c = texture2D(map, vec2((vKind + gl_PointCoord.x) / ${reactions.length}., gl_PointCoord.y)); if (c.a * vShow < .01) discard; gl_FragColor = vec4(c.rgb * 1.25, c.a * vShow); }`,
  }));
  points.frustumCulled = false; points.renderOrder = 10; points.visible = false; scene.add(points);
  let next = 0, last = -99;
  return {
    points,
    send(x: number, z: number, emote: number, up = 0) {
      for (let i = 0; i < EACH; i++) { start.setXYZW(next, x, 1.95 + up, z, time.value + i * 0.13); kind.setXY(next, emote - 1, Math.random()); next = (next + 1) % MOST; }
      last = time.value; start.needsUpdate = kind.needsUpdate = true;
    },
    /** Nothing is drawn while nobody reacts. */
    step() { points.visible = time.value - last < 2.6 + EACH * 0.13; },
  };
}
