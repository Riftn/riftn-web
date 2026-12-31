/**
 * New Year fireworks behind every page, and the logo's lift-off now and then.
 *
 * The sky is one canvas under the page (first child of #app-root). new-year.css
 * makes the plain page fills see-through so it shows; bars, panels and cards
 * keep theirs. Any `data-riftn-logo` picture on screen takes part: it is hidden
 * for the few seconds a canvas draws it moving, then shown again.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isBackgroundPaused } from '@/lib/background-gate';
import { lessMotion } from '@/lib/new-year';
import { isNewYearNight } from '@/lib/new-year-sunrise';
import { DEHUB_MARK_PATH } from '../halloween/dehub-mark-path';
import { WORDMARK_PARTS, WORDMARK_ROCKET } from './new-year-artwork';
import { drawLogo, drawSky, lookFor, LOGO_SECONDS, type LogoArt } from './fireworks';
import { useMotionOffer } from './motion-offer';
import './new-year.css';

const FRAME_MS = 1000 / 30;
/** Seconds between rockets. The night is from midnight to sunrise on 1 January. */
const GAP = { phone: 1.4, wide: 0.95 };
const NIGHT_GAP = { phone: 0.5, wide: 0.4 };
/** A full sky that takes longer than this to draw goes back to the usual one. */
const SLOW_MS = 9;
const FIRST_LOGO_MS = 2500;
const LOGO_EVERY_MS = 24_000;
/** Where the top bars end: bursts stay whole below them. */
const BARS = { phone: 100, wide: 60, immersive: 116 };
/** Room around the logo for its sparks. */
const PAD = 56;
/** Pages filled edge to edge by video or a game: nobody would see the sky. */
const COVERED = /^\/(?:app\/)?(?:shorts|arcade|live|square|stream|stage)(?:\/|$)/;

