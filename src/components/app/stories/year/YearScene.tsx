import { useEffect, useLayoutEffect, useRef } from 'react';
import type { YearSlide } from './year';
import { WORLDS } from './year-scenes';
import { markBar, markDial, markPicture, markWord, monoReady, YearWorld, type Box, type Paint } from './year-world';
import { yearTurn } from './year-turn';

/** Smaller than this, letters filled with letters stop being readable, and the page keeps its own text. */
const SMALLEST = 48;

type Picture = HTMLImageElement & { lit?: boolean };
const pictures = new Map<string, Picture>();
/** A picture the engine may read. One that may not be read stays on the page as an ordinary photo. */
function picture(src: string): Picture | null {
  let img = pictures.get(src);
  if (!img) {
    img = new Image() as Picture;
    img.crossOrigin = 'anonymous';
    pictures.set(src, img);
    img.src = src;
  }
  if (img.complete && img.naturalWidth) img.lit = true;
  return img.lit ? img : null;
}

/** Reads where the page put its big things and paints them for the engine, `t` seconds after it opened. */
function readMarks(root: HTMLElement, body: HTMLElement, t: number) {
  const home = root.getBoundingClientRect();
  const draw: Paint[] = [];
  let foot = 0;
  let bars = 0;
  let faces = 0;
  body.querySelectorAll<HTMLElement>('[data-mark]').forEach(el => {
    const r = el.getBoundingClientRect();
    const box: Box = [r.left - home.left, r.top - home.top, r.width, r.height];
    if (!r.width || !r.height) return;
    if (el.dataset.mark === 'word') {
      const css = getComputedStyle(el);
      const size = parseFloat(css.fontSize);
      el.toggleAttribute('data-plain', size < SMALLEST);
      if (size < SMALLEST) return;
      const text = el.textContent ?? '';
      draw.push(ctx => markWord(ctx, text, box[0], box[1] + box[3] / 2, `${css.fontWeight} ${size}px ${css.fontFamily}`, 'left', css.letterSpacing, t - Number(el.dataset.wait ?? 0)));
    } else if (el.dataset.mark === 'bar') {
      const order = bars++;
      const lying = 'lying' in el.dataset;
      draw.push(ctx => markBar(ctx, box, 'peak' in el.dataset, order, lying ? undefined : t));
    } else if (el.dataset.mark === 'dial') {
      const hours = (el.dataset.hours ?? '').split(',').map(Number);
      draw.push(ctx => markDial(ctx, box[0] + box[2] / 2, box[1] + box[3] / 2, box[2] / 2, hours, Number(el.dataset.peak), t));
    } else if (el instanceof HTMLImageElement) {
      const img = picture(el.src);
      el.toggleAttribute('data-lit', !!img);
      if (!img) return;
      const whole = box[2] >= home.width;
      const side = faces++ % 2 ? -1 : 1;
      if (whole) foot = box[1] + box[3];
      // Faces hang loose and sway; one as wide as the page breathes instead.
      const sway = Math.sin(t * 1.1 + side);
      const grow = whole ? 1.03 + 0.03 * Math.sin(t * 0.8) : 1;
      const at: Box = whole ? [box[0] - (box[2] * (grow - 1)) / 2, box[1], box[2] * grow, box[3]] : [box[0], box[1] + sway * box[3] * 0.012, box[2], box[3]];
      draw.push((ctx, rough) => markPicture(ctx, rough ? null : img, at, whole ? 0 : side * (Number(el.dataset.tilt ?? 0) + sway * 0.012)));
    }
  });
  const paint: Paint = (ctx, rough) => draw.forEach(d => d(ctx, rough));
  return { foot, paint };
}

/** The spot of a scene that belongs to something on the page, and how far down that thing it goes. */
const HELD: Partial<Record<YearSlide['type'], [x: number, y: number, down: number]>> = {
  clock: [0, 0.17, 0.5], people: [0, 0.1, 0.5], stayed: [0, 0.19, 0.5], friends: [0, 0.1, 0.5], badge: [0, -0.16, 0.92], kind: [0, 0.12, 0.5], card: [0, 0.16, 0.5],
};

