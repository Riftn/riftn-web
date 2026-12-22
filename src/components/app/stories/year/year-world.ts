import type { YearSlide } from './year';
import { WORLDS, sceneShader, TYPE_SHADER } from './year-scenes';

/** Light to heavy: the character says how bright its spot is. */
const RAMP = ' .\'`,:;~-=+*oxcCJO0Q#%&@';
/** What digits, bars and rain are made of. */
const SOLID = '#%@&8B$WM0Q';
export const MONO = "'JetBrains Mono', Manrope, ui-monospace, monospace";

export type Box = [x: number, y: number, w: number, h: number];
/** What a page marks over its world. Drawn in page units; the engine keeps one spot per character. */
export interface Marks { paint: (ctx: CanvasRenderingContext2D) => void; pics?: Box[] }

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

function compile(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  return program;
}

/** Asked only when a program is needed: asking makes the browser wait for it. */
function linked(gl: WebGL2RenderingContext, program: WebGLProgram) {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Scene not linked');
  return program;
}

/** Every weight the characters are drawn in. */
export const monoReady = () => Promise.all([500, 700, 800].map(w => document.fonts?.load(`${w} 20px 'JetBrains Mono'`).catch(() => null)));

/**
 * A scene drawn entirely in characters. First the scene, one dot per character; then every dot
 * becomes the character that weighs as much, taken from a sheet drawn in our mono font.
 */
export class YearWorld {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly type: WebGLProgram;
  private readonly scenes = new Map<string, WebGLProgram>();
  private readonly textures: WebGLTexture[];
  private readonly frame: WebGLFramebuffer;
  private readonly marks: CanvasRenderingContext2D;
  private slide: YearSlide['type'] = 'cover';
  private cell = [1, 1];
  private grid = [1, 1];
  private dpr = 1;
  private pics: Box[] = [];
  /** Where the scene goes dark, as heights: gone below the first, whole from the second, dark again from the third to the fourth. */
  shade: [number, number, number, number] = [0.11, 0.46, 1.1, 1.2];
  /** How far the scene is moved from the middle, right and up, in the scene's own measure. */
  aside: [number, number] = [0, 0];

  /** Null where the browser cannot draw it; the page then shows its plain words. */
  static make(): YearWorld | null {
    try {
      return new YearWorld();
    } catch {
      return null;
    }
  }

  private constructor() {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('No WebGL2');
    this.gl = gl;
    this.marks = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    this.type = compile(gl, TYPE_SHADER);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.textures = [gl.LINEAR, gl.NEAREST, gl.NEAREST].map((filter, unit) => {
      const texture = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return texture;
    });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.frame = gl.createFramebuffer()!;
  }

  /** Starts preparing a scene in the background, so turning to its page does not stall. */
  warm(slide: YearSlide['type']) {
    const { scene } = WORLDS[slide];
    if (!this.scenes.has(scene)) this.scenes.set(scene, compile(this.gl, sceneShader(scene)));
  }

