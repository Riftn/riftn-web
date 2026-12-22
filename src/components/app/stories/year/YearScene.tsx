import { useEffect, useLayoutEffect, useRef } from 'react';
import type { YearSlide } from './year';
import { WORLDS } from './year-scenes';
import { markBox, markDial, markPicture, markWord, monoReady, YearWorld, type Box } from './year-world';

/** Smaller than this, letters made of letters stop being readable, and the page keeps its own text. */
const SMALLEST = 72;

type Picture = HTMLImageElement & { lit?: boolean };
const pictures = new Map<string, Picture>();
/** A picture the engine may read. One that may not be read stays on the page as an ordinary photo. */
function picture(src: string, ready: () => void): Picture | null {
  let img = pictures.get(src);
  if (!img) {
    img = new Image() as Picture;
    img.crossOrigin = 'anonymous';
    pictures.set(src, img);
    img.src = src;
  }
  if (!img.lit) img.addEventListener('load', () => { img!.lit = true; ready(); }, { once: true });
  if (img.complete && img.naturalWidth) img.lit = true;
  return img.lit ? img : null;
}

/** Reads where the page put its big things and paints them for the engine. */
function readMarks(root: HTMLElement, ready: () => void) {
  const home = root.getBoundingClientRect();
  const pics: Box[] = [];
  const draw: ((ctx: CanvasRenderingContext2D) => void)[] = [];
  root.querySelectorAll<HTMLElement>('[data-mark]').forEach(el => {
    const r = el.getBoundingClientRect();
    const box: Box = [r.left - home.left, r.top - home.top, r.width, r.height];
    if (!r.width || !r.height) return;
    if (el.dataset.mark === 'word') {
      const css = getComputedStyle(el);
      const size = parseFloat(css.fontSize);
      el.toggleAttribute('data-plain', size < SMALLEST);
      if (size < SMALLEST) return;
      const text = el.textContent ?? '';
      draw.push(ctx => markWord(ctx, text, box[0], box[1] + box[3] / 2, `${css.fontWeight} ${size}px ${css.fontFamily}`, 'left', css.letterSpacing));
    } else if (el.dataset.mark === 'bar') {
      draw.push(ctx => markBox(ctx, box, 'peak' in el.dataset));
    } else if (el.dataset.mark === 'dial') {
      const hours = (el.dataset.hours ?? '').split(',').map(Number);
      draw.push(ctx => markDial(ctx, box[0] + box[2] / 2, box[1] + box[3] / 2, box[2] / 2, hours, Number(el.dataset.peak)));
    } else if (el instanceof HTMLImageElement) {
      const img = picture(el.src, ready);
      el.toggleAttribute('data-lit', !!img);
      if (!img) return;
      pics.push(box);
      draw.push(ctx => markPicture(ctx, img, box, el.dataset.mark === 'whole'));
    }
  });
  return { pics, paint: (ctx: CanvasRenderingContext2D) => draw.forEach(d => d(ctx)) };
}

/** In a wide window some scenes step aside for what stands at the right, or for the big word at the left. */
const ASIDE: Partial<Record<YearSlide['type'], number>> = { people: -0.42, friends: -0.5, card: -0.36, kind: 0.4 };

const FRAME = 1000 / 30;
const EIGHT = 8000;

