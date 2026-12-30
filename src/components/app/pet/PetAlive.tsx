/**
 * The moving pet: its painting with wings, tail, flames and eyes that move. It
 * lies over the still picture and takes its place once it is painted, so where
 * this can't run the still picture simply stays.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { PetColor, PetLook } from '@/lib/api/dehub/stream-pet';
import { onPainterChange, paintPet } from './pet-painter';
import { PET_FRAME, PET_PAD } from './pet-rigs';

const MAX_PIXELS = 640;

export interface PetLegs {
  stride: number;
  going: number;
  /** 1 as painted, -1 looking the other way, in between while it turns round. */
  turned: number;
  /** The painter turns it round, so nothing else should flip it. */
  painted?: boolean;
}

interface Props {
  look: PetLook;
  color: PetColor;
  stage: number;
  asleep: boolean;
  /** The pet's box in pixels; the canvas reaches past it on every side. */
  size: number;
  /** How its legs are going, kept by its walk. */
  legs?: RefObject<PetLegs>;
  onPainted: (painted: boolean) => void;
}

export default function PetAlive({ look, color, stage, asleep, size, legs, onPainted }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tell = useRef(onPainted);
  useEffect(() => {
    tell.current = onPainted;
  });

  useLayoutEffect(() => {
    const canvas = ref.current;
    const target = canvas?.getContext('2d');
    if (!canvas || !target) return;
    let frame = 0;
    let seen = true;
    let painted: boolean | null = null;
    let pixels = 0;
    const measure = () => {
      // The pet can sit in a page that is scaled up, like the OBS scene.
      const shown = canvas.offsetWidth ? canvas.getBoundingClientRect().width / canvas.offsetWidth : 1;
      const sharp = Math.min(window.devicePixelRatio || 1, 2) * (shown > 1.2 ? shown : 1);
      pixels = Math.min(MAX_PIXELS, Math.round(size * PET_FRAME * sharp));
      canvas.width = canvas.height = pixels;
    };
    const paint = (now: number) => {
      const ok = paintPet(target, pixels, { look, color, stage, asleep }, now / 1000, legs?.current?.stride, legs?.current?.going, legs?.current?.turned);
      if (legs?.current) legs.current.painted = ok;
      if (ok !== painted) {
        painted = ok;
        tell.current(ok);
      }
      return ok;
    };
    const run = (now: number) => {
      frame = seen && paint(now) ? requestAnimationFrame(run) : 0;
    };
    const wake = () => {
      if (!frame) run(performance.now());
    };
    measure();
    wake();
    const leave = onPainterChange(wake);
    const watcher =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([entry]) => {
            seen = entry.isIntersecting;
            if (seen) wake();
          });
    watcher?.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      if (legs?.current) legs.current.painted = false;
      leave();
      watcher?.disconnect();
    };
  }, [look, color, stage, asleep, size, legs]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="stream-pet-alive"
      style={{ left: -PET_PAD.x * size, top: -PET_PAD.y * size, width: PET_FRAME * size, height: PET_FRAME * size }}
    />
  );
}
