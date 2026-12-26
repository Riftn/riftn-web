import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp, frostKind, makeFrostPainter, readAccent, smooth, type FrostEdge } from '@/lib/menu-frost';

const RAMP_MS = 1700;
const DELAY_MS = 150;

/**
 * The frosted material behind the phone menu sheet (edge "sheet") or the
 * desktop sidebar (edge "rail") on canvas themes. Cosmic Pixels opens with the
 * finished glass. Other canvas themes frost over as the menu opens.
 * Renders nothing on System, Light and Colourful.
 */
export default function MenuFrost({ edge }: { edge: FrostEdge }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const blurRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);

  // The sidebar stays mounted across theme switches: follow the root's theme.
  useEffect(() => {
    const el = document.documentElement;
    const mo = new MutationObserver(() => setTheme(el.dataset.theme));
    mo.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current, blur = blurRef.current, tint = tintRef.current, canvas = canvasRef.current;
    if (!root || !blur || !tint || !canvas) return;
    const kind = frostKind(theme);
    if (!kind) { root.hidden = true; return; }
    root.hidden = false;
    const still = theme === 'cosmic' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const host = root.parentElement;
    const footer = edge === 'sheet' ? host?.querySelector<HTMLElement>('[data-menu-footer]') : null;

    let raf = 0;
    let painter: ReturnType<typeof makeFrostPainter> = null;
    let start = 0;
    let last = 0;

    const setGlass = (p: number) => {
      const f = `blur(${(1 + 19 * p).toFixed(2)}px) saturate(${(1 + 0.4 * p).toFixed(3)})`;
      blur.style.backdropFilter = f;
      blur.style.setProperty('-webkit-backdrop-filter', f);
      tint.style.opacity = (0.12 + 0.38 * p).toFixed(3);
    };

    const build = () => {
      const r = root.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      const keepClear = footer ? Math.max(0, r.bottom - footer.getBoundingClientRect().top) : 0;
      painter = makeFrostPainter(canvas, kind, edge, r.width, r.height, readAccent(document.documentElement), keepClear);
      return !!painter;
    };

    const tick = (now: number) => {
      if (!start) start = now;
      const t = now - start;
      const p = still ? 1 : smooth((t - DELAY_MS) / RAMP_MS);
      const ramping = p < 1;
      // Drifting fog after the ramp runs at ~30fps; nothing else moves.
      if (ramping || now - last > 32) {
        last = now;
        setGlass(p);
        if (!painter) build();
        painter?.frame(p, t);
      }
      if (ramping || (painter?.drifts && !still && !document.hidden)) raf = requestAnimationFrame(tick);
    };

    setGlass(still ? 1 : 0);
    raf = requestAnimationFrame(tick);

    const onVisible = () => {
      if (!document.hidden && painter?.drifts && !still) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
    };
    document.addEventListener('visibilitychange', onVisible);
    // Rotation / keyboard resize: rebuild the finished material at the new size.
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      const p = still ? 1 : clamp((performance.now() - start - DELAY_MS) / RAMP_MS);
      if (start && p >= 1 && build()) painter?.frame(1, performance.now() - start);
    });
    ro?.observe(root);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [edge, theme]);

  return (
    <div ref={rootRef} data-menu-frost-layer={edge} aria-hidden="true" hidden>
      <div ref={blurRef} data-menu-frost-blur />
      <div ref={tintRef} data-menu-frost-tint />
      <canvas ref={canvasRef} data-menu-frost-canvas />
    </div>
  );
}
