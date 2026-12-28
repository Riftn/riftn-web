/**
 * The street while it loads: its own entrance in the dark, where the bulbs come on one by one, then the town hall,
 * then the machines. The lit street fades in over the same view. Only opacity moves, so the browser keeps it going
 * while the page is busy building the street.
 */
import { NIGHT, streetStill, type Still } from './arcade-view';

/** When the lights began, so every screen that shows them carries on from the one before. */
type LitWindow = Window & { __streetLights?: number; ReactNativeWebView?: { postMessage: (message: string) => void } };

type Spot = readonly [number, number];
interface Lights { left: Spot[]; right: Spot[]; far: [Spot[], Spot[]]; string: { from: number; gap: number; count: number; top: number; sag: number; reach: number } }
/** Outlines on the two pictures. Everything counts from the middle of the top, in heights of the screen. */
const LIGHTS: Record<Still['view'], Lights> = {
  wide: {
    left: [[-2, 0.07], [-0.678, 0.109], [-0.283, 0.236], [-0.286, 0.322], [-0.328, 0.344], [-0.328, 0.533], [-0.267, 0.578], [-0.317, 0.622], [-0.317, 0.79], [0, 0.79], [0, 1], [-2, 1]],
    right: [[2, 0.07], [0.678, 0.109], [0.283, 0.236], [0.286, 0.322], [0.328, 0.344], [0.328, 0.533], [0.267, 0.578], [0.317, 0.622], [0.317, 0.79], [0, 0.79], [0, 1], [2, 1]],
    far: [
      [[-0.328, 0.317], [-0.222, 0.317], [-0.156, 0.433], [-0.144, 0.611], [-0.13, 0.9], [-0.317, 0.9], [-0.317, 0.622], [-0.267, 0.578], [-0.328, 0.533]],
      [[0.328, 0.317], [0.222, 0.317], [0.156, 0.433], [0.144, 0.611], [0.13, 0.9], [0.317, 0.9], [0.317, 0.622], [0.267, 0.578], [0.328, 0.533]],
    ],
    string: { from: -16, gap: 0.041, count: 33, top: 0.2, sag: 0.0644, reach: 0.6556 },
  },
  tall: {
    left: [[-2, 0], [-0.231, 0.121], [-0.088, 0.169], [-0.089, 0.213], [-0.115, 0.237], [-0.11, 0.379], [-0.074, 0.406], [-0.11, 0.438], [-0.106, 0.51], [0.05, 0.51], [0.05, 1], [-2, 1]],
    right: [[2, 0], [0.231, 0.118], [0.088, 0.169], [0.089, 0.216], [0.118, 0.237], [0.11, 0.379], [0.074, 0.406], [0.11, 0.438], [0.11, 0.51], [-0.05, 0.51], [-0.05, 1], [2, 1]],
    far: [
      [[-0.124, 0.246], [-0.071, 0.246], [-0.053, 0.332], [-0.053, 0.424], [-0.05, 0.7], [-0.106, 0.7], [-0.11, 0.438], [-0.074, 0.406], [-0.115, 0.379]],
      [[0.124, 0.246], [0.071, 0.246], [0.053, 0.332], [0.053, 0.424], [0.05, 0.7], [0.11, 0.7], [0.11, 0.438], [0.074, 0.406], [0.115, 0.379]],
    ],
    string: { from: -7.5, gap: 0.0353, count: 16, top: 0.135, sag: 0.0249, reach: 0.2299 },
  },
};

/** Milliseconds from the start. */
const HALL = 1050, FAR = 1450, LEFT = 1850, RIGHT = 2250, WHOLE = 2700, CHASE = 2700, STRING = 950;
/** A tube that has to try twice. */
const FLICKER: Keyframe[] = [[0, 0], [0.04, 0.8], [0.14, 0.12], [0.2, 0.9], [0.36, 0.3], [0.5, 0.3], [1, 1]].map(([offset, opacity]) => ({ offset, opacity }));

const COVER = 'position:absolute;inset:0;width:100%;height:100%;max-width:none;';

