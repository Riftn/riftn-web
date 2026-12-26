import { isFeedScrolling, subscribeFeedScrollSettled } from '@/lib/feed-scroll-activity';
import { isBackgroundPaused, subscribeBackgroundPaused } from '@/lib/background-gate';
import { snowScene, tellSnow, type SnowMessage, type SnowMode } from './winter/snow-scene';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppTheme } from '@/contexts/ThemeContext';

/**
 * Gives a sky the full picture for the screen's shape, once that is there. Until
 * then, and offline, a wide screen keeps the light copy from the style sheet and
 * an upright one shows the small picker image.
 */
function paintSky(sky: HTMLElement): () => void {
  const wide = window.matchMedia('(min-aspect-ratio: 1/1)');
  let active = true;
  const paint = async () => {
    const landscape = wide.matches;
    const show = (src: string) => {
      if (active && wide.matches === landscape) sky.style.backgroundImage = `url("${src}")`;
    };
    sky.style.removeProperty('background-image');
    const full = new Image();
    full.src = `/brand-kit/bg/winter-${landscape ? 'landscape' : 'portrait'}.webp`;
    const ready = full.decode();
    ready.catch(() => {});
    if (!landscape && !full.complete) show((await import('@/assets/winter/preview.json')).default.uri);
    await ready;
    show(full.src);
  };
  const start = () => void paint().catch(() => {});
  start();
  wide.addEventListener('change', start);
  return () => {
    active = false;
    wide.removeEventListener('change', start);
  };
}

/** A sky of its own, for a scene that covers the page. */
export function WinterSky() {
  const sky = useRef<HTMLDivElement>(null);
  useEffect(() => paintSky(sky.current!), []);
  return <div ref={sky} data-winter-sky aria-hidden="true" />;
}

/** The page's sky stands in index.html, so it is there before the app is. */
function usePageSky(shown: boolean) {
  useLayoutEffect(() => {
    const sky = document.getElementById('winter-sky');
    if (!sky) return;
    sky.hidden = !shown;
    if (shown) return paintSky(sky);
  }, [shown]);
}

export function WinterSnow() {
  const { theme } = useAppTheme();
  const { pathname } = useLocation();
  const shown = theme === 'winter' && pathname !== '/feedbuilder' && !/^\/arcade\/santa-dash\/?$/i.test(pathname);
  usePageSky(shown);
  return shown ? <WinterScene pathname={pathname} /> : null;
}

/**
 * Chrome and its relatives draw the snow in a worker. In the page every snow
 * frame made the browser go through the whole page's work as well: a fifth of a
 * slow phone, all the time, that taps then had to wait for.
 */
const besideThePage = () =>
  typeof Worker === 'function' && 'userAgentData' in navigator && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;

/** Starts the snow on this canvas and returns the way to talk to it. */
function startSnow(canvas: HTMLCanvasElement, inWorker: boolean, onFailure: () => void) {
  if (!inWorker) {
    const scene = snowScene(canvas);
    return scene && { tell: (message: SnowMessage) => tellSnow(scene, message), end: () => scene.mode('stop') };
  }
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL('./winter/snow.worker.ts', import.meta.url), { type: 'module' });
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ type: 'canvas', canvas: offscreen } satisfies SnowMessage, [offscreen]);
  } catch {
    worker?.terminate();
    onFailure();
    return null;
  }
  const running = worker;
  running.onerror = onFailure;
  return { tell: (message: SnowMessage) => running.postMessage(message), end: () => running.terminate() };
}

function WinterScene({ pathname }: { pathname: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snow = useRef<ReturnType<typeof startSnow>>(null);
  const [inWorker, setInWorker] = useState(besideThePage);
  const isFirstNav = useRef(true);
  useEffect(() => {
    if (isFirstNav.current) isFirstNav.current = false;
    else snow.current?.tell({ type: 'blow' });
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scene = startSnow(canvas, inWorker, () => setInWorker(false));
    if (!scene) return;
    snow.current = scene;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let mode: SnowMode = 'stop';
    let at: { x: number; y: number } | undefined;
    const point = (next?: { x: number; y: number }) => {
      at = next;
      if (mode === 'fall') scene.tell({ type: 'pointer', at });
    };
    const onPointerMove = (e: PointerEvent) => point({ x: e.clientX, y: e.clientY });
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) point({ x: t.clientX, y: t.clientY });
    };
    const onPointerLeave = () => point();
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('touchend', onPointerLeave);
    window.addEventListener('touchcancel', onPointerLeave);
    window.addEventListener('pointercancel', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);

    let width = 0;
    let height = 0;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      scene.tell({ type: 'size', width, height, dpr: Math.min(window.devicePixelRatio || 1, 1.5) });
    };

    // Also repaint once on resize or a live change to Reduce Motion.
    // The first paint draws one still frame; falling starts once the page has
    // loaded and gone idle, so the snow never competes with the first content.
    let started = false;
    const sync = () => {
      mode = document.hidden || isFeedScrolling() ? 'stop' : !started || reduced.matches || isBackgroundPaused() ? 'still' : 'fall';
      scene.tell({ type: 'mode', mode });
      if (mode === 'fall' && at) scene.tell({ type: 'pointer', at });
    };
    let idleHandle = 0;
    const begin = () => {
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      const go = () => { started = true; sync(); };
      idleHandle = idle ? idle(go, { timeout: 2500 }) : window.setTimeout(go, 1200);
    };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    // Mobile browser chrome can resize the viewport throughout a swipe.
    // Keep the last frame intact until the viewport has settled.
    const onResize = () => {
      if (isFeedScrolling() || (width === window.innerWidth && height === window.innerHeight)) return;
      resize();
      sync();
    };
    const stopWatching = subscribeFeedScrollSettled(() => {
      if (width !== window.innerWidth || height !== window.innerHeight) resize();
      sync();
    }, sync);
    onResize();
    const unsubscribe = subscribeBackgroundPaused(sync);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('load', begin);
      const cancelIdle = (window as Window & { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback;
      if (cancelIdle) cancelIdle(idleHandle); else window.clearTimeout(idleHandle);
      unsubscribe();
      stopWatching();
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('touchend', onPointerLeave);
      window.removeEventListener('touchcancel', onPointerLeave);
      window.removeEventListener('pointercancel', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      scene.end();
      snow.current = null;
    };
  }, [inWorker]);

  return <canvas key={inWorker ? 'worker' : 'page'} ref={canvasRef} data-winter-snow aria-hidden="true" className="fixed inset-0 pointer-events-none" />;
}
