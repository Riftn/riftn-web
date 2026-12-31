/** The night before the street is there: the same sky, and a short string of
 * lamps that keeps running, so nobody wonders whether anything happens. The
 * real street then comes up out of the dark and lights itself (street/power.ts). */
import { NIGHT } from './arcade-view';
import { forgetMoonlight, horizon, moonlight, nightStart, skyWidth } from './street/moonlight';

type LitWindow = Window & { __streetLights?: number; ReactNativeWebView?: { postMessage: (message: string) => void } };

/** Milliseconds after the street has appeared, when each part of it is switched on. */
export const powerUp = {
  cabinet: (row: number, right: boolean) => [500, 960, 1160, 1320, 1450][row] + (right ? [245, 105, 85, 70, 60][row] : 0),
  /** How long one machine takes to warm up. */
  warm: 420,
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

const LAMPS = 7, ROUND = 1540;
/** Only opacity moves, so the browser keeps it going while the page is busy building the street. */
function lampString(box: HTMLElement) {
  const string = layer(box, 'position:absolute;top:44%;left:50%;width:150px;height:30px;transform:translate(-50%,-100%);pointer-events:none');
  string.dataset.streetLamps = '';
  const sag = (i: number) => 14 - 14 * ((2 * i) / (LAMPS - 1) - 1) ** 2;
  const points = Array.from({ length: 25 }, (_, i) => i / 24 * (LAMPS - 1)).map((i) => `${12 + 21 * i} ${2 + sag(i)}`).join(' ');
  string.innerHTML = `<svg width="150" height="30" fill="none" style="position:absolute;inset:0"><polyline points="${points}" stroke="#6d4a33" stroke-width="1.2"/></svg>`;
  const since = performance.now() - (nightStart() ?? performance.now());
  for (let i = 0; i < LAMPS; i++) {
    const at = `position:absolute;left:${12 + 21 * i}px;top:${6 + sag(i)}px;`;
    layer(string, `${at}width:7px;height:8px;margin:-4px;border-radius:50%;background:#3a3036`);
    const glow = layer(string, `${at}width:44px;height:44px;margin:-22px;opacity:.25;background:radial-gradient(circle,#fff6dc 0 8%,#ffdf9e 12%,rgba(255,168,72,.45) 20%,rgba(255,140,50,.12) 42%,transparent 66%)`);
    glow.animate?.([{ opacity: .08 }, { opacity: 1, offset: .22 }, { opacity: .7, offset: .45 }, { opacity: .08, offset: .85 }, { opacity: .08 }],
      { duration: ROUND, iterations: Infinity, easing: 'ease-in-out', delay: i * 130 - ROUND - since % ROUND });
  }
}

export function lightStreet(box: HTMLElement, app = false): void {
  if (box.childElementCount) return;
  const win = window as LitWindow;
  const portrait = window.matchMedia('(max-aspect-ratio: 17/20)').matches;
  win.__streetLights ??= performance.now();
  box.style.background = NIGHT;
  const view = layer(box, `position:absolute;top:0;left:50%;height:100%;aspect-ratio:${skyWidth(portrait)};transform:translateX(-50%);pointer-events:none`);
  const { night } = moonlight(portrait);
  const canvas = document.createElement('canvas');
  canvas.width = night.width;
  canvas.height = night.height;
  canvas.style.cssText = fill + `height:${horizon * 100}%`;
  canvas.getContext('2d')?.drawImage(night, 0, 0);
  view.append(canvas);
  // The sky goes down into the dark where the street will stand.
  layer(box, fill + `background:linear-gradient(transparent 22%, ${NIGHT} 60%)`);
  lampString(box);
  if (app) requestAnimationFrame(() => { if (box.isConnected) win.ReactNativeWebView?.postMessage('arcade:lights'); });
}

export function lightsDone() {
  forgetMoonlight();
}