/** Puts the lights in an empty, dark box that fills the screen. */
export function lightStreet(box: HTMLElement, app = false): void {
  const still = streetStill(), win = window as LitWindow;
  if (!still || box.childElementCount) return;
  const { left, right, far, string } = LIGHTS[still.view], since = performance.now() - (win.__streetLights ??= performance.now());
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.style.background = NIGHT;
  const view = document.createElement('div');
  view.style.cssText = `position:absolute;top:0;left:50%;height:100%;aspect-ratio:${still.wide};transform:translateX(-50%)`;
  const add = (style: string) => {
    const image = Object.assign(new Image(), { alt: '', decoding: 'sync', fetchPriority: 'high' });
    image.style.cssText = COVER + style;
    view.append(image);
    return image;
  };
  const play = (part: HTMLElement, frames: Keyframe[], delay: number, duration: number, more: KeyframeAnimationOptions = {}) => { part.animate?.(frames, { delay: delay - since, duration, fill: 'both', ...more }); };
  const cut = (spots: Spot[]) => `clip-path:polygon(${spots.map(([x, y]) => `${(50 + x / still.wide * 100).toFixed(2)}% ${(y * 100).toFixed(1)}%`).join()});`;

  const dark = add(calm ? 'opacity:.45' : 'opacity:.17;filter:saturate(.4)');
  // The app keeps its own screen up until there is something to see here.
  if (app) dark.onload = () => win.ReactNativeWebView?.postMessage('arcade:lights');
  if (!calm) {
    const wide = still.view === 'wide', mask = (shape: string) => `-webkit-mask-image:${shape};mask-image:${shape};`;
    /** Light on the wet ground has no edge: it runs out towards the middle, or towards you. */
    const inward = (to: string) => mask(`linear-gradient(to ${to},#000 ${50 - (wide ? 26.2 : 7.2) / still.wide}%,transparent ${50 + (wide ? -8 : 5) / still.wide}%)`);
    const nearer = mask(`linear-gradient(#000 ${wide ? 64 : 45}%,transparent ${wide ? 88 : 68}%)`);
    const round = `radial-gradient(${wide ? `${20 / still.wide}% 60%` : `${15 / still.wide}% 45%`} at 50% ${wide ? 58 : 42}%,#000 62%,transparent)`;
    play(add(mask(round)), FLICKER, HALL, 600);
    for (const side of far) play(add(cut(side) + nearer), FLICKER, FAR, 600);
    play(add(cut(left) + inward('right')), FLICKER, LEFT, 600);
    play(add(cut(right) + inward('left')), FLICKER, RIGHT, 600);
    // The sky and the rest of the ground.
    play(add(''), [{ opacity: 0 }, { opacity: 1 }], WHOLE, 700);
    const middle = (string.count - 1) / 2;
    for (let i = 0; i < string.count; i++) {
      const x = (string.from + i) * string.gap, y = string.top - string.sag * (x / string.reach) ** 2, on = 100 + Math.abs(i - middle) / middle * STRING;
      const bulb = document.createElement('i');
      bulb.style.cssText = `position:absolute;left:${50 + x / still.wide * 100}%;top:${y * 100}%;height:${wide ? 7 : 4.2}%;aspect-ratio:1;translate:-50% -50%;background:radial-gradient(closest-side,#fff3d6 13%,rgb(255 205 135/.75) 19%,rgb(255 165 80/.28) 45%,transparent)`;
      play(bulb, [{ opacity: 0 }, { opacity: 1 }], on, 130);
      // While it takes longer, the light runs along the string.
      play(bulb, [{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }], CHASE + i * 65, 1100, { iterations: Infinity, fill: 'none', easing: 'ease-in-out' });
      view.append(bulb);
    }
  }
  for (const image of view.querySelectorAll('img')) image.src = still.src;
  box.append(view);
}

/** The street stands there, or nobody waits for it any more: next time the lights start again. */
export const lightsDone = () => { delete (window as LitWindow).__streetLights; };
