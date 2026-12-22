import { useEffect, useLayoutEffect, useRef } from 'react';
import type { YearSlide } from './year';
import { WORLDS } from './year-scenes';
import { markBar, markDial, markPicture, markWord, monoReady, YearWorld, type Box } from './year-world';

/** Smaller than this, letters filled with letters stop being readable, and the page keeps its own text. */
const SMALLEST = 48;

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

/** Reads where the page put its big things and paints them for the engine, `t` seconds after it opened. */
function readMarks(root: HTMLElement, ready: () => void, t?: number) {
  const home = root.getBoundingClientRect();
  const draw: ((ctx: CanvasRenderingContext2D) => void)[] = [];
  let foot = 0;
  let bars = 0;
  let faces = 0;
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
      draw.push(ctx => markWord(ctx, text, box[0], box[1] + box[3] / 2, `${css.fontWeight} ${size}px ${css.fontFamily}`, 'left', css.letterSpacing, t));
    } else if (el.dataset.mark === 'bar') {
      const order = bars++;
      const lying = 'lying' in el.dataset;
      draw.push(ctx => markBar(ctx, box, 'peak' in el.dataset, order, lying ? undefined : t));
    } else if (el.dataset.mark === 'dial') {
      const hours = (el.dataset.hours ?? '').split(',').map(Number);
      draw.push(ctx => markDial(ctx, box[0] + box[2] / 2, box[1] + box[3] / 2, box[2] / 2, hours, Number(el.dataset.peak), t));
    } else if (el instanceof HTMLImageElement) {
      const img = picture(el.src, ready);
      el.toggleAttribute('data-lit', !!img);
      if (!img) return;
      const whole = box[2] >= home.width;
      const side = faces++ % 2 ? -1 : 1;
      if (whole) foot = box[1] + box[3];
      // Faces hang loose and sway; one as wide as the page breathes instead.
      const sway = t === undefined ? 0 : Math.sin(t * 1.1 + side);
      const grow = whole && t !== undefined ? 1.03 + 0.03 * Math.sin(t * 0.8) : 1;
      const at: Box = whole ? [box[0] - (box[2] * (grow - 1)) / 2, box[1], box[2] * grow, box[3]] : [box[0], box[1] + sway * box[3] * 0.012, box[2], box[3]];
      draw.push(ctx => markPicture(ctx, img, at, whole ? 0 : side * (Number(el.dataset.tilt ?? 0) + sway * 0.012)));
    }
  });
  return { foot, paint: (ctx: CanvasRenderingContext2D) => draw.forEach(d => d(ctx)) };
}

/** The spot of a scene that belongs to something on the page, and how far down that thing it goes. */
const HELD: Partial<Record<YearSlide['type'], [x: number, y: number, down: number]>> = {
  clock: [0, 0.17, 0.5], people: [0, 0.1, 0.5], stayed: [0, 0.19, 0.5], friends: [0, 0.1, 0.5], badge: [0, -0.16, 0.92], kind: [0, 0.12, 0.5], card: [0, 0.16, 0.5],
};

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
    let settled = false;
    let lean = [0, 0];
    let frame = 0;
    let last = 0;
    let finger: [number, number] | null = null;
    let tap: [number, number, number] | null = null;
    let gone = false;

    /** The still page: everything where it ends up. */
    const again = () => {
      if (gone || !still) return;
      world.mark(readMarks(root, again));
      world.draw(0.3);
    };
    const measure = () => {
      const home = root.getBoundingClientRect();
      const { width, height } = home;
      if (gone || !width || !height) return;
      const wide = width >= 768 && width >= height;
      const k = Math.min(width, height * 0.62);
      const faces = page === 'likers' || page === 'friends' || page === 'people' || page === 'fan';
      world.setup(page, width, height, width >= 768 && height > 520 ? 6 : faces ? 4 : 4.6, Math.min(window.devicePixelRatio || 1, width >= 768 ? 2 : 3));
      again();
      const held = HELD[page];
      const thing = held && root.querySelector('[data-year-held]')?.getBoundingClientRect();
      world.hold = held && thing
        ? { spot: [held[0], held[1]], at: [(thing.left + thing.width / 2 - home.left - width / 2) / k, (height / 2 - (thing.top + thing.height * held[2] - home.top)) / k] }
        : { spot: [0, 0], at: [0, 0] };
      // Behind what is read the scene goes quiet; on a phone it is gone below the words too.
      world.quiet = [...root.querySelectorAll('[data-year-words], [data-year-totals], [data-year-first], [data-year-name], [data-year-pair], [data-year-counts], [data-year-tiles], [data-year-rows], [data-year-steps]')].map(el => {
        const r = el.getBoundingClientRect();
        return [r.left - home.left, r.top - home.top, r.width, r.height];
      });
      const last = root.querySelector('[data-sv-activity-body]')?.getBoundingClientRect().bottom ?? home.bottom;
      const floor = wide ? 0 : Math.max(0, (home.bottom - last) / height - 0.02);
      world.shade = [floor, floor + (wide ? 0.1 : 0.16), 1.1, 1.2];
      again();
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < FRAME - 4) return;
      last = now;
      const age = (now - began) / 1000;
      if (age > 0.6 && !settled) { settled = true; measure(); }
      world.mark(readMarks(root, again, age));
      const since = tap ? (now - tap[2]) / 900 : 1;
      // The camera flies in, then drifts, and leans after the mouse.
      const near = (1 - Math.min(1, age / 1.4)) ** 3;
      const want = finger ? [finger[0] / root.clientWidth - 0.5, 0.5 - finger[1] / root.clientHeight] : [Math.sin(age * 0.5) * 0.3, Math.cos(age * 0.37) * 0.25];
      lean = [lean[0] + (want[0] - lean[0]) * 0.08, lean[1] + (want[1] - lean[1]) * 0.08];
      const { spot, at } = world.hold;
      const fixed = page === 'clock' || page === 'stayed';
      if (!fixed) world.hold = { spot, at: [at[0] - lean[0] * 0.09, at[1] - lean[1] * 0.09] };
      world.draw(0.3 + now / EIGHT - near * 0.4, Math.min(1.15, age / 0.65), 1 + near * 1.6 + (fixed ? 0 : 0.05 * Math.sin(age * 0.6)), finger, since < 1 ? [tap![0], tap![1], Math.max(0.01, since)] : null);
      world.hold = { spot, at };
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
      settled = false;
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
