/**
 * StageSynthLoops
 * ===============
 * The moving lines around the person on stage: four wavy loops, like an
 * oscilloscope wrapped around the avatar, that follow the room's voice.
 *
 * The level is read every frame straight from the audio tracks
 * (`readStageLiveLevel`), not from the context, so the loops answer each word
 * without re-rendering the room. When nobody talks they settle into calm,
 * nearly round lines; a loud word swells them at once and they ease back down.
 *
 * Drawn on one canvas, paused while the tab is hidden, and still (one frame)
 * for people who ask for reduced motion.
 *
 * @module components/app/spaces/StageSynthLoops
 */

import { useEffect, useRef } from 'react';
import { readStageLiveLevel } from '@/contexts/StageContext';

/** Line colours per theme. The room is always dark, so white is the default. */
const THEME_INKS: Record<string, [string, string]> = {
  hazy: ['#a391fc', '#f39bff'],
  osaka: ['#ff6fb1', '#7fe3e0'],
};

export function stageSynthInks(theme?: string | null): [string, string] {
  return THEME_INKS[theme ?? ''] ?? ['#ffffff', '#ffffff'];
}

/** radius (x avatar size), ripple count, speed, opacity */
const LOOPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.66, 6, 1.7, 1],
  [0.76, 9, -2.3, 0.7],
  [0.88, 13, 3.1, 0.45],
  [1.0, 17, -1.2, 0.25],
];

const STEPS = 180;

interface StageSynthLoopsProps {
  /** Side of the avatar the loops wrap, in CSS px. */
  avatarSize: number;
  width: number;
  height: number;
  className?: string;
}

export function StageSynthLoops({ avatarSize, width, height, className }: StageSynthLoopsProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let raf = 0;
    let last = performance.now();
    let clock = 0;
    let level = 0;

    const paint = () => {
      const [inkA, inkB] = stageSynthInks(document.documentElement.dataset.theme);
      const S = avatarSize;
      const cx = width / 2;
      const cy = height / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, inkA);
      grad.addColorStop(1, inkB);
      ctx.strokeStyle = grad;
      ctx.shadowColor = inkA;
      ctx.lineJoin = 'round';
      // Quiet room: a whisper of movement. Talking: the ripples swell with the voice.
      const amp = S * (0.012 + 0.17 * level);
      for (const [rf, n, speed, alpha] of LOOPS) {
        ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.min(1, level * 2.5 + 0.2));
        ctx.lineWidth = S * 0.016 * (1 + level * 0.7);
        ctx.shadowBlur = (8 + 26 * level) * alpha;
        ctx.beginPath();
        for (let j = 0; j <= STEPS; j++) {
          const th = (j / STEPS) * Math.PI * 2;
          const r = S * rf + amp * Math.sin(n * th + clock * speed * 2) * (0.6 + 0.4 * Math.sin(3 * th - clock * 1.7));
          const x = cx + Math.cos(th) * r;
          const y = cy + Math.sin(th) * r;
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = Math.min(1, readStageLiveLevel() * 1.8);
      // Fast attack, slow release: a word lands at once and fades out gently.
      level += (target - level) * (target > level ? 0.5 : 0.07);
      clock += dt * (0.5 + level * 2.6);
      paint();
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!reduce) start();
    };

    if (reduce) paint();
    else start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [avatarSize, width, height]);

  return <canvas ref={ref} aria-hidden className={className} style={{ width, height }} />;
}

export default StageSynthLoops;
