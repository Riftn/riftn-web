/**
 * Draws the Rift (rift-shader.ts) on a canvas behind the sign-in picture.
 * Loaded once the sign-in sheet opens, so it costs nothing at startup. Without
 * WebGL `mountRift` returns null and the plain CSS line stays.
 */
import { RIFT_DONE_S, RIFT_HALF_H, RIFT_HALF_W, RIFT_SHADER } from './rift-shader';

export interface RiftHandle {
  open: () => void;
  play: (on: boolean) => void;
  stop: () => void;
}

const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
const FRAGMENT = `precision highp float;
${RIFT_SHADER}
uniform vec2 uPx;
void main() {
  vec2 p = (gl_FragCoord.xy / uPx * 2.0 - 1.0) * uHalf;
  gl_FragColor = rift(vec2(p.x, -p.y));
}`;
const OPEN_S = 0.48;
/** Pixels per CSS px. The light is soft, so a 3x phone gains nothing from more. */
const DENSITY = 1.5;

/** '#rrggbb' or 'rgb(r, g, b)' as 0-1 numbers. */
function rgb(value: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16) / 255) as [number, number, number];
  const parts = value.match(/[\d.]+/g);
  return parts && parts.length >= 3 ? [+parts[0] / 255, +parts[1] / 255, +parts[2] / 255] : [1, 1, 1];
}

export function mountRift(canvas: HTMLCanvasElement, startedAt: number, onLive: () => void): RiftHandle | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const density = Math.min(window.devicePixelRatio || 1, DENSITY);
  canvas.width = Math.round(RIFT_HALF_W * 2 * density);
  canvas.height = Math.round(RIFT_HALF_H * 2 * density);

  const program = gl.createProgram();
  const shaders = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).map(([type, source]) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program!, shader);
    return shader;
  });
  gl.linkProgram(program!);

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const styles = getComputedStyle(canvas);
  const a = rgb(styles.getPropertyValue('--rift-a'));
  const b = rgb(styles.getPropertyValue('--rift-b'));
  let frame = 0;
  let openedAt = 0;
  let playing = true;
  let uniforms: Record<'uT' | 'uO' | 'uQ', WebGLUniformLocation | null> | null = null;

  const setup = (): boolean => {
    if (!gl.getProgramParameter(program!, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program!, 'a');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const u = (name: string) => gl.getUniformLocation(program!, name);
    gl.uniform2f(u('uPx'), canvas.width, canvas.height);
    gl.uniform2f(u('uHalf'), RIFT_HALF_W, RIFT_HALF_H);
    gl.uniform3f(u('uA'), ...a);
    gl.uniform3f(u('uB'), ...b);
    uniforms = { uT: u('uT'), uO: u('uO'), uQ: u('uQ') };
    onLive();
    return true;
  };

  const draw = () => {
    if (gl.isContextLost()) return;
    if (!uniforms) {
      // The mark is still gathering: let the driver compile without blocking it.
      if (parallel && !gl.getProgramParameter(program!, parallel.COMPLETION_STATUS_KHR)) { frame = requestAnimationFrame(draw); return; }
      if (!setup()) return;
    }
    const now = performance.now();
    const open = openedAt ? (now - openedAt) / 1000 : -1;
    const q = open < 0 ? 0 : 1 - Math.pow(1 - Math.min(1, open / OPEN_S), 4);
    gl.uniform1f(uniforms!.uT, (now - startedAt) / 1000);
    gl.uniform1f(uniforms!.uO, open);
    gl.uniform1f(uniforms!.uQ, q);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (playing && open < RIFT_DONE_S) frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);

  return {
    open: () => { if (!openedAt) openedAt = performance.now(); },
    // Paused, it stays on the frame it last drew.
    play: (on) => {
      if (on === playing) return;
      playing = on;
      if (on) { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); }
    },
    stop: () => {
      cancelAnimationFrame(frame);
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
