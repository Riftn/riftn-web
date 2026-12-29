/** The entrance while the street is being built. All three hosts share one clock. */
import { NIGHT, smallArt, streetStill, wantsMotion } from './arcade-view';
import { entranceLift, forgetMoonlight, horizon, moonlight, nightStart, skyWidth } from './street/moonlight';

type LitWindow = Window & { __streetLights?: number; ReactNativeWebView?: { postMessage: (message: string) => void } };
type Point = readonly [number, number];
type Outline = readonly Point[];

/** Pixels from the centre line and top of each production still. Mirror the outlines for the left row. */
interface View {
  width: number;
  height: number;
  roof: Outline;
  machines: Outline[];
  screen: Outline;
  strings: [reach: number, y: number, sag: number, count: number][];
  paving: number;
}

const wide: View = {
  width: 2160, height: 900, paving: 535,
  roof: [[1080, 0], [990, 0], [884, 76], [704, 141], [317, 230], [315, 298], [329, 309],
    [160, 328], [156, 374], [140, 374], [140, 339], [46, 303], [46, 207], [32, 207],
    [32, 177], [24, 156], [4, 146], [1, 120]],
  machines: [
    [[1080, 0], [308, 208], [315, 300], [352, 324], [364, 482], [309, 506], [344, 560], [337, 663], [280, 900], [1080, 900]],
    [[315, 301], [154, 315], [158, 370], [182, 386], [182, 495], [148, 509], [177, 530], [147, 602], [129, 900], [280, 900], [337, 663], [344, 560], [309, 506], [364, 482], [352, 324]],
    [[183, 368], [122, 368], [122, 402], [136, 412], [136, 498], [112, 511], [130, 527], [105, 900], [129, 900], [147, 602], [177, 530], [148, 509], [182, 495]],
    [[136, 399], [102, 399], [102, 421], [111, 430], [89, 900], [105, 900], [130, 527], [112, 511], [136, 498]],
    [[110, 415], [88, 415], [88, 441], [76, 441], [76, 506], [63, 524], [67, 557], [45, 900], [89, 900]],
  ],
  screen: [[358, 325], [677, 269], [698, 477], [366, 478]],
  strings: [[668, 210, 54, 41], [318, 336, 31, 25], [159, 369, 10, 17]],
};

const tall: View = {
  width: 816, height: 960, paving: 400,
  roof: [[408, 61], [101, 162], [98, 216], [122, 237], [121, 253], [54, 262], [54, 289],
    [46, 295], [46, 321], [16, 311], [16, 281], [9, 278], [7, 265], [1, 247]],
  machines: [
    [[408, 0], [96, 153], [97, 218], [131, 238], [123, 357], [84, 388], [122, 413], [115, 494], [48, 960], [408, 960]],
    [[123, 245], [51, 257], [51, 289], [68, 301], [65, 366], [44, 384], [58, 401], [53, 444], [25, 960], [48, 960], [115, 494], [122, 413], [84, 388], [123, 357]],
    [[66, 293], [44, 293], [43, 315], [51, 324], [39, 384], [47, 398], [44, 425], [16, 960], [25, 960], [53, 444], [58, 401], [44, 384], [65, 366]],
    [[48, 316], [38, 316], [37, 339], [33, 381], [39, 406], [10, 960], [16, 960], [44, 425], [47, 398], [39, 384]],
    [[40, 335], [32, 335], [32, 365], [28, 381], [30, 400], [4, 960], [10, 960], [39, 406]],
  ],
  screen: [[140, 236], [408, 176], [408, 372], [141, 370]],
  strings: [[374, 134, 50, 24], [124, 267, 13, 14], [59, 296, 4, 11], [43, 327, 2, 9]],
};

export const powerUp = {
  cabinet: (row: number, right: boolean) => [500, 960, 1160, 1320, 1450][row] + (right ? [245, 105, 85, 70, 60][row] : 0),
  strand: (row: number, fraction: number) => 1620 + row * 144 + (1 - Math.abs(2 * fraction - 1)) * 110,
  hall: 2230, end: 2800,
};

// Match ArcadeStreet on the first paint, before the controls have mounted.
const stillEntrance = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches && !wantsMotion();

export function remainingLightTime() {
  const start = nightStart();
  if (start === undefined || !streetStill() || stillEntrance()) return 0;
  return Math.max(0, start + powerUp.end - performance.now());
}

const fill = 'position:absolute;inset:0;width:100%;height:100%;';
const fade = [{ opacity: 0 }, { opacity: 1 }];

