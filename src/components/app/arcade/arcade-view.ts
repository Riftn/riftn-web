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
