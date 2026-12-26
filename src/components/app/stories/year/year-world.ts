import type { YearSlide } from './year';
import { FLY_SHADER, FLY_VERTEX, WORLDS, sceneShader, TYPE_SHADER } from './year-scenes';

/** Light to heavy: the character says how bright its spot is. */
const RAMP = ' .\'`,:;~-=+*oxcCJO0Q#%&@';
/** What digits, bars and rain are made of. */
const SOLID = '#%@&8B$WM0Q';
export const MONO = "'JetBrains Mono', Manrope, ui-monospace, monospace";

export type Box = [x: number, y: number, w: number, h: number];
/** What a page marks over its world, in page units. `foot` is where a picture as wide as the page crumbles away. */
export interface Marks { paint: (ctx: CanvasRenderingContext2D) => void; foot?: number }

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

const COVER = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

function compile(gl: WebGL2RenderingContext, fragment: string, vertex = COVER): WebGLProgram {
  const program = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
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

/** Everything a page's world is drawn from, kept while it turns into the next one. */
interface Look {
  slide: YearSlide['type'];
  shade: [number, number, number, number];
  hold: { spot: [number, number]; at: [number, number] };
  quiet: Box[];
  foot: number;
}
/** `p` runs from 0, the old page, to 1, the new one. `y` is how high up the hand is, in page units. */
export interface Turn { p: number; way: 1 | -1; y: number; zoom: number }

/** Pairs what is marked on two pages, so neighbours stay neighbours: in strips from left to right, each from top to bottom. */
export function pairCells(from: [number, number][], to: [number, number][], grid: [number, number], way: number): Float32Array {
  const strips = (cells: [number, number][]) => {
    const sorted = [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return Array.from({ length: 28 }, (_, i) => sorted
      .slice(Math.floor((i / 28) * sorted.length), Math.floor(((i + 1) / 28) * sorted.length))
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]));
  };
  const [a, b] = [strips(from), strips(to)];
  const out: number[] = [];
  a.forEach((left, i) => {
    const right = b[i];
    const n = Math.max(left.length, right.length);
    for (let k = 0; k < n; k++) {
      const l = left[Math.floor((k / n) * left.length)];
      const r = right[Math.floor((k / n) * right.length)];
      // Nothing to come from or go to: past the edge of the page.
      const [lx, ly] = l ?? [r[0] + way * grid[0], r[1]];
      const [rx, ry] = r ?? [l[0] - way * grid[0], l[1]];
      out.push(lx, ly, rx, ry);
    }
  });
  return new Float32Array(out);
}

/**
 * A scene drawn entirely in characters. First the scene, one dot per character; then every dot
 * becomes the character that weighs as much, taken from a sheet drawn in our mono font.
 */