/** The living background of a page, and everything big on it, in characters. */
export function YearScene({ type }: { type: YearSlide['type'] }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = host.current?.closest<HTMLElement>('[data-sv-page]');
    page?.style.setProperty('--year', WORLDS[type].tones[1]);
    return () => { page?.style.removeProperty('--year'); };
  }, [type]);

  const show = useRef<((type: YearSlide['type']) => void) | null>(null);
  const first = useRef(type);

  // One engine for the whole year: pages change, it stays.
  useEffect(() => {
    const box = host.current;
    const root = box?.closest<HTMLElement>('[data-year-page]');
    const world = box && root ? YearWorld.make() : null;
    if (!box || !root || !world) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let page = first.current;
    let began = performance.now();
    let settled = 0;
    let frame = 0;
    let last = 0;
    let finger: [number, number] | null = null;
    let tap: [number, number, number] | null = null;
    let gone = false;

    const once = () => {
      if (gone) return;
      world.mark(readMarks(root, again));
      world.draw(0.3);
    };
    const again = () => { settled = performance.now() + 200; if (still) once(); };
    const measure = () => {
      const { width, height } = root.getBoundingClientRect();
      if (gone || !width || !height) return;
      const wide = width >= 768 && width >= height;
      const titled = page === 'likers' || page === 'friends' || page === 'people';
      const faces = titled || page === 'fan';
      // The scene is gone where the words begin. A fire keeps burning a little lower.
      const words = root.querySelector(wide ? '[data-year-words]' : titled ? '[data-year-first]' : '[data-year-words], [data-year-card-who]')?.getBoundingClientRect().top;
      const floor = page === 'streak' ? 0.14 : words === undefined ? 0.11 : Math.min(0.6, 1 - (words - root.getBoundingClientRect().top) / height - (wide ? 0.06 : 0.02));
      world.shade = [floor, floor + 0.2, titled && !wide ? 0.78 : 1.1, titled && !wide ? 0.86 : 1.2];
      world.aside = [(wide && ASIDE[page]) || 0, page === 'badge' && !wide ? 0.18 : 0];
      world.setup(page, width, height, width >= 768 && height > 520 ? 6 : faces ? 4 : 4.6, Math.min(window.devicePixelRatio || 1, width >= 768 ? 2 : 3));
      again();
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < FRAME - 4) return;
      last = now;
      // Numbers count up and bars grow for a moment; after that nothing on the page moves.
      if (now < settled || now - began < 1800) world.mark(readMarks(root, again));
      const since = tap ? (now - tap[2]) / 900 : 1;
      world.draw(0.3 + now / EIGHT, Math.min(1.15, (now - began) / 650), finger, since < 1 ? [tap![0], tap![1], Math.max(0.01, since)] : null);
    };
    const point = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      if (e.pointerType === 'mouse' || e.type === 'pointerdown') finger = [e.clientX - r.left, e.clientY - r.top];
      if (e.type === 'pointerdown') tap = [e.clientX - r.left, e.clientY - r.top, performance.now()];
    };
    const lift = (e: PointerEvent) => { if (e.pointerType !== 'mouse') finger = null; };
    /** Out of memory, or a scene this device cannot draw: the page goes back to its plain words. */
    const plain = () => { delete root.dataset.live; cancelAnimationFrame(frame); world.canvas.remove(); };

    show.current = next => {
      if (gone) return;
      page = next;
      began = performance.now();
      try {
        measure();
      } catch {
        plain();
      }
    };
    root.dataset.live = 'true';
    box.append(world.canvas);
    show.current(page);
    const size = new ResizeObserver(() => { try { measure(); } catch { plain(); } });
    size.observe(root);
    void monoReady().then(() => { if (!gone) { world.sheet(); again(); } });
    // The other scenes get ready one by one while the first page is being read.
    const others = Object.keys(WORLDS) as YearSlide['type'][];
    const warm = window.setInterval(() => {
      const next = others.shift();
      if (next) world.warm(next);
      else window.clearInterval(warm);
    }, 250);
    if (!still) {
      frame = requestAnimationFrame(step);
      window.addEventListener('pointermove', point, { passive: true });
      window.addEventListener('pointerdown', point, { passive: true });
      window.addEventListener('pointerup', lift, { passive: true });
      window.addEventListener('pointercancel', lift, { passive: true });
    }
    world.canvas.addEventListener('webglcontextlost', plain);
    return () => {
      gone = true;
      show.current = null;
      window.clearInterval(warm);
      size.disconnect();
      world.canvas.removeEventListener('webglcontextlost', plain);
      window.removeEventListener('pointermove', point);
      window.removeEventListener('pointerdown', point);
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
      plain();
      world.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    first.current = type;
    show.current?.(type);
  }, [type]);

  return <div ref={host} data-year-scene aria-hidden />;
}
