/**
 * A gift's picture in the tip picker.
 *
 * On a fast computer it moves: it sways, beats or bobs as suits it, a light
 * crosses it now and then, the ones with real views turn or flap, and the one
 * under the pointer leans toward it. Everywhere else it is the still picture.
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { useFastDevice, watchFrames } from '@/lib/fast-device';
import '@/styles/gift-alive.css';

type Move = 'sway' | 'beat' | 'bob' | 'drift';

/** How each one moves. The rest sway. */
const MOVES: Record<string, Move> = {
  heart: 'beat', nice: 'beat',
  wave: 'bob', planet: 'bob', rocket: 'bob', moon: 'bob', party: 'bob', earth: 'bob', star: 'bob', posy: 'bob',
  maple: 'drift', applause: 'bob',
};

/** The ones with a sheet of real views (rows of eight), and how much bigger to draw a view so it fills the tile like the still does. */
const TURNS: Record<string, { rows: number; grow: number }> = {
  earth: { rows: 3, grow: 1 },
  star: { rows: 3, grow: 1 },
  posy: { rows: 2, grow: 1 },
};
const SHEET_V = 3;

const LEAN_ACROSS = 16;
const LEAN_UP = 12;
const LIFT = 1.08;

export function GiftAlive({ tierKey, src, order = 0, large = false }: {
  tierKey: string;
  /** The still picture. */
  src: string;
  /** Where it sits among the others, so they do not all move in step. */
  order?: number;
  /** The one big picture of the gift that was picked: too big for the small views. */
  large?: boolean;
}) {
  const fast = useFastDevice();
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!fast || !el) return undefined;
    const stopWatching = watchFrames();

    // Nothing runs while it is off screen.
    let seen: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === 'function') {
      seen = new IntersectionObserver(([entry]) => { el.toggleAttribute('data-live', entry.isIntersecting); }, { threshold: 0.2 });
      seen.observe(el);
    } else {
      el.setAttribute('data-live', '');
    }

    // The one under the pointer leans toward it.
    const key = el.closest('button') ?? el;
    let queued = 0;
    const lean = (event: Event) => {
      const { clientX, clientY } = event as PointerEvent;
      cancelAnimationFrame(queued);
      queued = requestAnimationFrame(() => {
        const at = key.getBoundingClientRect();
        if (!at.width || !at.height) return;
        const across = Math.max(-1, Math.min(1, ((clientX - at.left) / at.width) * 2 - 1));
        const down = Math.max(-1, Math.min(1, ((clientY - at.top) / at.height) * 2 - 1));
        el.style.setProperty('--gift-lean-y', `${(across * LEAN_ACROSS).toFixed(1)}deg`);
        el.style.setProperty('--gift-lean-x', `${(-down * LEAN_UP).toFixed(1)}deg`);
        el.style.setProperty('--gift-lift', String(LIFT));
      });
    };
    const rest = () => {
      cancelAnimationFrame(queued);
      el.style.removeProperty('--gift-lean-y');
      el.style.removeProperty('--gift-lean-x');
      el.style.removeProperty('--gift-lift');
    };
    key.addEventListener('pointermove', lean);
    key.addEventListener('pointerleave', rest);
    return () => {
      stopWatching();
      seen?.disconnect();
      key.removeEventListener('pointermove', lean);
      key.removeEventListener('pointerleave', rest);
      rest();
    };
  }, [fast]);

  const point = tierKey === 'ultimate' && (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 360 360">
      <path d="M143 93L157 66L171 93Z" fill="#ffae41" />
      <path d="M157 66L163 68L176 92L170 93Z" fill="#bf630e" />
    </svg>
  );
  if (!fast) {
    const still = <img src={src} alt="" draggable={false} className="aspect-square w-full object-contain" />;
    return point ? <span className="relative block w-full">{still}{point}</span> : still;
  }

  const turn = large ? undefined : TURNS[tierKey];
  const style = {
    '--gift-delay': `${-((order * 0.83) % 3.2).toFixed(2)}s`,
    '--gift-art': `url("${src}")`,
    ...(turn ? { '--gift-sheet': `url("/gift-show/small/${tierKey}-turn.webp?v=${SHEET_V}")`, '--gift-rows': turn.rows, '--gift-grow': turn.grow } : null),
  } as CSSProperties;

  return (
    <span ref={box} data-gift-alive data-move={MOVES[tierKey] ?? 'sway'} data-turn={turn ? tierKey : undefined} className="gift-alive" style={style}>
      <span className="gift-alive-body">
        {turn ? <span className="gift-alive-turn" /> : <img src={src} alt="" draggable={false} />}
        {point}
        {turn ? null : <span className="gift-alive-shine" />}
      </span>
    </span>
  );
}