const FRAME = 1000 / 30;
const EIGHT = 8000;
/** A turn nobody holds, in seconds. */
const TURN = 1.3;
const ORDER = Object.keys(WORLDS);
/** Long enough for everything on a page to have come to rest. */
const RESTED = 5;
/** A picture that takes longer than this, in milliseconds, is late for the next. */
const LATE = 45;
/** How many dots a phone may draw per point of its screen. Fewer once it turns out to be too slow, for as long as the app is open. */
let dots = 3;
const between = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));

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
    // The year always moves, like a video someone chose to open. Who asked for less motion is
    // spared only the camera: no flying in, no leaning after the mouse.
    const steady = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let page = first.current;
    let began = performance.now();
    let settled = false;
    let lean = [0, 0];
    let frame = 0;
    let last = 0;
    let finger: [number, number] | null = null;
    let tap: [number, number, number] | null = null;
    let gone = false;
    /** What the page says. The one before it stays, fading, while the page turns. */
    const words = () => root.querySelector<HTMLElement>(':scope > [data-sv-activity-body]');
    let body = words();
    let ghost: HTMLElement | null = null;
    let turn: { p: number; way: 1 | -1; y: number; from: YearSlide['type'] } | null = null;
    let rested = 0;
    let odd = false;
    let ghostly = 0;
    let late = 0;
    const others = Object.keys(WORLDS) as YearSlide['type'][];
    let asking = true;
    const lay = (old: number, fresh: number, way = 1) => {
      if (ghost) Object.assign(ghost.style, { opacity: String(old), transform: `translateX(${-way * (1 - old) * 28}px)` });
      // Never moved: what is marked on it is measured where it stands.
      if (body) body.style.opacity = fresh === 1 ? '' : String(fresh);
      root.closest('[data-sv-page]')?.toggleAttribute('data-year-turning', !!turn && old + fresh < 1);
    };
    const dropGhost = () => { window.clearTimeout(ghostly); ghost?.remove(); ghost = null; };

    const measure = () => {
      const home = root.getBoundingClientRect();
      const { width, height } = home;
      if (gone || !width || !height) return;
      const wide = width >= 768 && width >= height;
      const k = Math.min(width, height * 0.62);
      world.setup(page, width, height, width >= 768 && height > 520 ? 6 : 4.3, Math.min(window.devicePixelRatio || 1, width >= 768 ? 2 : 3, dots));
      const held = HELD[page];
      const thing = held && body?.querySelector('[data-year-held]')?.getBoundingClientRect();
      world.hold = held && thing
        ? { spot: [held[0], held[1]], at: [(thing.left + thing.width / 2 - home.left - width / 2) / k, (height / 2 - (thing.top + thing.height * held[2] - home.top)) / k] }
        : { spot: [0, 0], at: [0, 0] };
      // Behind what is read the scene goes quiet; on a phone it is gone below the words too.
      world.quiet = [...(body ?? root).querySelectorAll('[data-year-words], [data-year-totals], [data-year-first], [data-year-name], [data-year-pair], [data-year-counts], [data-year-tiles], [data-year-rows], [data-year-steps]')].map(el => {
        const r = el.getBoundingClientRect();
        return [r.left - home.left, r.top - home.top, r.width, r.height];
      });
      const last = body?.getBoundingClientRect().bottom ?? home.bottom;
      const floor = wide ? 0 : Math.max(0, (home.bottom - last) / height - 0.02);
      world.shade = [floor, floor + (wide ? 0.1 : 0.16), 1.1, 1.2];
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (yearTurn.asleep) return;
      const { busy } = world;
      if (busy || now - last < (turn ? FRAME / 2 : FRAME) - 4) return;
      if (!turn && asking) asking = world.check() || others.length > 0;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const age = (now - began) / 1000;
      if (age > 0.6 && !settled) { settled = true; measure(); body?.querySelectorAll('img').forEach(img => picture(img.src)); }
      if (turn) {
        const { pull, undo } = yearTurn;
        if (pull !== null) {
          turn.p += (Math.min(pull, 0.96) - turn.p) * Math.min(1, dt * 16);
          if (finger) turn.y += (finger[1] - turn.y) * Math.min(1, dt * 8);
        } else turn.p += undo ? -dt / 0.55 : dt / TURN;
        lay(1 - between(turn.p, 0.02, 0.3), between(turn.p, 0.62, 0.95), turn.way);
        if (turn.p <= 0 && undo) {
          yearTurn.undo = null;
          turn.p = 0;
          undo();
        } else if (turn.p >= 1) {
          turn = null;
          world.arrive();
          dropGhost();
          lay(0, 1);
        }
      }
      if (!turn) late = world.took > LATE ? late + 1 : 0;
      if (late > 8 && dots > 1.5) {
        dots = Math.min(dots, window.devicePixelRatio || 1) > 2 ? 2 : 1.5;
        late = world.took = 0;
        measure();
      }
      // Half as often while pages turn, when only what has landed shows.
      odd = !odd;
      if (body && (!turn || odd)) world.mark(readMarks(root, body, age + rested));
      const since = tap ? (now - tap[2]) / 900 : 1;
      // The camera flies in, then drifts, and leans after the mouse.
      const near = steady ? 0 : turn ? (1 - turn.p) ** 2 * 0.5 : rested ? 0 : (1 - Math.min(1, age / 1.4)) ** 3;
      const want = finger && !steady ? [finger[0] / root.clientWidth - 0.5, 0.5 - finger[1] / root.clientHeight] : [Math.sin(age * 0.5) * 0.3, Math.cos(age * 0.37) * 0.25];
      lean = [lean[0] + (want[0] - lean[0]) * 0.08, lean[1] + (want[1] - lean[1]) * 0.08];
      const { spot, at } = world.hold;
      const fixed = page === 'clock' || page === 'stayed';
      if (!fixed) world.hold = { spot, at: [at[0] - lean[0] * 0.09, at[1] - lean[1] * 0.09] };
      world.draw(0.3 + now / EIGHT - near * 0.4, rested ? 1.15 : Math.min(1.15, age / 0.65), 1 + near * 1.6 + (fixed ? 0 : 0.05 * Math.sin(age * 0.6)), finger, since < 1 ? [tap![0], tap![1], Math.max(0.01, since)] : null,
        turn && { ...turn, zoom: steady ? 1 : 1 - 0.45 * turn.p ** 2 });
      world.follow();
      world.hold = { spot, at };
    };
    const point = (e: PointerEvent) => {
      const r = root.getBoundingClientRect();
      if (e.pointerType === 'mouse' || e.type === 'pointerdown') finger = [e.clientX - r.left, e.clientY - r.top];
      if (e.type === 'pointerdown') tap = [e.clientX - r.left, e.clientY - r.top, performance.now()];
    };
    const lift = (e: PointerEvent) => { if (e.pointerType !== 'mouse') finger = null; };
    /** Out of memory, or a scene this device cannot draw: the page goes back to its plain words. */
    const plain = () => { turn = null; dropGhost(); lay(0, 1); yearTurn.live = false; delete root.dataset.live; cancelAnimationFrame(frame); world.canvas.remove(); };

    show.current = next => {
      if (gone) return;
      const old = page;
      const said = body;
      const back = !!turn && turn.p === 0 && next === turn.from;
      page = next;
      body = words();
      began = performance.now();
      settled = false;
      try {
        if (old !== next && said && body !== said) {
          rested = RESTED;
          if (back) {
            // Let go halfway and it sprang back: the page is as it was, words and all.
            turn = null;
            world.arrive();
            measure();
            lay(1, 0);
            ghostly = window.setTimeout(() => { dropGhost(); lay(0, 1); }, 1500);
            return;
          }
          dropGhost();
          ghost = document.createElement('div');
          ghost.dataset.yearGhost = '';
          ghost.dataset.yearPage = old;
          ghost.style.setProperty('--year', WORLDS[old].tones[1]);
          said.removeAttribute('style');
          ghost.append(said);
          box.append(ghost);
          // Photos that sat on the page as they are go up in characters with the rest.
          const home = root.getBoundingClientRect();
          ghost.querySelectorAll<HTMLImageElement>('img:not([data-lit])').forEach(el => {
            const r = el.getBoundingClientRect();
            const img = r.width > 30 && picture(el.src);
            if (!img) return;
            world.also((ctx, rough) => markPicture(ctx, rough ? null : img, [r.left - home.left, r.top - home.top, r.width, r.height], 0, 0));
            el.style.visibility = 'hidden';
          });
          world.leave();
          turn = { p: 0, way: yearTurn.way ?? (ORDER.indexOf(next) < ORDER.indexOf(old) ? -1 : 1), y: finger?.[1] ?? tap?.[1] ?? root.clientHeight / 2, from: old };
          yearTurn.way = null;
          measure();
          if (body) world.mark(readMarks(root, body, rested));
          world.aim(turn.way);
          lay(1, 0, turn.way);
          // The tap is answered first. Its frame doesn't wait for two worlds to be drawn.
          last = performance.now();
          return;
        }
        measure();
      } catch {
        plain();
      }
    };
    root.dataset.live = 'true';
    yearTurn.live = true;
    box.append(world.canvas);
    show.current(page);
    const size = new ResizeObserver(() => { try { measure(); } catch { plain(); } });
    size.observe(root);
    void monoReady().then(() => { if (!gone) world.sheet(); });
    // The other scenes get ready one by one while the first page is being read.
    const warm = window.setInterval(() => {
      const next = others.shift();
      if (next) world.warm(next);
      else window.clearInterval(warm);
    }, 250);
    frame = requestAnimationFrame(step);
    window.addEventListener('pointermove', point, { passive: true });
    window.addEventListener('pointerdown', point, { passive: true });
    window.addEventListener('pointerup', lift, { passive: true });
    window.addEventListener('pointercancel', lift, { passive: true });
    world.canvas.addEventListener('webglcontextlost', plain);
    return () => {
      gone = true;
      Object.assign(yearTurn, { pull: null, undo: null, way: null });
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