export class YearWorld {
  readonly canvas = document.createElement('canvas');
  private readonly gl: WebGL2RenderingContext;
  private readonly type: WebGLProgram;
  private readonly fly: WebGLProgram;
  private readonly flight: WebGLVertexArrayObject;
  private readonly pairs: WebGLBuffer;
  private readonly small = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  private left: Look | null = null;
  private leaving: [number, number][] = [];
  private flying = 0;
  private readonly scenes = new Map<string, WebGLProgram>();
  private readonly textures: WebGLTexture[];
  private readonly frame: WebGLFramebuffer;
  private readonly marks: CanvasRenderingContext2D;
  private slide: YearSlide['type'] = 'cover';
  private cell = [1, 1];
  private grid = [1, 1];
  private dpr = 1;
  private foot = 0;
  /** Marks keep their own edges, so words stay sharp whatever size the characters are. */
  private sharp = 1;
  /** Where the scene goes dark, as heights: gone below the first, whole from the second, dark again from the third to the fourth. */
  shade: [number, number, number, number] = [0.11, 0.46, 1.1, 1.2];
  /** The spot of the scene that is held, and where on the page it is held: both 0 in the middle, 1 across a phone, y up. */
  hold: { spot: [number, number]; at: [number, number] } = { spot: [0, 0], at: [0, 0] };
  /** Blocks of text the scene goes quiet behind, in page units. */
  quiet: Box[] = [];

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
    this.marks = document.createElement('canvas').getContext('2d')!;
    this.type = compile(gl, TYPE_SHADER);
    this.fly = compile(gl, FLY_SHADER, FLY_VERTEX);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.textures = [gl.LINEAR, gl.LINEAR, gl.NEAREST, gl.LINEAR, gl.LINEAR].map((filter, unit) => {
      const texture = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return texture;
    });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.frame = gl.createFramebuffer()!;
    this.flight = gl.createVertexArray()!;
    this.pairs = gl.createBuffer()!;
    gl.bindVertexArray(this.flight);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pairs);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.bindVertexArray(null);
  }

  /** The characters something marked covers: letters, bars and pictures, not the black round them. */
  private covered(): [number, number][] {
    const { small, marks, grid: [w, h], cell, canvas } = this;
    Object.assign(small.canvas, { width: w, height: h });
    small.imageSmoothingQuality = 'medium';
    small.drawImage(marks.canvas, 0, 0, canvas.width / cell[0], canvas.height / cell[1]);
    const { data } = small.getImageData(0, 0, w, h);
    const out: [number, number][] = [];
    for (let i = 0; i < w * h; i++) {
      const [r, a] = [data[i * 4], data[i * 4 + 3]];
      if (a > 180 && (a < 230 || r > 90)) out.push([i % w, Math.floor(i / w)]);
    }
    return out;
  }

  /** Marks something more over what is there already. */
  also(paint: (ctx: CanvasRenderingContext2D) => void) { paint(this.marks); }

  /** Keeps the page that is showing, so the next one can grow out of it. Before `setup`. */
  leave() {
    const { gl, slide, shade, hold, quiet, foot } = this;
    this.left = { slide, shade, hold, quiet, foot };
    this.leaving = this.covered();
    gl.activeTexture(gl.TEXTURE4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.marks.canvas);
  }

  /** Where everything that left has to land. After the new page is marked. */
  aim(way: 1 | -1) {
    const { gl } = this;
    const pairs = pairCells(this.leaving, this.covered(), [this.grid[0], this.grid[1]], way);
    this.flying = pairs.length / 4;
    gl.bindVertexArray(null);
    const back = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pairs);
    gl.bufferData(gl.ARRAY_BUFFER, pairs, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, back);
  }

  /** The turn is over. */
  arrive() {
    this.left = null;
    this.flying = 0;
  }

  get turning() { return !!this.left; }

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
    if (this.left) linked(gl, this.fly);
    this.slide = slide;
    this.dpr = dpr;
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) Object.assign(this.canvas, { width: w, height: h });
    this.cell = [Math.max(3, Math.round(cell * dpr)), Math.max(5, Math.round(cell * dpr * 1.7))];
    this.grid = [Math.ceil(w / this.cell[0]), Math.ceil(h / this.cell[1])];
    this.sharp = Math.min(1, Math.sqrt(1.6e6 / (w * h)));
    Object.assign(this.marks.canvas, { width: Math.ceil(w * this.sharp), height: Math.ceil(h * this.sharp) });
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.grid[0], this.grid[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    if (this.left) {
      gl.activeTexture(gl.TEXTURE3);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.grid[0], this.grid[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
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
    const { gl, marks: ctx, dpr, sharp } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(dpr * sharp, dpr * sharp);
    ctx.imageSmoothingQuality = 'high';
    marks?.paint(ctx);
    this.foot = (marks?.foot ?? 0) * dpr;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
  }

  /** `time` runs one unit every eight seconds; `reveal` goes from 0 to 1 as the page types itself in; `zoom` above 1 is further away. */
  draw(time: number, reveal = 1, zoom = 1, finger?: [number, number] | null, tap?: [number, number, number] | null, turn?: Turn | null) {
    const { gl, canvas, dpr, grid, cell } = this;
    const { width, height } = canvas;
    const { left } = this;
    const at = (program: WebGLProgram, name: string) => gl.getUniformLocation(program, name);
    const scenery = ({ slide, hold: { spot, at: place } }: Pick<Look, 'slide' | 'hold'>, texture: WebGLTexture, zoom: number) => {
      const { scene, gain } = WORLDS[slide];
      const first = this.scenes.get(scene)!;
      gl.useProgram(first);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.viewport(0, 0, grid[0], grid[1]);
      gl.uniform2f(at(first, 'grid'), grid[0], grid[1]);
      gl.uniform2f(at(first, 'size'), width, height);
      gl.uniform3f(at(first, 'lean'), spot[0] - place[0] * zoom, spot[1] - place[1] * zoom, zoom);
      gl.uniform1f(at(first, 'T'), time);
      gl.uniform1f(at(first, 'gain'), gain);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    scenery({ slide: this.slide, hold: this.hold }, this.textures[0], zoom);
    if (left && turn) scenery(left, this.textures[3], turn.zoom);

    const { type } = this;
    gl.useProgram(type);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    ['world', 'marks', 'atlas', 'world0', 'marks0'].forEach((name, unit) => gl.uniform1i(at(type, name), unit));
    const along = [left && turn ? Math.min(turn.p, 0.9999) : 1, turn?.way ?? 1, (turn?.y ?? 0) * dpr] as const;
    gl.uniform3f(at(type, 'turn'), ...along);
    gl.uniform2f(at(type, 'cell'), cell[0], cell[1]);
    gl.uniform2f(at(type, 'grid'), grid[0], grid[1]);
    gl.uniform2f(at(type, 'size'), width, height);
    gl.uniform2f(at(type, 'glyphs'), RAMP.length, SOLID.length);
    const dress = (look: Look, tail: string) => {
      const { tones, wild } = WORLDS[look.slide];
      ['low', 'mid', 'high'].forEach((name, i) => gl.uniform3fv(at(type, name + tail), rgb(tones[i])));
      gl.uniform4fv(at(type, `shade${tail}`), look.shade);
      const quiet = new Float32Array(32);
      look.quiet.slice(0, 8).forEach(([x, y, w, h], i) => quiet.set([x * dpr, y * dpr, (x + w) * dpr, (y + h) * dpr], i * 4));
      gl.uniform4fv(at(type, `quiet${tail}`), quiet);
      gl.uniform1f(at(type, `foot${tail}`), look.foot);
      gl.uniform1i(at(type, `wild${tail}`), wild ? 1 : 0);
    };
    const now: Look = { slide: this.slide, shade: this.shade, hold: this.hold, quiet: this.quiet, foot: this.foot };
    dress(now, '');
    dress(left ?? now, '0');
    gl.uniform2f(at(type, 'finger'), finger ? finger[0] * dpr : -1e5, finger ? finger[1] * dpr : -1e5);
    gl.uniform3f(at(type, 'tap'), (tap?.[0] ?? 0) * dpr, (tap?.[1] ?? 0) * dpr, tap?.[2] ?? 0);
    gl.uniform1f(at(type, 'T'), time);
    gl.uniform1f(at(type, 'reveal'), reveal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!left || !turn || !this.flying) return;

    const { fly } = this;
    gl.useProgram(fly);
    gl.bindVertexArray(this.flight);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(at(fly, 'marks'), 1);
    gl.uniform1i(at(fly, 'atlas'), 2);
    gl.uniform1i(at(fly, 'marks0'), 4);
    gl.uniform3f(at(fly, 'turn'), ...along);
    gl.uniform2f(at(fly, 'cell'), cell[0], cell[1]);
    gl.uniform2f(at(fly, 'size'), width, height);
    gl.uniform2f(at(fly, 'glyphs'), RAMP.length, SOLID.length);
    gl.uniform2f(at(fly, 'finger'), finger ? finger[0] * dpr : -1e5, finger ? finger[1] * dpr : -1e5);
    gl.uniform1f(at(fly, 'T'), time);
    ['mid', 'high'].forEach((name, i) => {
      gl.uniform3fv(at(fly, name), rgb(WORLDS[this.slide].tones[i + 1]));
      gl.uniform3fv(at(fly, `${name}0`), rgb(WORLDS[left.slide].tones[i + 1]));
    });
    // Two fainter copies a moment behind are the tail.
    for (const late of [2, 1, 0]) {
      gl.uniform1f(at(fly, 'late'), late);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.flying);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  dispose() {
    this.canvas.remove();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

const TURN = Math.PI * 2;
const part = (v: number) => Math.min(1, Math.max(0, v));
/** Comes in fast and settles. */
const settle = (p: number) => 1 - (1 - part(p)) ** 4;
/** Goes a little past where it stops, then comes back. */
const spring = (p: number) => { const q = part(p) - 1; return 1 + 2.4 * q ** 3 + 1.4 * q ** 2; };

/**
 * Big words for the marks: `middle` is where their capitals are centred. With `t`, the seconds the page
 * has been open, numbers roll to their place, letters climb up, and then a ripple keeps running along them.
 */
export function markWord(ctx: CanvasRenderingContext2D, text: string, x: number, middle: number, font: string, align: CanvasTextAlign = 'left', spacing = '-0.05em', t?: number) {
  ctx.save();
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = spacing;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const { actualBoundingBoxAscent: up } = ctx.measureText('0');
  const from = align === 'center' ? x - ctx.measureText(text).width / 2 : x;
  const letters = [...text];
  // A letter with neighbours it joins, or one that sits on another, cannot be moved on its own.
  if (t === undefined || !/^[\u0020-\u024f]*$/.test(text)) {
    outlined(ctx, up, [[text, from, middle + up / 2]]);
    ctx.restore();
    return;
  }
  const still: Placed[] = [];
  letters.forEach((letter, i) => {
    const at = from + ctx.measureText(letters.slice(0, i).join('')).width;
    const age = t - 0.12 - i * 0.08;
    const wave = (t - i * 0.09) % 4.5;
    const hop = t > 3 && wave < 0.55 ? Math.sin((wave / 0.55) * Math.PI) * up * 0.1 : 0;
    const base = middle + up / 2 + Math.sin(t * 1.9 - i * 0.75) * up * 0.018 - hop;
    if (age >= 1) return void still.push([letter, at, base]);
    ctx.save();
    ctx.beginPath();
    ctx.rect(at - up, base - up * 1.12, up * 3, up * 1.24);
    ctx.clip();
    if (/\d/.test(letter)) {
      const wide = ctx.measureText(letter).width;
      const v = Number(letter) - (1 - settle(age)) * (7 + i * 2);
      const low = Math.floor(v);
      outlined(ctx, up, [low, low + 1].map((n, k): Placed => {
        const digit = String(((n % 10) + 10) % 10);
        return [digit, at + (wide - ctx.measureText(digit).width) / 2, base + (k - (v - low)) * up * 1.3];
      }));
    } else if (age > 0) outlined(ctx, up, [[letter, at, base + (1 - spring(age / 0.7)) * up * 1.3]]);
    ctx.restore();
  });
  outlined(ctx, up, still);
  ctx.restore();
}

type Placed = [text: string, x: number, y: number];
/** Letters with black round them, all the black first. */
function outlined(ctx: CanvasRenderingContext2D, size: number, words: Placed[]) {
  ctx.strokeStyle = '#000';
  ctx.lineWidth = Math.max(6, size * 0.12);
  for (const [text, x, y] of words) ctx.strokeText(text, x, y);
  ctx.fillStyle = '#fff';
  for (const [text, x, y] of words) ctx.fillText(text, x, y);
}

export function markBox(ctx: CanvasRenderingContext2D, [x, y, w, h]: Box, bright: boolean, round = 3) {
  ctx.fillStyle = '#000';
  ctx.fillRect(x - round, y - round, w + round * 2, h + round * 2);
  ctx.fillStyle = bright ? '#fff' : '#999';
  ctx.fillRect(x, y, w, h);
}

/** A column that springs up from its foot and then never quite stands still. */
export function markBar(ctx: CanvasRenderingContext2D, [x, y, w, h]: Box, bright: boolean, order: number, t?: number) {
  const k = t === undefined ? 1 : spring((t - 0.25 - order * 0.05) / 0.9) * (1 + 0.025 * Math.sin(t * 2.6 - order * 0.6));
  if (k > 0) markBox(ctx, [x, y + h * (1 - k), w, h * k], bright);
}

/** A picture. It is laid on a little thinner than anything else, which is how the engine knows it is one. */
export function markPicture(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, [x, y, w, h]: Box, tilt = 0, edge = 5) {
  const k = Math.max(w / img.width, h / img.height);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = '#000';
  ctx.fillRect(-edge, -edge, w + edge * 2, h + edge * 2);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 0.8;
  ctx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
  ctx.restore();
}

/** Twenty-four rays round a circle, midnight at the top, each as long as its hour was busy. A hand goes round and lifts them. */
export function markDial(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, hours: number[], peak: number, t?: number) {
  const max = Math.max(1, ...hours);
  hours.forEach((v, h) => {
    const grown = t === undefined ? 1 : spring((t - 0.2 - h * 0.045) / 0.7);
    if (grown <= 0) return;
    const behind = t === undefined ? 1 : (((t * 0.16 - h / 24) % 1) + 1) % 1;
    const lift = t === undefined ? 0 : Math.exp(-behind * 9) * part(t - 1.6);
    const beat = t !== undefined && h === peak ? 0.05 * Math.sin(t * 5) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((h - 6) / 24) * TURN);
    const thick = radius * (h === peak ? 0.15 : 0.1);
    markBox(ctx, [radius * 1.08, -thick / 2, radius * (0.09 + 0.5 * (v / max) + 0.1 * lift + beat) * grown, thick], h === peak || lift > 0.45, 2);
    ctx.restore();
  });
}
