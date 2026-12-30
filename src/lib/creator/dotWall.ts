/**
 * Paints the wall of dots a generation waits on, and the moment its picture
 * comes out of it. One WebGL canvas does it for every wall on the page and each
 * wall copies its picture out, the way moving pets do (pet-painter.ts).
 *
 * Two steps, so it stays cheap at full width: the waves are worked out once per
 * dot into a tiny picture, then each pixel only asks which dot it is on.
 */
import { DOT_WALL_SHADER } from './dot-wall-shader';

export type Rgb = readonly [number, number, number];

/** A picture on a wall's own grid: where it sits, and its edges mirrored out to the wall's. */
export interface WallPicture {
  source: HTMLCanvasElement;
  /** Its sides as parts of the wall, 0 to 1 with y down. A side on the wall's own edge is far outside it. */
  sides: readonly [number, number, number, number];
}

export interface DotWallFrame {
  /** In device pixels, as are `dot` and `at`. */
  width: number;
  height: number;
  /** The width of one dot's square. */
  dot: number;
  /** Where this wall starts on a bigger one, so waves run on from one to the next. */
  at: readonly [number, number];
  /** Device pixels per CSS pixel. */
  density: number;
  ground: Rgb;
  palette: readonly Rgb[];
  light: boolean;
  seconds: number;
  picture: WallPicture | null;
  /** Seconds since the picture came. */
  arrived: number;
}

const VERTEX = `#version 300 es
in vec2 aAt;
void main() { gl_Position = vec4(aAt, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
out vec4 color;
uniform vec2 uSize;
uniform vec2 uAt;
uniform float uDot;
uniform float uSeconds;
uniform float uArrived;
uniform float uLight;
uniform float uFine;
uniform float uDensity;
uniform vec4 uSides;
uniform vec3 uGround;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;
uniform sampler2D uPicture;
uniform sampler2D uDots;
uniform sampler2D uFineDots;
${DOT_WALL_SHADER}`;

const DOTS = `${HEAD}
void main() {
  vec2 id = floor(gl_FragCoord.xy);
  vec2 u = (id + 0.5) * uDot / uSize;
  vec4 cell = dwWaiting(u, (u * uSize + uAt) / uSize.y, id, uSeconds, uLight, uC0, uC1, uC2, uC3, uC4);
  if (uArrived >= 0.0) cell = dwArriving(cell, textureLod(uPicture, u, log2(uDot)).rgb, u, uArrived, uFine, uLight);
  color = clamp(cell, 0.0, 1.0);
}`;

const WALL = `${HEAD}
vec4 ink(sampler2D dots, vec2 at, float size) {
  vec2 id = floor(at / size);
  vec4 cell = texelFetch(dots, ivec2(id), 0);
  return vec4(cell.rgb, dwInk(length(at / size - id - 0.5), cell.a, 0.75 / size));
}
void main() {
  vec2 at = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec4 big = ink(uDots, at, uDot);
  vec3 c = mix(uGround, big.rgb, big.a);
  if (uArrived >= 0.0) {
    vec2 u = at / uSize;
    float fine = dwFront(u, uArrived, 0.62, 1.15);
    if (fine > 0.0) {
      vec4 small = ink(uFineDots, at, uDot * 0.5);
      c = mix(c, mix(uGround, small.rgb, small.a), dwEase(0.0, 0.1, fine));
    }
    vec2 near = min(u - uSides.xy, uSides.zw - u) * uSize / uDensity;
    c = mix(c, texture(uPicture, u).rgb, dwPicture(u, floor(at / (uDot * 0.5)), uArrived, min(near.x, near.y)));
  }
  color = vec4(c, 1.0);
}`;

const UNIFORMS = ['uSize', 'uAt', 'uDot', 'uSeconds', 'uArrived', 'uLight', 'uFine', 'uDensity', 'uSides', 'uGround', 'uC0', 'uC1', 'uC2', 'uC3', 'uC4', 'uPicture', 'uDots', 'uFineDots'] as const;

interface Program {
  program: WebGLProgram;
  at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

/** The tiny picture that holds one colour and one size per dot. */
interface Grid {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  width: number;
  height: number;
}

interface Painter {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  dots: Program;
  wall: Program;
  coarse: Grid;
  fine: Grid;
  pictures: Map<WallPicture, WebGLTexture>;
}

let painter: Painter | null = null;
/** Stops trying when this browser can't do it, or keeps losing the canvas. */
let failures = 0;
const MAX_FAILURES = 2;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'dot wall shader');
  return shader;
}

function link(gl: WebGL2RenderingContext, fragment: string): Program {
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.bindAttribLocation(program, 0, 'aAt');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'dot wall program');
  const at = {} as Program['at'];
  for (const name of UNIFORMS) at[name] = gl.getUniformLocation(program, name);
  return { program, at };
}

function grid(gl: WebGL2RenderingContext): Grid {
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const frame = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return { texture, frame, width: 1, height: 1 };
}

function start(): Painter | null {
  if (painter || failures >= MAX_FAILURES) return painter;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl2');
    const dots = link(gl, DOTS);
    const wall = link(gl, WALL);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const made: Painter = { canvas, gl, dots, wall, coarse: grid(gl), fine: grid(gl), pictures: new Map() };
    canvas.addEventListener('webglcontextlost', () => {
      failures++;
      if (painter === made) painter = null;
    });
    painter = made;
  } catch {
    failures = MAX_FAILURES;
  }
  return painter;
}

