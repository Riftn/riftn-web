import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Next from '@/components/ui/cut-icons/next';
import { lookAt, SIDES, waysAt } from './pad-ways';
import type { Way } from './street/world';

/** Held this long, a walk becomes a run. */
const RUN_MS = 1200;

type ThumbEvent = PointerEvent<HTMLDivElement>;

/** Each pad owns one pointer, even when the other thumb touches first. */
function useThumb(feel: (event: ThumbEvent) => void, release: () => void) {
  const thumb = useRef<number | null>(null), latest = useRef(release);
  latest.current = release;
  const drop = () => {
    if (thumb.current === null) return;
    thumb.current = null;
    latest.current();
  };
  useEffect(() => {
    window.addEventListener('blur', drop);
    document.addEventListener('visibilitychange', drop);
    return () => { drop(); window.removeEventListener('blur', drop); document.removeEventListener('visibilitychange', drop); };
  }, []);
  const end = (event: ThumbEvent) => { if (event.pointerId === thumb.current) drop(); };
  return {
    onPointerDown: (event: ThumbEvent) => {
      if (thumb.current !== null) return;
      thumb.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      feel(event);
    },
    onPointerMove: (event: ThumbEvent) => { if (event.pointerId === thumb.current) feel(event); },
    onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
  };
}

/** A direction pad for a thumb. It walks and sidesteps, and never turns you. Keys do the same, so it is hidden from screen readers. */
export function StreetPad({ hold }: { hold: (way: Way, down: boolean) => void }) {
  const [pressed, setPressed] = useState<Way[]>([]);
  const now = useRef<Way[]>([]), run = useRef<ReturnType<typeof setTimeout>>(undefined), tell = useRef(hold);
  tell.current = hold;
  const press = (next: Way[]) => {
    if (next.join() === now.current.join()) return;
    now.current.filter((way) => !next.includes(way)).forEach((way) => tell.current(way, false));
    next.filter((way) => !now.current.includes(way)).forEach((way) => tell.current(way, true));
    if (!now.current.length) run.current = setTimeout(() => tell.current('run', true), RUN_MS);
    if (!next.length) { clearTimeout(run.current); tell.current('run', false); }
    now.current = next;
    setPressed(next);
  };
  const handlers = useThumb((event) => {
    const box = event.currentTarget.getBoundingClientRect();
    press(waysAt(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2, box.width * 0.11));
  }, () => press([]));
  return (
    <div data-street-pad aria-hidden="true" onContextMenu={(event) => event.preventDefault()} {...handlers}>
      {SIDES.map((way) => <span key={way} data-way={way} data-on={pressed.includes(way) || undefined}><Next /></span>)}
    </div>
  );
}

/** A sprung look stick. Distance controls angular speed, and release keeps the new view. */
export function StreetLook({ look }: { look: (x: number, y: number) => void }) {
  const knob = useRef<HTMLSpanElement>(null);
  const move = (x: number, y: number) => {
    if (knob.current) knob.current.style.transform = `translate(${x * 66}%, ${y * 66}%)`;
    // Keep the full thumb travel while slowing both camera axes.
    look(x * .4, y * .4);
  };
  const handlers = useThumb((event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = lookAt(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2, box.width * .38);
    move(x, y);
  }, () => move(0, 0));
  return (
    <div data-street-look aria-hidden="true" onContextMenu={(event) => event.preventDefault()} {...handlers}>
      <span ref={knob} />
    </div>
  );
}
