import { probeGpu } from '@/lib/game-gpu';

const LIST = 'riftn.arcade.list';

/** Whether this visitor chose the plain list last time. */
export const prefersList = () => { try { return localStorage.getItem(LIST) === '1'; } catch { return false; } };
export const preferList = (list: boolean) => {
  try { if (list) localStorage.setItem(LIST, '1'); else localStorage.removeItem(LIST); } catch { /* a private window forgets it */ }
};

/** The street needs a real graphics card behind WebGL 2: drawn by the processor it crawls. */
let able: boolean | undefined;
export const can3D = () => {
  if (new URLSearchParams(window.location.search).get('view') === 'street') return true;
  if (able === undefined) { const gpu = probeGpu(); able = gpu.webgl2 && !gpu.software; }
  return able;
};

const MOVING = 'riftn.arcade.motion';
/**
 * Whether the street moves for somebody whose device asks for less motion. Many Windows computers have animations
 * switched off for speed, and there the doors are half the fun, so it moves until they stop it. A phone stays still until asked.
 */
export const wantsMotion = () => {
  try { const chosen = localStorage.getItem(MOVING); if (chosen) return chosen === '1'; } catch { /* a private window has no choice to remember */ }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
};
export const chooseMotion = (on: boolean) => { try { localStorage.setItem(MOVING, on ? '1' : '0'); } catch { /* a private window forgets it */ } };

/** can3D without asking the graphics card, which takes too long before the first paint (src/boot/page-start.ts). */
export const likelyStreet = () => {
  const view = new URLSearchParams(window.location.search).get('view');
  return view === 'street' || (view !== 'list' && !prefersList() && 'WebGL2RenderingContext' in window);
};
export const NIGHT = '#070912';
export interface Still { src: string; view: 'wide' | 'tall'; /** Its width for a height of 1. */ wide: number }
/** The entrance as a picture, for the view this screen gets. None where the street ends without its square. */
export const streetStill = (): Still | undefined => {
  if (new URLSearchParams(window.location.search).get('without')?.split(',').includes('square')) return undefined;
  return window.matchMedia('(max-aspect-ratio: 17/20)').matches ? { src: '/arcade/street-tall.webp', view: 'tall', wide: 0.85 } : { src: '/arcade/street-wide.webp', view: 'wide', wide: 2.4 };
};

/** The copy 640 px wide that lies beside a game's picture. */
export const smallArt = (art: string) => /^\/arcade\/[\w-]+\.(?:webp|jpg)$/.test(art) ? art.replace(/\.\w+$/, '.w640.webp') : undefined;

/** The portal behind you where you come in, as an index of the street: the games count from 0, -1 is the start. */
export const HOME = -2;

/** Done, or given up on for now: whatever is late still comes in afterwards. */
export const soon = (work: Promise<unknown>, ms: number) => Promise.race([work.catch(() => undefined), new Promise((done) => { setTimeout(done, ms); })]);
