import { useEffect, useState, type ReactNode } from 'react';

/**
 * Draws `children` right after the first picture of what is around them.
 *
 * For the heavy part of something a tap opens: the sheet answers the tap and
 * starts to move, and its contents are there one frame later, not in the way
 * of that answer. `now` draws them at once, for a list that has to be there to
 * scroll back to where it was.
 */
export function AfterPaint({ children, now = false }: { children: ReactNode; now?: boolean }) {
  const [ready, setReady] = useState(now);
  useEffect(() => {
    if (ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => { timer = setTimeout(() => setReady(true), 0); });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [ready]);
  return ready ? <>{children}</> : null;
}
