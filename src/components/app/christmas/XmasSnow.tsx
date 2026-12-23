/**
 * First snow on the page. Mounted once by the app shell while the Christmas
 * decorations show: it marks <html data-xmas> so xmas-decor.css can lay snow on
 * posts, stories and side panels, and lets flakes fall in the empty space on
 * either side of a computer page. Flakes never cross a post.
 */

import { useEffect, useRef, useState } from 'react';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isBackgroundPaused } from '@/lib/background-gate';
import './xmas-decor.css';

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; o: number };

const FRAME_MS = 1000 / 30;

/** Snow falling inside its positioned parent, behind the parent's content. */
export function XmasFlakes({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { themeChoice } = useAppTheme();
  const light = themeChoice.endsWith('light');

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let flakes: Flake[] = [];
    let width = 0;
    let height = 0;
    let raf = 0;
    let last = 0;

    const draw = (dt: number, now: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = light ? '#8ea8cc' : '#fff';
      for (const f of flakes) {
        f.y += f.vy * dt;
        if (f.y > height + 4) {
          f.y = -4;
          f.x = Math.random() * width;
        }
        // Fade in and out near the ends so nothing is cut by the box.
        const fade = Math.min(1, (f.y + 4) / 14, (height - f.y) / 18);
        if (fade <= 0) continue;
        ctx.globalAlpha = f.o * fade;
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(now / 1700 + f.phase) * f.sway, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(90, Math.max(26, Math.round((width * height) / 1700)));
      flakes = Array.from({ length: count }, () => {
        const depth = Math.random() ** 2;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          r: 0.6 + depth * 1.5,
          vy: 9 + depth * 22,
          sway: 2 + Math.random() * 5,
          phase: Math.random() * Math.PI * 2,
          o: 0.35 + depth * 0.55,
        };
      });
      draw(0, performance.now());
    };

    const still = () => reduced.matches || document.documentElement.classList.contains('reduce-motion');
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!width || still() || isBackgroundPaused()) return;
      draw(dt, now);
    };

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    resize();
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
    };
  }, [light]);

  return <canvas ref={ref} data-xmas-flakes className={className ?? 'xmas-flakes'} aria-hidden="true" />;
}

const MIN_SIDE = 40;

/** Free width left and right of the page's columns, or null without room. */
function readSides(): { left: number; right: number } | null {
  const left = document.querySelector('[data-desktop-left-rail]')?.getBoundingClientRect();
  const right = document.querySelector('[data-desktop-right-rail]')?.getBoundingClientRect();
  if (!left?.width || !right?.width) return null;
  const sides = { left: Math.round(left.left), right: Math.round(document.documentElement.clientWidth - right.right) };
  return sides.left >= MIN_SIDE && sides.right >= MIN_SIDE ? sides : null;
}

export function XmasSnow() {
  const { theme } = useAppTheme();
  const [sides, setSides] = useState<ReturnType<typeof readSides>>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-xmas', '');
    return () => document.documentElement.removeAttribute('data-xmas');
  }, []);

  useEffect(() => {
    // The columns load after the shell and change with the page, so look again
    // now and then. Reads only when nothing else is going on.
    const measure = () => setSides((old) => {
      const next = readSides();
      return old?.left === next?.left && old?.right === next?.right ? old : next;
    });
    measure();
    const timer = window.setInterval(() => { if (!document.hidden) measure(); }, 1500);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Winter already snows across the whole page.
  if (!sides || theme === 'winter') return null;
  return (
    <>
      <div className="xmas-side" style={{ left: 0, width: sides.left }}><XmasFlakes /></div>
      <div className="xmas-side" style={{ right: 0, width: sides.right }}><XmasFlakes /></div>
    </>
  );
}
