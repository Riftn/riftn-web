/**
 * Paints moving pets. One WebGL canvas does the bending for every pet on the
 * page and each pet copies its picture out of it, so a page full of pets never
 * runs into the browser's limit on WebGL canvases.
 */
import type { PetColor, PetLook } from '@/lib/api/dehub/stream-pet';
import { petArt } from './pet-art';
import { PET_FRAME, PET_PAD, PET_SHADER, petUniforms, type PetUniforms } from './pet-rigs';

export interface PaintedPet {
  look: PetLook;
  color: PetColor;
  stage: number;
  asleep: boolean;
}

const VERTEX = `#version 300 es
in vec2 aAt;
void main() { gl_Position = vec4(aAt, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
out vec4 color;
uniform sampler2D uOpen;
uniform sampler2D uShut;
uniform float uPixels;
uniform float uBlur;
vec4 painting(sampler2D art, vec2 uv) {
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return vec4(0.);
  return textureLod(art, uv, uBlur);
}
vec4 legArt(vec2 uv) { return painting(uOpen, uv); }
${PET_SHADER}
void main() {
  vec2 side = vec2((1. - uSize.x) * .5, 1. - uSize.y);
  vec2 box = vec2(gl_FragCoord.x, uPixels - gl_FragCoord.y) / uPixels * ${PET_FRAME.toFixed(2)} - vec2(${PET_PAD.x.toFixed(2)}, ${PET_PAD.y.toFixed(2)});
  vec2 loose = box;
  box = turnBack(box);
  vec2 at = unbend(box - side);
  vec4 c = painting(uOpen, at / uSize);
  if (uFace.x > 0.) c = mix(c, painting(uShut, at / uSize), uFace.x);
  if (uLeg[0].x > 0.) {
    // The far legs, the body without any, then the near ones.
    vec4 body = c * legless(at);
    vec4 far = legs(box - side, -1., vec4(0.));
    c = legs(box - side, 1., body + far * (1. - body.a));
  }
  c.rgb += c.rgb * uFace.y * smoothstep(.55, .95, dot(c.rgb, vec3(.3, .6, .1)));
  c.rgb = min(c.rgb, vec3(c.a));
  vec4 m = motes(loose);
  color = m + c * (1. - m.a);
}`;

interface Painting {
  open: WebGLTexture;
  shut: WebGLTexture;
  width: number;
  height: number;
}

interface Painter {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  at: Record<keyof PetUniforms | 'uOpen' | 'uShut' | 'uPixels' | 'uBlur', WebGLUniformLocation | null>;
}

let painter: Painter | null = null;
/** Stops trying when this browser can't do it, or keeps losing the canvas. */
let failures = 0;
const MAX_FAILURES = 2;

const paintings = new Map<string, Painting | null>();
const waiting = new Set<() => void>();
const settled = () => {
  for (const tell of [...waiting]) tell();
};

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'pet shader');
  return shader;
}

function start(): Painter | null {
  if (painter || failures >= MAX_FAILURES) return painter;
  try {
    const canvas = document.createElement('canvas');
    // Square from the start: a new canvas is 300 by 150, too low for a pet it is wide enough for.
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl2');
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.bindAttribLocation(program, 0, 'aAt');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'pet program');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const at = {} as Painter['at'];
    for (const name of ['uOpen', 'uShut', 'uPixels', 'uBlur', 'uSize', 'uA', 'uB', 'uC', 'uBody', 'uKeep', 'uHip', 'uLeg', 'uStep', 'uM', 'uGlint', 'uFace', 'uTurn', 'uOld', 'uNew'] as const) {
      at[name] = gl.getUniformLocation(program, name);
    }
    canvas.addEventListener('webglcontextlost', () => {
      failures++;
      painter = null;
      paintings.clear();
      settled();
    });
    painter = { canvas, gl, at };
  } catch {
    failures = MAX_FAILURES;
  }
  return painter;
}

function texture(gl: WebGL2RenderingContext, image: HTMLImageElement): WebGLTexture {
  const made = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return made;
}

async function picture(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** The painting for a pet, or null while it is on its way (or can't be had). */
function paintingOf(key: string, pet: PaintedPet): Painting | null {
  const known = paintings.get(key);
  if (known !== undefined) return known;
  paintings.set(key, null);
  const { look, color, stage } = pet;
  void Promise.all([picture(petArt(look, color, stage)), picture(petArt(look, color, stage, 'asleep'))])
    .then(([open, shut]) => {
      const p = painter;
      if (!p) return;
      paintings.set(key, { open: texture(p.gl, open), shut: texture(p.gl, shut), width: open.naturalWidth, height: open.naturalHeight });
      settled();
    })
    // The still picture stays up; the next pet to ask tries again.
    .catch(() => paintings.delete(key));
  return null;
}

/** Hear when a painting arrives or the painter goes away. */
export function onPainterChange(tell: () => void): () => void {
  waiting.add(tell);
  return () => {
    waiting.delete(tell);
  };
}

/** Paint a pet onto a square canvas `pixels` wide. False when it can't be painted (yet). */
export function paintPet(target: CanvasRenderingContext2D, pixels: number, pet: PaintedPet, seconds: number, stride = 0, going = 0, turned = 1): boolean {
  const p = start();
  if (!p) return false;
  const art = paintingOf(`${pet.look}-${pet.color}-${pet.stage}`, pet);
  if (!art) return false;
  const { canvas, gl, at } = p;
  if (canvas.width < pixels) canvas.width = canvas.height = pixels;
  const u = petUniforms(pet.look, pet.stage, art.width, art.height, seconds, pet.asleep, stride, going, turned);
  gl.viewport(0, 0, pixels, pixels);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, art.shut);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, art.open);
  gl.uniform1i(at.uOpen, 0);
  gl.uniform1i(at.uShut, 1);
  gl.uniform1f(at.uPixels, pixels);
  // How far the painting is shrunk, a touch on the sharp side.
  gl.uniform1f(at.uBlur, Math.max(0, Math.log2((Math.max(art.width, art.height) * PET_FRAME) / pixels) - 0.35));
  gl.uniform2fv(at.uSize, u.uSize);
  gl.uniform4fv(at.uA, u.uA);
  gl.uniform4fv(at.uB, u.uB);
  gl.uniform4fv(at.uC, u.uC);
  gl.uniform4fv(at.uBody, u.uBody);
  gl.uniform3fv(at.uKeep, u.uKeep);
  gl.uniform4fv(at.uHip, u.uHip);
  gl.uniform4fv(at.uLeg, u.uLeg);
  gl.uniform4fv(at.uStep, u.uStep);
  gl.uniform4fv(at.uM, u.uM);
  gl.uniform3fv(at.uGlint, u.uGlint);
  gl.uniform2fv(at.uFace, u.uFace);
  gl.uniform4fv(at.uTurn, u.uTurn);
  gl.uniform3fv(at.uOld, u.uOld);
  gl.uniform3fv(at.uNew, u.uNew);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  target.clearRect(0, 0, pixels, pixels);
  target.drawImage(canvas, 0, canvas.height - pixels, pixels, pixels, 0, 0, pixels, pixels);
  return true;
}