function sizeCanvas(canvas: HTMLCanvasElement, w: number, h: number, dpr: number) {
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

function makeArt(paths: string[], rocket: number, box?: LogoArt['box']): LogoArt {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
  document.body.append(svg);
  const boxes = paths.map((d) => {
    const path = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement;
    path.setAttribute('d', d);
    svg.append(path);
    const b = path.getBBox();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  svg.remove();
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    parts: paths.map((d) => new Path2D(d)),
    rocket,
    rocketBox: boxes[rocket],
    box: box ?? { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y },
  };
}

let art: { mark: LogoArt; word: LogoArt } | undefined;
const logoArt = () => (art ??= {
  // Left arm, right arm, bar.
  mark: makeArt(DEHUB_MARK_PATH.split(/(?=M)/), 2),
  word: makeArt(WORDMARK_PARTS, WORDMARK_ROCKET, { x: 0, y: 0, w: 720, h: 213 }),
});

/** Where the artwork sits inside each logo picture, in the picture's own pixels. */
const PICTURES = {
  word: { w: 720, h: 213, art: { x: 0, y: 0, w: 720, h: 213 } },
  mark: { w: 192, h: 164, art: { x: 50, y: 23, w: 91, h: 119 } },
  'mark-tight': { w: 123, h: 160, art: { x: 0, y: 0, w: 123, h: 160 } },
} as const;

/** The logo on screen now, or null when none is or something covers it. */
function visibleLogo(): HTMLElement | null {
  // A first visit blurs everything around the welcome panel, the logo too.
  if ((document.documentElement.dataset.feedLoading ?? 'off') !== 'off') return null;
  for (const el of document.querySelectorAll<HTMLElement>('[data-riftn-logo]')) {
    const box = el.getBoundingClientRect();
    if (!box.width || box.bottom < 0 || box.top > window.innerHeight) continue;
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const host = el.closest('button, a') ?? el;
    if (top && host.contains(top)) return el;
  }
  return null;
}

export default function NewYearShow() {
  const sky = useRef<HTMLCanvasElement>(null);
  const { theme, themeChoice } = useAppTheme();
  const covered = COVERED.test(useLocation().pathname);
  const light = themeChoice.endsWith('light');
  // The Scroller theme's player hides the sky.
  useMotionOffer(!covered && !themeChoice.startsWith('scroller'));

  useEffect(() => {
    document.documentElement.setAttribute('data-new-year', '');
    return () => document.documentElement.removeAttribute('data-new-year');
  }, []);

  useEffect(() => {
    const canvas = sky.current;
    if (!canvas || covered) return;
    const look = lookFor(themeChoice, theme, light);
    let g: CanvasRenderingContext2D | null = null;
    let w = 0;
    let h = 0;
    let top = 0;
    let t = 0;
    let last = 0;
    let raf = 0;
    let cost = 0;
    let slow = false;
    const paint = () => {
      if (!g) return;
      g.clearRect(0, 0, w, h);
      const night = !slow && isNewYearNight();
      const began = performance.now();
      drawSky(g, w, h, t, look, (night ? NIGHT_GAP : GAP)[w >= 1024 ? 'wide' : 'phone'], top);
      // Capped, so it takes a run of slow frames and not one hiccup.
      cost += (Math.min(30, performance.now() - began) - cost) * 0.02;
      if (night && cost > SLOW_MS) slow = true;
    };
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      top = (w < 1024 ? BARS.phone : theme === 'immersive' ? BARS.immersive : BARS.wide) + (parseFloat(getComputedStyle(canvas).getPropertyValue('--notch')) || 0);
      g = sizeCanvas(canvas, w, h, Math.min(window.devicePixelRatio || 1, 1.5));
      // With motion off the sky holds one quiet picture.
      if (lessMotion()) t = 6;
      paint();
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS - 2) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (lessMotion() || isBackgroundPaused()) return;
      t += dt;
      paint();
    };
    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [covered, light, theme, themeChoice]);

  useEffect(() => {
    const look = lookFor(themeChoice, theme, light);
    let raf = 0;
    let timer = 0;
    let stop = () => {};
    const play = () => {
      // Held still, look again soon: the motion can be switched on at any moment.
      timer = window.setTimeout(play, lessMotion() ? 1000 : LOGO_EVERY_MS);
      const logo = document.hidden || lessMotion() ? null : visibleLogo();
      if (!logo) return;
      const picture = PICTURES[logo.dataset.riftnLogo as keyof typeof PICTURES] ?? PICTURES.mark;
      const shape = logoArt()[picture === PICTURES.word ? 'word' : 'mark'];
      const first = logo.getBoundingClientRect();
      const canvas = document.createElement('canvas');
      canvas.setAttribute('data-new-year-logo', '');
      canvas.setAttribute('aria-hidden', 'true');
      const w = first.width + PAD * 2;
      const h = first.height + PAD * 2;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const g = sizeCanvas(canvas, w, h, Math.min(window.devicePixelRatio || 1, 3));
      if (!g) return;
      const s = Math.min(first.width / picture.w, first.height / picture.h);
      const at = {
        x: PAD + (first.width - picture.w * s) / 2 + picture.art.x * s,
        y: PAD + (first.height - picture.h * s) / 2 + picture.art.y * s,
        w: picture.art.w * s,
        h: picture.art.h * s,
      };
      const start = performance.now();
      const frame = () => {
        const u = (performance.now() - start) / 1000;
        // A menu, a page or a scroll that takes the logo away ends it early.
        if (u >= LOGO_SECONDS || visibleLogo() !== logo) return stop();
        raf = requestAnimationFrame(frame);
        const now = logo.getBoundingClientRect();
        canvas.style.transform = `translate(${now.left - PAD}px, ${now.top - PAD}px)`;
        g.clearRect(0, 0, w, h);
        drawLogo(g, shape, at, light ? '#080808' : '#ffffff', u, look, now.top + at.y - PAD);
      };
      stop = () => {
        cancelAnimationFrame(raf);
        canvas.remove();
        logo.style.removeProperty('opacity');
        stop = () => {};
      };
      document.body.append(canvas);
      logo.style.setProperty('opacity', '0', 'important');
      frame();
    };
    timer = window.setTimeout(play, FIRST_LOGO_MS);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [light, theme, themeChoice]);

  return <canvas ref={sky} data-new-year-sky aria-hidden="true" />;
}