function pictureOf({ gl, pictures }: Painter, picture: WallPicture): WebGLTexture {
  const known = pictures.get(picture);
  if (known) return known;
  const made = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture.source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  pictures.set(picture, made);
  return made;
}

/** The wall is gone, or it holds another picture now. */
export function dropWallPicture(picture: WallPicture | null): void {
  const held = picture && painter?.pictures.get(picture);
  if (!held) return;
  painter!.gl.deleteTexture(held);
  painter!.pictures.delete(picture);
}

/** Paint one moment of a wall. False when this browser can't. */
export function paintDotWall(target: CanvasRenderingContext2D, frame: DotWallFrame): boolean {
  const p = start();
  if (!p) return false;
  const { canvas, gl } = p;
  const { width, height, dot, picture } = frame;
  if (canvas.width < width) canvas.width = width;
  if (canvas.height < height) canvas.height = height;

  gl.activeTexture(gl.TEXTURE0);
  if (picture) pictureOf(p, picture);

  const pass = (to: Program, fine: number) => {
    const { at } = to;
    gl.useProgram(to.program);
    gl.uniform2f(at.uSize, width, height);
    gl.uniform2f(at.uAt, frame.at[0], frame.at[1]);
    gl.uniform1f(at.uDot, fine ? dot / 2 : dot);
    gl.uniform1f(at.uSeconds, frame.seconds);
    gl.uniform1f(at.uArrived, picture ? frame.arrived : -1);
    gl.uniform1f(at.uLight, frame.light ? 1 : 0);
    gl.uniform1f(at.uFine, fine);
    gl.uniform1f(at.uDensity, frame.density);
    if (picture) gl.uniform4f(at.uSides, ...(picture.sides as [number, number, number, number]));
    gl.uniform3f(at.uGround, ...(frame.ground as [number, number, number]));
    ([at.uC0, at.uC1, at.uC2, at.uC3, at.uC4] as const).forEach((place, n) => gl.uniform3f(place, ...(frame.palette[n] as [number, number, number])));
    gl.uniform1i(at.uPicture, 0);
    gl.uniform1i(at.uDots, 1);
    gl.uniform1i(at.uFineDots, 2);
  };

  const dots = (to: Grid, fine: number) => {
    const columns = Math.ceil((width / dot) * (fine ? 2 : 1));
    const rows = Math.ceil((height / dot) * (fine ? 2 : 1));
    // Never read a grid while drawing on it.
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (to.width < columns || to.height < rows) {
      to.width = Math.max(to.width, columns);
      to.height = Math.max(to.height, rows);
      gl.bindTexture(gl.TEXTURE_2D, to.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, to.width, to.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, picture ? pictureOf(p, picture) : null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, columns, rows);
    pass(p.dots, fine);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  dots(p.coarse, 0);
  if (picture) dots(p.fine, 1);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, width, height);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, p.coarse.texture);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, p.fine.texture);
  pass(p.wall, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (gl.isContextLost()) return false;
  target.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
  return true;
}

/** "#rrggbb" as three parts of one. */
export function rgb(hex: string): Rgb {
  return [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255) as unknown as Rgb;
}

/** Where a picture sits on a wall: all of it when that hides next to nothing, else whole and centred. */
export function pictureRect(width: number, height: number, ratio: number): { x: number; y: number; width: number; height: number } {
  const w = Math.min(width, height * ratio);
  const h = Math.min(height, width / ratio);
  if (w >= width * 0.88 && h >= height * 0.88) return { x: 0, y: 0, width, height };
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: Math.round(w), height: Math.round(h) };
}

/** Lay a picture on the wall and carry its edges, mirrored, out to the wall's own. */
export function wallPicture(image: CanvasImageSource, imageWidth: number, imageHeight: number, width: number, height: number): WallPicture | null {
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const to = source.getContext('2d');
  if (!to) return null;
  const r = pictureRect(width, height, imageWidth / imageHeight);
  const scale = Math.max(r.width / imageWidth, r.height / imageHeight);
  const [cutWidth, cutHeight] = [r.width / scale, r.height / scale];
  to.drawImage(image, (imageWidth - cutWidth) / 2, (imageHeight - cutHeight) / 2, cutWidth, cutHeight, r.x, r.y, r.width, r.height);
  const mirror = (sideways: boolean) => {
    const across = sideways ? width : height;
    let from = sideways ? r.x : r.y;
    let until = from + (sideways ? r.width : r.height);
    while (from > 0 || until < across) {
      for (const edge of [from, until]) {
        const n = Math.min(until - from, edge === from ? from : across - until);
        if (n <= 0) continue;
        const start = edge === from ? edge : edge - n;
        to.save();
        if (sideways) {
          to.translate(edge * 2, 0);
          to.scale(-1, 1);
          to.drawImage(source, start, 0, n, height, start, 0, n, height);
        } else {
          to.translate(0, edge * 2);
          to.scale(1, -1);
          to.drawImage(source, 0, start, width, n, 0, start, width, n);
        }
        to.restore();
      }
      [from, until] = [Math.max(0, from - (until - from)), Math.min(across, until + (until - from))];
    }
  };
  mirror(true);
  mirror(false);
  const far = 9;
  return {
    source,
    sides: [r.x > 0 ? r.x / width : -far, r.y > 0 ? r.y / height : -far, r.x + r.width < width ? (r.x + r.width) / width : far, r.y + r.height < height ? (r.y + r.height) / height : far],
  };
}