export interface EntranceGame { id: string; title: string; art: string; end?: boolean }

// Only the two unfiltered web games are known before the listings arrive.
// The app supplies its own selection once it knows which games it can open.
const earlyWeb: EntranceGame[] = [
  { id: 'smashed', title: 'Smashed', art: '/arcade/smashed.webp' },
  { id: 'last-chad-standing', title: 'Last Chad Standing', art: '/arcade/last-chad-standing.webp' },
];

/** The moving parts only need compositor animations, even during shader compilation. */
export function lightStreet(box: HTMLElement, app = false, places: readonly EntranceGame[] = app ? [] : earlyWeb): void {
  if (box.childElementCount) return;
  const still = streetStill(), win = window as LitWindow;
  const portrait = still ? still.view === 'tall' : window.matchMedia('(max-aspect-ratio: 17/20)').matches;
  const calm = stillEntrance();
  const start = win.__streetLights ??= performance.now();
  const since = performance.now() - start;
  const play = (part: HTMLElement, frames: Keyframe[], delay: number, duration: number, more: KeyframeAnimationOptions = {}) =>
    part.animate?.(frames, { delay: delay - since, duration, fill: 'both', easing: 'ease-out', ...more });
  const layer = (parent: HTMLElement, css: string) => {
    const node = document.createElement('div');
    node.style.cssText = 'position:absolute;' + css;
    parent.append(node);
    return node;
  };
  box.style.background = NIGHT;
  const view = layer(box, `top:0;left:50%;height:100%;aspect-ratio:${skyWidth(portrait)};transform:translateX(-50%);pointer-events:none`);
  const { night, clouds } = moonlight(portrait);
  for (const image of [night, clouds]) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.style.cssText = `position:absolute;width:100%;height:${horizon * 100}%;top:0;left:0`;
    canvas.getContext('2d')?.drawImage(image, 0, 0);
    view.append(canvas);
    if (!calm && image === clouds) play(canvas, [{ transform: 'translateX(0)' }, { transform: 'translateX(3.6%)' }], 0, 11635, { direction: 'alternate', iterations: Infinity });
  }
  // Release the phone's cover as soon as the moon is painted, even on a slow picture request.
  if (app) requestAnimationFrame(() => { if (box.isConnected) win.ReactNativeWebView?.postMessage('arcade:lights'); });
  if (!still) return; // A street without the square must never display it, even in silhouette.

  const { width, height, roof, machines, strings, screen, paving } = portrait ? tall : wide;
  const stage = layer(view, fill + `top:${entranceLift(portrait) * 100}%;`);
  const half = width / 2;
  const polygon = (points: Outline) => `polygon(${points.map(([x, y]) => `${(half + x) / width * 100}% ${y / height * 100}%`).join(',')})`;
  const skyline = [...roof, ...roof.slice().reverse().map(([x, y]): Point => [-x, y]), [-half, height], [half, height]] as Outline;
  const street = layer(stage, fill + `background:#030918;clip-path:${polygon(skyline)};`);
  const image = (css = '') => {
    const picture = Object.assign(new Image(), { alt: '', decoding: 'sync', fetchPriority: 'high' });
    picture.style.cssText = fill + 'max-width:none;' + css;
    picture.src = still.src;
    street.append(picture);
    return picture;
  };
  // Only allocate the cabinet's own rectangle for each animated layer.
  const cabinet = (shape: Outline, sign: number) => {
    const xs = shape.map(([x]) => half + sign * x), ys = shape.map(([, y]) => y);
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
    const points = xs.map((u, i) => `${100 * (u - x) / w}% ${100 * (ys[i] - y) / h}%`);
    return layer(street, `left:${100 * x / width}%;top:${100 * y / height}%;width:${100 * w / width}%;height:${100 * h / height}%;`
      + `background:url("${still.src}") ${100 * x / (width - w)}% ${100 * y / (height - h || 1)}%/${100 * width / w}% ${100 * height / h}% no-repeat;clip-path:polygon(${points.join(',')})`);
  };
  const animate = !calm && typeof stage.animate === 'function' && since < powerUp.end;
  if (!animate) {
    image();
  } else {
    image('opacity:.085;filter:grayscale(1) contrast(1.3)');
    // Moonlight picks up the paving's real highlights, with a soft edge where the neon reaches it.
    const pool = `radial-gradient(ellipse ${portrait ? 14 : 9}% 44% at 50% ${paving / height * 100 + 24}%,black 12%,transparent 75%)`;
    const silver = image(`filter:grayscale(1) contrast(1.3) sepia(.34) hue-rotate(175deg);mask-image:${pool};-webkit-mask-image:${pool}`);
    const glow = (part: HTMLElement, frames: Keyframe[]) =>
      play(part, frames, powerUp.hall, powerUp.end - powerUp.hall, { easing: 'ease-in-out' });
    glow(silver, [{ opacity: .58 }, { opacity: 0 }]);
    for (const sign of [-1, 1]) {
      const side = (points: Outline) => polygon(points.map(([x, y]) => [sign * x, y]));
      machines.forEach((shape, row) => {
        const on = powerUp.cabinet(row, sign > 0);
        const part = cabinet(shape, sign);
        part.dataset.cabinet = String(row * 2 + (sign > 0 ? 1 : 0));
        // The cutout follows hard cabinet edges above the ground. Below them, fade each side towards the centre.
        const near = Math.min(...shape.map(([x]) => x)), far = Math.max(...shape.map(([x]) => x));
        const top = Math.min(...shape.map(([, y]) => y));
        const floor = 100 * (paving - top) / (height - top);
        const across = (distance: number) => 100 * (distance - near) / (far - near);
        const mask = `linear-gradient(black ${floor - 1}%, transparent ${floor + 4}%),
          linear-gradient(to ${sign > 0 ? 'right' : 'left'}, transparent ${across(portrait ? 31 : 70)}%, black ${across(portrait ? 106 : 240)}%)`;
        part.style.maskImage = mask;
        part.style.webkitMaskImage = mask;
        play(part, row ? fade : [{ opacity: 0 }, { opacity: .16, offset: .35 }, { opacity: 1 }], on, row ? 110 : 250);
        if (row) return;
        // A thin CRT line opens into the nearest two pictures.
        const panel = layer(street, fill + `z-index:1;clip-path:${side(screen)}`);
        const middle = portrait ? 30 : 43, neon = sign < 0 ? '#3dfff4' : '#ff39cf';
        const beam = layer(panel, `top:${middle}%;left:0;width:100%;height:2px;background:white;box-shadow:0 0 4px 2px ${neon},0 0 17px 4px ${neon}`);
        play(beam, [{ opacity: 0 }, { opacity: 1, offset: .24 }, { opacity: 0, transform: 'scaleY(5)' }], on, 280);
      });
    }
    // One exposure for the clock, windows, entrance and their reflection.
    // The full still also closes the cabinet seams without a second flash.
    const hall = image();
    hall.dataset.hall = '';
    glow(hall, fade);
  }

  // The still supplies the hardware. Its old posters and nameplates must never
  // flash before the current street. Keep the glass dark until listings arrive.
  const fronts = portrait ? [
    { sign: [[107, 171], [388, 83], [391, 151], [108, 217]],
      glass: [[142, 230], [399, 177], [395, 365], [318, 364], [318, 345], [338, 334], [335, 318], [321, 311], [307, 318], [304, 334], [316, 345], [315, 364], [134, 368]],
      plate: [[206, 400], [408, 402], [408, 533], [206, 504]],
      rightPlate: [[114, 400], [291, 402], [291, 511], [114, 491]],
      rightGlass: [[142, 230], [399, 177], [395, 365], [158, 369], [158, 353], [171, 342], [168, 331], [156, 325], [143, 332], [142, 343], [154, 354], [154, 369], [133, 369]] },
    { sign: [[57, 263], [119, 252], [119, 281], [56, 289]],
      glass: [[76, 295], [122, 287], [114, 356], [95, 373], [72, 372]] },
  ] : [
    { sign: [[327, 235], [681, 163], [683, 238], [329, 296]],
      glass: [[367, 313], [694, 264], [692, 478], [610, 478], [609, 460], [628, 448], [625, 429], [605, 418], [584, 430], [581, 450], [603, 461], [602, 478], [361, 482]],
      plate: [[457, 523], [687, 521], [709, 557], [709, 671], [457, 650]],
      rightPlate: [[346, 523], [566, 521], [566, 656], [346, 641]],
      rightGlass: [[367, 313], [694, 264], [692, 478], [397, 483], [397, 465], [413, 455], [410, 439], [393, 430], [378, 440], [376, 454], [391, 466], [391, 483], [361, 483]] },
    { sign: [[164, 330], [337, 307], [339, 348], [167, 370]],
      glass: [[187, 380], [339, 364], [332, 472], [308, 490], [186, 490]] },
  ];
  for (const [row, face] of fronts.entries()) for (const side of [-1, 1]) {
    const index = row * 2 + (side > 0 ? 1 : 0), game = places[index];
    const accent = side < 0 ? '#78eaff' : '#f392ff';
    // Give each animated face only its own rectangle in the compositor.
    const panel = (points: number[][]) => {
      const xs = points.map(([x]) => half + side * x), ys = points.map(([, y]) => y);
      const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
      const shape = xs.map((u, i) => `${100 * (u - x) / w}% ${100 * (ys[i] - y) / h}%`);
      const box = layer(street, `left:${100 * x / width}%;top:${100 * y / height}%;width:${100 * w / width}%;height:${100 * h / height}%;background:#030918;clip-path:polygon(${shape.join(',')})`);
      return layer(box, fill);
    };
    const lit = panel(face.sign), screenArt = panel(side > 0 && face.rightGlass ? face.rightGlass : face.glass);
    lit.style.cssText += 'container-type:inline-size;background:linear-gradient(135deg,#060718,#231639,#050919)';
    screenArt.style.background = `radial-gradient(ellipse at center,${accent}66,#101637 60%,#050619)`;
    if (face.plate) {
      const shine = panel(side > 0 && face.rightPlate ? face.rightPlate : face.plate);
      shine.style.background = `radial-gradient(ellipse at bottom,${accent}40,#090919 85%)`;
      if (animate) play(shine, fade, powerUp.cabinet(row, side > 0), 250);
    }
    if (game && !game.end) {
      // The playable cabinet builds its sign from the very same SVG. Fit the
      // whole drawing between the two rails, keeping the lettering upright.
      const [[x0, y0], [x1, y1], [, y2], [, y3]] = face.sign;
      const high = Math.max(y2, y3) - Math.min(y0, y1);
      const centre = (y0 + y1 + y2 + y3) / 4;
      const angle = Math.atan((y1 + y2 - y0 - y3) / (2 * (x1 - x0)));
      const name = layer(lit, `left:4%;width:92%;top:${100 * (centre - Math.min(y0, y1)) / high}%;height:${45 * (y3 - y0 + y2 - y1) / high}%;transform:translateY(-50%) skewY(${side * angle}rad)`);
      const logo = new Image();
      logo.alt = '';
      logo.style.cssText = fill + 'object-fit:contain;filter:drop-shadow(0 0 1.2cqw ' + accent + '88)';
      logo.onerror = () => {
        name.style.cssText += `display:grid;place-items:center;white-space:nowrap;font:900 ${Math.min(11, 124 / game.title.length)}cqw/1 Manrope,sans-serif;color:white`;
        name.textContent = game.title;
      };
      logo.src = `/arcade/signs/${game.id}.svg`;
      name.append(logo);
      const cover = layer(screenArt, fill + 'background-position:center;background-size:cover');
      cover.style.backgroundImage = `url("${(portrait && smallArt(game.art)) || game.art}")`;
    } else {
      layer(lit, 'top:46%;left:18%;width:64%;height:4%;background:' + accent + ';box-shadow:0 0 8px ' + accent);
    }
    layer(screenArt, fill + 'background:repeating-linear-gradient(#03112824 0 1px,transparent 1px 3px)');
    if (animate) for (const part of [lit, screenArt]) play(part, fade, powerUp.cabinet(row, side > 0), row ? 110 : 250);
  }

  // Draw the strings separately so the new sky is visible between the bulbs.
  strings.forEach(([reach, y, sag, count], row) => {
    const arc = (u: number) => y - sag * u * u;
    const strand = layer(stage, fill);
    strand.dataset.strand = String(row);
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1), u = 2 * f - 1, x = half + u * reach;
      const at = `left:${100 * x / width}%;top:${100 * arc(u) / height}%;`;
      if (i + 1 < count) {
        const dx = 2 * reach / (count - 1), dy = arc(u + 2 / (count - 1)) - arc(u);
        layer(strand, at + `width:${100 * Math.hypot(dx, dy) / width}%;height:1px;background:#060813;transform-origin:left;transform:rotate(${Math.atan2(dy, dx)}rad)`);
      }
      const bulb = layer(strand, at + `height:${(portrait ? 4.2 : 6) / (1 + row * .54)}%;aspect-ratio:1;translate:-50% -45%;background:radial-gradient(closest-side,#fff9dc 12%,#ffc473b8 21%,#ffa55040 43%,transparent)`);
      bulb.dataset.bulb = String(i);
      if (!calm && since < powerUp.end) play(bulb, fade, powerUp.strand(row, f), 65);
    }
  });
}

export function lightsDone() {
  forgetMoonlight();
}
