/** Draw the sky immediately. Once the first frame is painted, remove the
 * shadows from that same live street. Never swap a lit poster for a 3D one. */
import { NIGHT, streetStill, wantsMotion } from './arcade-view';
import { entranceLift, forgetMoonlight, horizon, moonlight, skyWidth } from './street/moonlight';

type LitWindow = Window & { __streetLights?: number; ReactNativeWebView?: { postMessage: (message: string) => void } };
type Point = readonly [number, number];
type Outline = readonly Point[];

/** Entrance coordinates at the fixed initial lens, mirrored for the left row. */
interface View {
  width: number;
  height: number;
  roof: Outline;
  machines: Outline[];
}

const wide: View = {
  width: 2160, height: 900,
  roof: [[1080, 0], [990, 0], [884, 76], [704, 141], [317, 230], [315, 298], [329, 309],
    [160, 328], [156, 374], [140, 374], [122, 366], [122, 350], [44, 314], [44, 244], [30, 244],
    [29, 220], [19, 208], [3, 202], [1, 188]],
  machines: [
    [[1080, 0], [308, 208], [315, 300], [352, 324], [364, 482], [309, 506], [344, 560], [337, 663], [280, 900], [1080, 900]],
    [[315, 301], [154, 315], [158, 370], [182, 386], [182, 495], [148, 509], [177, 530], [147, 602], [129, 900], [280, 900], [337, 663], [344, 560], [309, 506], [364, 482], [352, 324]],
    [[183, 368], [122, 368], [122, 402], [136, 412], [136, 498], [112, 511], [130, 527], [105, 900], [129, 900], [147, 602], [177, 530], [148, 509], [182, 495]],
    [[136, 399], [102, 399], [102, 421], [111, 430], [89, 900], [105, 900], [130, 527], [112, 511], [136, 498]],
    [[110, 415], [88, 415], [88, 441], [76, 441], [76, 506], [63, 524], [67, 557], [45, 900], [89, 900]],
  ],
};

const tall: View = {
  width: 816, height: 960,
  roof: [[408, 61], [101, 162], [98, 216], [122, 237], [121, 253], [54, 262], [54, 289],
    [45, 292], [45, 325], [19, 315], [19, 284], [13, 277], [11, 265], [1, 249]],
  machines: [
    [[408, 0], [96, 153], [97, 218], [131, 238], [123, 357], [84, 388], [122, 413], [115, 494], [48, 960], [408, 960]],
    [[123, 245], [51, 257], [51, 289], [68, 301], [65, 366], [44, 384], [58, 401], [53, 444], [25, 960], [48, 960], [115, 494], [122, 413], [84, 388], [123, 357]],
    [[66, 293], [44, 293], [43, 315], [51, 324], [39, 384], [47, 398], [44, 425], [16, 960], [25, 960], [53, 444], [58, 401], [44, 384], [65, 366]],
    [[48, 316], [38, 316], [37, 339], [33, 381], [39, 406], [10, 960], [16, 960], [44, 425], [47, 398], [39, 384]],
    [[40, 335], [32, 335], [32, 365], [28, 381], [30, 400], [4, 960], [10, 960], [39, 406]],
  ],
};

export const powerUp = {
  cabinet: (row: number, right: boolean) => [500, 960, 1160, 1320, 1450][row] + (right ? [245, 105, 85, 70, 60][row] : 0),
  strand: (row: number, fraction: number) => 1620 + row * 144 + (1 - Math.abs(2 * fraction - 1)) * 110,
  hall: 2230, end: 2800,
};

const fill = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
const layer = (parent: HTMLElement, css: string) => {
  const part = document.createElement('div');
  part.style.cssText = css;
  parent.append(part);
  return part;
};

function layout(box: HTMLElement, portrait: boolean) {
  const view = layer(box, `position:absolute;top:0;left:50%;height:100%;aspect-ratio:${skyWidth(portrait)};transform:translateX(-50%);pointer-events:none`);
  const { width, height, roof, machines } = portrait ? tall : wide;
  const half = width / 2;
  const polygon = (points: Outline) => `polygon(${points.map(([x, y]) => `${(half + x) / width * 100}% ${y / height * 100}%`).join(',')})`;
  const skyline: Outline = [...roof, ...roof.slice().reverse().map(([x, y]): Point => [-x, y]), [-half, height], [half, height]];
  const stage = layer(view, fill + `top:${entranceLift(portrait) * 100}%;clip-path:${polygon(skyline)}`);
  return { view, stage, machines, width, height, half, polygon };
}

const quiet = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches && !wantsMotion();

