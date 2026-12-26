import { isFeedScrolling, subscribeFeedScrollSettled } from '@/lib/feed-scroll-activity';
import { isBackgroundPaused, subscribeBackgroundPaused } from '@/lib/background-gate';
import { snowCount } from '@/lib/winterSky';
import { useEffect, useLayoutEffect, useRef } from 'react';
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

const BUCKET = 6;
const MAX_PILE = 26;

export function WinterSnow() {
  const { theme } = useAppTheme();
  const { pathname } = useLocation();
  const shown = theme === 'winter' && pathname !== '/feedbuilder' && !/^\/arcade\/santa-dash\/?$/i.test(pathname);
  usePageSky(shown);
  return shown ? <WinterScene pathname={pathname} /> : null;
}

function WinterScene({ pathname }: { pathname: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heightsRef = useRef<Float32Array | null>(null);
  const flakesRef = useRef<
    Array<{ x: number; y: number; r: number; vy: number; vx: number; o: number; phase: number }>
  >([]);
  const blowRef = useRef<
    Array<{ x: number; y: number; vx: number; vy: number; r: number; o: number }>
  >([]);
  const isFirstNav = useRef(true);
  // On navigation: blow the built-up ground drift away in style. Falling flakes keep falling.
  useEffect(() => {
    if (isFirstNav.current) {
      isFirstNav.current = false;
      return;
    }
    const heights = heightsRef.current;
    if (!heights) return;
    const h = window.innerHeight;
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let c = 0; c < heights.length; c++) {
      const pile = heights[c];
      if (pile < 0.5) continue;
      const ratio = Math.min(1, pile / MAX_PILE);
      const count = Math.floor(ratio * 2 + Math.random() * (ratio + 0.3));
      for (let k = 0; k < count; k++) {
        blowRef.current.push({
          x: (c + Math.random()) * BUCKET,
          y: h - Math.random() * pile,
          vx: dir * (1.2 + Math.random() * 3 * (0.4 + ratio)),
          vy: -0.4 - Math.random() * (0.8 + ratio * 1.6),
          r: 1 + Math.random() * (1 + ratio * 1.2),
          o: 0.55 + Math.random() * 0.35,
        });
      }
    }
    heights.fill(0);
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const flakes = flakesRef.current;
    const spawn = (initial: boolean) => {
      // Sparse large flakes fall fastest. A stable phase keeps their sway
      // continuous when another flake lands and leaves the array.
      const depth = Math.random() ** 2;
      flakes.push({
        x: Math.random() * width,
        y: initial ? Math.random() * height : -5,
        r: .75 + depth * 2.15,
        vy: .2 + depth * .5,
        vx: 0,
        o: .38 + depth * .5,
        phase: Math.random() * Math.PI * 2,
      });
    };
    const PUSH_RADIUS = 90;
    const WIPE_RADIUS = 55;

    let width = 0;
    let height = 0;
    let cols = 0;

    const mouse = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, lastMove: 0 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const oldWidth = width;
      const oldHeight = height;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (oldWidth && oldHeight) {
        for (const flake of flakes) {
          flake.x *= width / oldWidth;
          flake.y *= height / oldHeight;
        }
      }
      const count = snowCount(width, height);
      if (flakes.length > count) flakes.length = count;
      while (flakes.length < count) spawn(true);
      cols = Math.max(1, Math.ceil(width / BUCKET));
      const prev = heightsRef.current;
      const next = new Float32Array(cols);
      if (prev) {
        for (let i = 0; i < cols; i++) next[i] = prev[Math.floor(i * prev.length / cols)];
      }
      heightsRef.current = next;
    };

    const setPointer = (x: number, y: number) => {
      if (mouse.active) {
        mouse.vx = x - mouse.x;
        mouse.vy = y - mouse.y;
      } else {
        mouse.vx = 0;
        mouse.vy = 0;
      }
      mouse.x = x;
      mouse.y = y;
      mouse.active = true;
      mouse.lastMove = performance.now();
    };
    const onPointerMove = (e: PointerEvent) => setPointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) setPointer(t.clientX, t.clientY);
    };
    const onPointerLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
      mouse.vx = 0;
      mouse.vy = 0;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('touchend', onPointerLeave);
    window.addEventListener('touchcancel', onPointerLeave);
    window.addEventListener('pointercancel', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);

    let lastNow = 0;
    let elapsed = 0;
    // A screen offers 60 or 120 frames a second and the snow takes 30. Asking
    // for the ones in between makes the page go through all its work for each,
    // so the snow sleeps through them.
    let rest = 0;
    let frame = 0;
    const nextFrame = () => {
      rest = window.setTimeout(() => { frame = requestAnimationFrame(tick); }, 20);
    };
    const halt = () => {
      window.clearTimeout(rest);
      cancelAnimationFrame(frame);
    };
    const tick = (now: number) => {
      if (document.hidden) return;
      const still = isFeedScrolling() || reduced.matches || isBackgroundPaused();
      // Ambient snow needs only 30 paints per second. Measure elapsed time
      // separately so 60, 90 and 120 Hz screens have the same weather.
      if (!still && lastNow && now - lastNow < 1000 / 30 - 1) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const dt = !lastNow || still ? 0 : Math.min(100, Math.max(0, now - lastNow));
      lastNow = now;
      const step = dt * .06;
      elapsed += dt;
      ctx.clearRect(0, 0, width, height);
      const heights = heightsRef.current!;

      if (performance.now() - mouse.lastMove > 60) {
        mouse.vx *= 0.6 ** step;
        mouse.vy *= 0.6 ** step;
      }
      const speed = Math.hypot(mouse.vx, mouse.vy);

      const wind = Math.sin(elapsed * .00041) * .18;
      const drag = .94 ** step;
      const settle = .96 ** step;
      const targetCount = snowCount(width, height);
      while (flakes.length < targetCount) spawn(false);
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];

        if (mouse.active) {
          const dx = f.x - mouse.x;
          const dy = f.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < PUSH_RADIUS * PUSH_RADIUS) {
            const d = Math.sqrt(d2) || 1;
            const falloff = 1 - d / PUSH_RADIUS;
            const force = (0.6 + Math.min(speed, 65) * 0.08) * step;
            f.vx += (dx / d) * falloff * force;
            const vertical = (dy / d) * falloff * force * 0.4;
            if (vertical > 0) f.vy += vertical;
          }
        }
        f.vx *= drag;
        if (f.vy > 1.6) f.vy *= settle;
        const minFall = .2 + (f.r - .75) * .23;
        if (f.vy < minFall) f.vy = minFall;

        f.y += f.vy * step;
        f.x += (f.vx + wind + Math.sin(f.phase + elapsed * .00055) * .2) * step;
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;

        const col = Math.max(0, Math.min(cols - 1, Math.floor(f.x / BUCKET)));
        const ground = height - heights[col];
        if (step && f.y + f.r >= ground) {
          const add = .7 + f.r * .6;
          heights[col] = Math.min(MAX_PILE, heights[col] + add);
          if (col > 0) heights[col - 1] = Math.min(MAX_PILE, heights[col - 1] + add * 0.5);
          if (col < cols - 1)
            heights[col + 1] = Math.min(MAX_PILE, heights[col + 1] + add * 0.5);
          flakes.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = f.o;
        ctx.fillStyle = '#e1f5ff';
        if (f.r > 2.4) {
          // A few close, six-armed crystals in front of the soft powder.
          const angle = f.phase + elapsed * .00035;
          ctx.beginPath();
          for (let arm = 0; arm < 3; arm++) {
            const a = angle + arm * Math.PI / 3;
            const dx = Math.cos(a) * f.r * 1.65;
            const dy = Math.sin(a) * f.r * 1.65;
            ctx.moveTo(f.x - dx, f.y - dy);
            ctx.lineTo(f.x + dx, f.y + dy);
          }
          ctx.strokeStyle = '#dcf5ff';
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Wipe ground pile when pointer rubs through it.
      if (mouse.active && speed > 0.5) {
        const radiusCols = Math.ceil(WIPE_RADIUS / BUCKET);
        const centerCol = Math.floor(mouse.x / BUCKET);
        const wipeStrength = Math.min(8, 0.6 + speed * 0.25) * step;
        for (let i = -radiusCols; i <= radiusCols; i++) {
          const c = centerCol + i;
          if (c < 0 || c >= cols) continue;
          const colX = c * BUCKET + BUCKET / 2;
          const surfaceY = height - heights[c];
          if (mouse.y < surfaceY - 12) continue;
          const dx = colX - mouse.x;
          const falloff = Math.max(0, 1 - Math.abs(dx) / WIPE_RADIUS);
          heights[c] = Math.max(0, heights[c] - wipeStrength * falloff);
        }
      }

      // Smooth ground pile.
      if (step && cols > 2) {
        let prev = heights[0];
        for (let i = 1; i < cols - 1; i++) {
          const cur = heights[i];
          const next = heights[i + 1];
          heights[i] = cur * 0.7 + (prev + next) * 0.15;
          prev = cur;
        }
      }

      // Blown particles.
      const blow = blowRef.current;
      for (let i = blow.length - 1; i >= 0; i--) {
        const b = blow[i];
        b.vy += 0.08 * step;
        b.vx *= 0.99 ** step;
        b.x += b.vx * step;
        b.y += b.vy * step;
        b.o *= 0.985 ** step;
        if (b.y + b.r >= height - heights[Math.max(0, Math.min(cols - 1, Math.floor(b.x / BUCKET)))]) {
          const col = Math.max(0, Math.min(cols - 1, Math.floor(b.x / BUCKET)));
          const add = (0.8 + b.r * 0.4) * 1.2;
          heights[col] = Math.min(MAX_PILE, heights[col] + add);
          blow.splice(i, 1);
          continue;
        }
        if (b.o < 0.04 || b.x < -20 || b.x > width + 20 || b.y > height + 20) {
          blow.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${b.o})`;
        ctx.fill();
      }

      // Draw ground drift.
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - heights[0]);
      for (let i = 0; i < cols - 1; i++) {
        const x1 = i * BUCKET + BUCKET / 2;
        const x2 = (i + 1) * BUCKET + BUCKET / 2;
        const y1 = height - heights[i];
        const y2 = height - heights[i + 1];
        const cx = (x1 + x2) / 2;
        const cy = (y1 + y2) / 2;
        ctx.quadraticCurveTo(x1, y1, cx, cy);
      }
      ctx.lineTo(width, height - heights[cols - 1]);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = 'rgba(159,207,240,.24)';
      ctx.fill();

      if (!still) nextFrame();
    };

    // Also repaint once on resize or a live change to Reduce Motion.
    // The first paint draws one still frame; falling starts once the page has
    // loaded and gone idle, so the snow never competes with the first content.
    let started = false;
    const sync = () => {
      halt();
      lastNow = 0;
      if (!document.hidden && !isFeedScrolling()) frame = requestAnimationFrame(started ? tick : paintOnce);
    };
    const paintOnce = (now: number) => {
      tick(now);
      halt();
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
      halt();
    };
  }, []);

  return <canvas ref={canvasRef} data-winter-snow aria-hidden="true" className="fixed inset-0 pointer-events-none" />;
}
