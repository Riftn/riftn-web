import { useEffect, useRef, type CSSProperties } from 'react';
import type { FrameClock } from '@/lib/live-overlay/fx-web';
import type { Pen } from '@/lib/live-overlay/fx/pen';

const MAX_SCALE = 2;

interface Props {
  clock: FrameClock;
  width: number;
  height: number;
  kind: string;
  style?: CSSProperties;
  draw: (p: Pen, now: number) => void;
}

/** One canvas on a shared clock, drawn in CSS pixels. Not drawn to while it is off screen. */
export function Surface({ clock, width, height, draw, kind, style }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !(width > 0) || !(height > 0)) return;
    const k = Math.min(MAX_SCALE, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * k));
    canvas.height = Math.max(1, Math.round(height * k));
    let seen = true;
    const watcher = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    watcher?.observe(canvas);
    const paint = (now: number) => {
      if (!seen) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.save();
      try {
        drawRef.current(ctx as unknown as Pen, now);
      } catch {
        // One widget with bad data must not stop the rest.
      }
      ctx.restore();
    };
    paint(performance.now());
    const stop = clock.add(paint);
    return () => {
      stop();
      watcher?.disconnect();
    };
  }, [clock, width, height]);
  return <canvas ref={ref} data-fx={kind} aria-hidden style={{ width, height, pointerEvents: 'none', ...style }} />;
}