export function lightStreet(box: HTMLElement, app = false): void {
  if (box.childElementCount) return;
  const still = streetStill(), win = window as LitWindow;
  const portrait = window.matchMedia('(max-aspect-ratio: 17/20)').matches;
  const start = win.__streetLights ??= performance.now();
  box.style.background = NIGHT;
  const { view, stage, machines, polygon } = layout(box, portrait);
  const { night, clouds } = moonlight(portrait);
  for (const image of [night, clouds]) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.style.cssText = fill + `height:${horizon * 100}%`;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
    view.insertBefore(canvas, stage);
    if (!quiet() && image === clouds) {
      canvas.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(3.6%)' }],
        { delay: start - performance.now(), duration: 11635, direction: 'alternate', iterations: Infinity, easing: 'ease-out' });
    }
  }
  if (app) requestAnimationFrame(() => { if (box.isConnected) win.ReactNativeWebView?.postMessage('arcade:lights'); });
  if (!still) return;
  // The games change order. Only the clock tower and the wet centre of the
  // street can come from the still, never yesterday's screens or marquees.
  stage.style.background = 'radial-gradient(ellipse at 50% 30%, #10172a, #030918 60%)';
  for (const side of [-1, 1]) {
    machines.forEach((shape, row) => {
      const points: Outline = shape.map(([x, y]) => [side * x, y]);
      const shade = layer(stage, fill);
      shade.style.clipPath = polygon(points);
      shade.style.background = `linear-gradient(${side > 0 ? 105 : 255}deg, #172038, #070c1b ${54 + row}%, #020513 92%)`;
    });
  }
  const dim = new Image();
  dim.alt = '';
  dim.style.cssText = fill + 'max-width:none;opacity:.075;filter:grayscale(1)';
  const span = portrait ? 3.8 : 3.2;
  dim.style.maskImage = dim.style.webkitMaskImage =
    `linear-gradient(90deg, transparent ${50 - span}%, black 49%, black 51%, transparent ${50 + span}%)`;
  dim.src = still.src;
  stage.append(dim);
}

const waitingForRows = new WeakMap<HTMLElement, () => void>();

/** Called after the draw with every bulb lit has cleared the graphics queue. */
export function rowsPainted(host: HTMLElement) {
  const veil = host.querySelector<HTMLElement>('[data-street-shadows]');
  if (!veil) return;
  const start = waitingForRows.get(veil);
  if (!start) return;
  waitingForRows.delete(veil);
  start();
}

/** Hold only the dark silhouettes while shaders and images arrive. The visible
 * cabinets, signs, reflections and hall always belong to the playable canvas. */
export function uncoverStreet(host: HTMLElement, finished?: () => void): number {
  if (quiet() || !streetStill() || typeof host.animate !== 'function') return 0;
  const portrait = host.clientWidth / host.clientHeight <= .85;
  const veil = layer(host, fill + 'overflow:hidden');
  veil.dataset.streetShadows = '';
  const { stage, machines, width, height, half, polygon } = layout(veil, portrait);
  const dark = fill + 'background:#030918;';
  // The moon has already been up while the renderer prepared the scene.
  const lead = 320;
  veil.dataset.litAt = String(performance.now() - lead);
  const lift = (part: HTMLElement, delay: number, duration: number) => {
    return part.animate([{ opacity: .94 }, { opacity: 0 }], {
      delay: delay - lead, duration, easing: 'ease-in-out', fill: 'both',
    });
  };
  for (const side of [-1, 1]) {
    machines.forEach((shape, row) => {
      // Cover the sloping top edge up to the skyline, and overlap the edges
      // slightly so antialiasing cannot draw bright lines between cabinets.
      const xs = shape.map(([x]) => half + side * x), ys = shape.map(([, y]) => y);
      const left = Math.min(...xs), top = Math.min(...ys);
      const w = Math.max(...xs) - left, h = Math.max(...ys) - top;
      const points = xs.map((x, i) => `${100 * (x - left) / w}% ${100 * (ys[i] - top) / h}%`);
      const shade = layer(stage, dark + `left:${100 * left / width}%;top:${100 * top / height}%;width:${100 * w / width}%;height:${100 * h / height}%;`
        + `clip-path:polygon(${points.join(',')});transform:scale(${1 + 4 / w},${1 + 4 / h})`);
      shade.dataset.cabinet = String(row * 2 + (side > 0 ? 1 : 0));
      lift(shade, powerUp.cabinet(row, side > 0), row ? 145 : 270);
    });
  }
  // One continuous exposure for the clock, windows, doors and their reflection.
  const edge: Outline = portrait
    ? [[46, 0], [46, 330], [42, 336], [42, 392], [44, 408], [71, 960]]
    : [[142, 0], [142, 381], [112, 409], [106, 481], [85, 539], [150, 900]];
  const centre: Outline = [...edge, ...edge.slice().reverse().map(([u, v]): Point => [-u, v])];
  const hall = layer(stage, dark + `clip-path:${polygon(centre)}`);
  const pool = `linear-gradient(90deg, transparent ${portrait ? 41 : 43}%, black 49%, black 51%, transparent ${portrait ? 59 : 57}%)`;
  const spill = `linear-gradient(black 0 ${portrait ? 41 : 60}%, transparent ${portrait ? 50 : 69}%), ${pool}`;
  hall.style.maskImage = hall.style.webkitMaskImage = spill;
  hall.dataset.hall = '';
  const glow = lift(hall, powerUp.hall, powerUp.end - powerUp.hall);
  // The compositor can outrun the canvas. Catch up on the delay only, so a
  // late draw still gets the entire glow and an early one keeps the rhythm.
  if (finished && glow) {
    const began = performance.now();
    glow.pause();
    glow.onfinish = () => { if (host.contains(veil)) finished(); };
    waitingForRows.set(veil, () => {
      glow.currentTime = Math.min(powerUp.hall - lead, performance.now() - began);
      glow.play();
    });
  }
  return powerUp.end - lead;
}

export function lightsDone() {
  forgetMoonlight();
}
