import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Next from '@/components/ui/cut-icons/next';
import { SIDES, waysAt } from './pad-ways';
import type { Way } from './street/world';

/** Held this long, a walk becomes a run. */
const RUN_MS = 1200;

/** A direction pad for a thumb. It walks and sidesteps, and never turns you. Keys do the same, so it is hidden from screen readers. */
export function StreetPad({ hold }: { hold: (way: Way, down: boolean) => void }) {
  const [pressed, setPressed] = useState<Way[]>([]);
  const now = useRef<Way[]>([]), thumb = useRef<number | null>(null), run = useRef<ReturnType<typeof setTimeout>>(undefined), tell = useRef(hold);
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
  const letGo = useRef(() => {});
  letGo.current = () => { thumb.current = null; press([]); };
  useEffect(() => {
    const drop = () => letGo.current();
    window.addEventListener('blur', drop);
    document.addEventListener('visibilitychange', drop);
    return () => { drop(); window.removeEventListener('blur', drop); document.removeEventListener('visibilitychange', drop); };
  }, []);
  const feel = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    press(waysAt(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2, box.width * 0.11));
  };
  return (
    <div
      data-street-pad aria-hidden="true" onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => { if (thumb.current !== null) return; thumb.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); feel(event); }}
      onPointerMove={(event) => { if (event.pointerId === thumb.current) feel(event); }}
      onPointerUp={(event) => { if (event.pointerId === thumb.current) letGo.current(); }}
      onPointerCancel={(event) => { if (event.pointerId === thumb.current) letGo.current(); }}
    >
      {SIDES.map((way) => <span key={way} data-way={way} data-on={pressed.includes(way) || undefined}><Next /></span>)}
    </div>
  );
}
