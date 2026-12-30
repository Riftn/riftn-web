/**
 * Hold, drag and throw the stream pet. Viewers can grab the pet in the corner
 * of a live, drag it anywhere over the video and let go to drop it there. A
 * hard flick throws it off the screen: it spins away and stays gone for this
 * viewer until they open the live again. Only the viewer's own screen changes.
 */
import { useCallback, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

/** Pixels the finger must travel before a press turns into a drag. */
const DRAG_START_PX = 6;
/** Release speed (px per ms) that counts as a throw. */
export const PET_FLING_SPEED = 1.1;
const FLING_MS = 650;

const stopTouch = (e: { stopPropagation: () => void }) => e.stopPropagation();

interface Sample {
  x: number;
  y: number;
  t: number;
}

/** `settle` ends the pet's walk where it stands and says how far from home that is. */
export function usePetToss(settle?: RefObject<(() => { x: number; y: number }) | null>) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [flung, setFlung] = useState<{ x: number; y: number; spin: number } | null>(null);
  const [gone, setGone] = useState(false);
  const start = useRef<{ px: number; py: number; ox: number; oy: number; min: { x: number; y: number }; max: { x: number; y: number } } | null>(null);
  const samples = useRef<Sample[]>([]);
  const moved = useRef(false);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 || flung) return;
      // The live underneath must not read the grab as a swipe or a tap.
      e.stopPropagation();
      const el = e.currentTarget.closest<HTMLElement>('[data-stream-pet-corner]');
      const box = el?.offsetParent?.getBoundingClientRect();
      const me = e.currentTarget.getBoundingClientRect();
      // Keep the pet inside the video while it is dragged.
      const min = box ? { x: offset.x + (box.left - me.left), y: offset.y + (box.top - me.top) } : { x: -Infinity, y: -Infinity };
      const max = box ? { x: offset.x + (box.right - me.right), y: offset.y + (box.bottom - me.bottom) } : { x: Infinity, y: Infinity };
      start.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y, min, max };
      samples.current = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
      moved.current = false;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        // Capture is a nicety; the drag still works without it.
      }
    },
    [offset, flung],
  );

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s) return;
    e.stopPropagation();
    const dx = e.clientX - s.px;
    const dy = e.clientY - s.py;
    if (!moved.current && Math.hypot(dx, dy) < DRAG_START_PX) return;
    if (!moved.current) {
      moved.current = true;
      setDragging(true);
      // Caught on its walk: the spot it stands on is its home from here.
      const at = settle?.current?.();
      if (at) {
        s.ox += at.x;
        s.oy += at.y;
      }
    }
    samples.current.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (samples.current.length > 6) samples.current.shift();
    setOffset({
      x: Math.min(s.max.x, Math.max(s.min.x, s.ox + dx)),
      y: Math.min(s.max.y, Math.max(s.min.y, s.oy + dy)),
    });
  }, [settle]);

  const finish = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const s = start.current;
    start.current = null;
    if (!s || !moved.current) return;
    setDragging(false);
    // Speed over the last ~150 ms of the drag. A pause before letting go
    // counts, so holding still and then releasing just drops the pet.
    const now = e.timeStamp;
    const recent = samples.current.filter((p) => now - p.t <= 150);
    const first = recent.length ? recent[0] : samples.current[samples.current.length - 1];
    const dt = Math.max(16, now - first.t);
    const vx = (e.clientX - first.x) / dt;
    const vy = (e.clientY - first.y) / dt;
    const speed = Math.hypot(vx, vy);
    if (speed < PET_FLING_SPEED) return;
    // Carry on in the throw's direction far enough to leave any screen.
    const far = Math.max(window.innerWidth, window.innerHeight) * 1.5;
    setFlung({ x: (vx / speed) * far, y: (vy / speed) * far, spin: vx >= 0 ? 540 : -540 });
    window.setTimeout(() => setGone(true), FLING_MS);
  }, []);

  /** Swallows the click that ends a drag, so dropping the pet never opens its card. */
  const consumeDragClick = useCallback(() => {
    if (!moved.current) return false;
    moved.current = false;
    return true;
  }, []);

  const style: CSSProperties = flung
    ? {
        transform: `translate(${offset.x + flung.x}px, ${offset.y + flung.y}px) rotate(${flung.spin}deg)`,
        transition: `transform ${FLING_MS}ms cubic-bezier(0.2, 0.6, 0.4, 1), opacity ${FLING_MS}ms ease-in`,
        opacity: 0,
      }
    : {
        transform: offset.x || offset.y ? `translate(${offset.x}px, ${offset.y}px)` : undefined,
        transition: dragging ? 'none' : 'transform 180ms ease-out',
      };

  return {
    style,
    dragging,
    flung: !!flung,
    gone,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
      onTouchStart: stopTouch,
      onTouchMove: stopTouch,
    },
    consumeDragClick,
  };
}