  /** `width` and `height` in page units, `cell` the width of one character in them. */
  setup(slide: YearSlide['type'], width: number, height: number, cell: number, dpr: number) {
    const { gl } = this;
    const { scene } = WORLDS[slide];
    this.warm(slide);
    linked(gl, this.type);
    linked(gl, this.scenes.get(scene)!);
    this.slide = slide;
    this.dpr = dpr;
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    this.cell = [Math.max(3, Math.round(cell * dpr)), Math.max(5, Math.round(cell * dpr * 1.7))];
    this.grid = [Math.ceil(w / this.cell[0]), Math.ceil(h / this.cell[1])];
    this.marks.canvas.width = this.grid[0];
    this.marks.canvas.height = this.grid[1];
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.grid[0], this.grid[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.sheet();
    this.mark(null);
  }

  /** The characters, once per weight. Drawn again when the font arrives. */
  sheet() {
    const { gl, cell: [cw, ch] } = this;
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.canvas.width = cw * RAMP.length;
    ctx.canvas.height = ch * 3;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    [[500, RAMP], [700, RAMP], [800, SOLID]].forEach(([weight, letters], row) => {
      ctx.font = `${weight} ${cw / 0.6}px ${MONO}`;
      [...String(letters)].forEach((letter, i) => ctx.fillText(letter, (i + 0.5) * cw, (row + 0.54) * ch));
    });
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
  }

  mark(marks: Marks | null) {
    const { gl, marks: ctx, cell: [cw, ch], grid, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, grid[0], grid[1]);
    ctx.scale(dpr / cw, dpr / ch);
    ctx.imageSmoothingQuality = 'high';
    marks?.paint(ctx);
    this.pics = (marks?.pics ?? []).slice(0, 3).map(([x, y, w, h]) => [(x * dpr) / cw, (y * dpr) / ch, ((x + w) * dpr) / cw, ((y + h) * dpr) / ch]);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
  }

  /** `time` runs one unit every eight seconds; `reveal` goes from 0 to 1 as the page types itself in. */
  draw(time: number, reveal = 1, finger?: [number, number] | null, tap?: [number, number, number] | null) {
    const { gl, canvas, dpr, grid, cell } = this;
    const { scene, tones, gain, wild } = WORLDS[this.slide];
    const { width, height } = canvas;
    const first = this.scenes.get(scene)!;
    const at = (program: WebGLProgram, name: string) => gl.getUniformLocation(program, name);

    gl.useProgram(first);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[0], 0);
    gl.viewport(0, 0, grid[0], grid[1]);
    gl.uniform2f(at(first, 'grid'), grid[0], grid[1]);
    gl.uniform2f(at(first, 'size'), width, height);
    const [x, y] = finger ? [(finger[0] * dpr) / width - 0.5, 0.5 - (finger[1] * dpr) / height] : [0, 0];
    gl.uniform2f(at(first, 'lean'), x * 0.05 - this.aside[0], y * 0.05 - this.aside[1]);
    gl.uniform1f(at(first, 'T'), time);
    gl.uniform1f(at(first, 'gain'), gain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const { type } = this;
    gl.useProgram(type);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    ['world', 'marks', 'atlas'].forEach((name, unit) => gl.uniform1i(at(type, name), unit));
    gl.uniform2f(at(type, 'cell'), cell[0], cell[1]);
    gl.uniform2f(at(type, 'grid'), grid[0], grid[1]);
    gl.uniform2f(at(type, 'size'), width, height);
    gl.uniform2f(at(type, 'glyphs'), RAMP.length, SOLID.length);
    ['low', 'mid', 'high'].forEach((name, i) => gl.uniform3fv(at(type, name), rgb(tones[i])));
    gl.uniform4fv(at(type, 'shade'), this.shade);
    const boxes = new Float32Array(12);
    this.pics.forEach((box, i) => boxes.set(box, i * 4));
    gl.uniform4fv(at(type, 'pics'), boxes);
    gl.uniform2f(at(type, 'finger'), finger ? finger[0] * dpr : -1e5, finger ? finger[1] * dpr : -1e5);
    gl.uniform3f(at(type, 'tap'), (tap?.[0] ?? 0) * dpr, (tap?.[1] ?? 0) * dpr, tap?.[2] ?? 0);
    gl.uniform1f(at(type, 'T'), time);
    gl.uniform1f(at(type, 'reveal'), reveal);
    gl.uniform1i(at(type, 'wild'), wild ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** Big words for the marks: `middle` is where their capitals are centred. */
export function markWord(ctx: CanvasRenderingContext2D, text: string, x: number, middle: number, font: string, align: CanvasTextAlign = 'left', spacing = '-0.05em') {
  ctx.save();
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = spacing;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  const { actualBoundingBoxAscent: up } = ctx.measureText('0');
  ctx.fillText(text, x, middle + up / 2);
  ctx.restore();
}

export function markBox(ctx: CanvasRenderingContext2D, [x, y, w, h]: Box, bright: boolean) {
  ctx.fillStyle = bright ? '#fff' : '#999';
  ctx.fillRect(x, y, w, h);
}

export function markPicture(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, [x, y, w, h]: Box, whole = false) {
  const k = (whole ? Math.min : Math.max)(w / img.width, h / img.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
  ctx.restore();
}

/** Twenty-four rays round a circle, midnight at the top, each as long as its hour was busy. */
export function markDial(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, hours: number[], peak: number) {
  const max = Math.max(1, ...hours);
  hours.forEach((v, h) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((h - 6) / 24) * Math.PI * 2);
    const thick = radius * (h === peak ? 0.13 : 0.085);
    markBox(ctx, [radius * 1.08, -thick / 2, radius * (0.09 + 0.5 * (v / max)), thick], h === peak);
    ctx.restore();
  });
}
