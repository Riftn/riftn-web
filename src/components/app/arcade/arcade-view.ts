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

const SPOT = 'riftn.arcade.spot';
/** The building this visitor stood at last. */
export const remembered = () => { try { return sessionStorage.getItem(SPOT); } catch { return null; } };
export const remember = (id: string) => { try { sessionStorage.setItem(SPOT, id); } catch { /* a private window starts at the top of the street */ } };

/** can3D without asking the graphics card, which takes too long before the first paint (src/boot/page-start.ts). */
export const likelyStreet = () => {
  const view = new URLSearchParams(window.location.search).get('view');
  return view === 'street' || (view !== 'list' && !prefersList() && 'WebGL2RenderingContext' in window);
};
export const NIGHT = '#070912';
/** The street before its lights go on: a picture of its first view, on an upright screen. The phone app has its own screen over it until then. */
export const streetStill = () => !('ReactNativeWebView' in window) && remembered() === null && window.matchMedia('(max-aspect-ratio: 17/20)').matches ? '/arcade/street-still.webp' : undefined;
export const STILL_STYLE = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.45';

/** The copy 640 px wide that lies beside a game's picture. */
export const smallArt = (art: string) => /^\/arcade\/[\w-]+\.(?:webp|jpg)$/.test(art) ? art.replace(/\.\w+$/, '.w640.webp') : undefined;

/** The portal behind you where you come in, as an index of the street: the games count from 0, -1 is the start. */
export const HOME = -2;

/** Done, or given up on for now: whatever is late still comes in afterwards. */
export const soon = (work: Promise<unknown>, ms: number) => Promise.race([work.catch(() => undefined), new Promise((done) => { setTimeout(done, ms); })]);
