import { useLayoutEffect, useRef } from 'react';
import './nav-unread-dot.css';

// Keep the timing in step with the phone's three flashes. The last rise holds.
const flashes: Keyframe[] = [
  { offset: 0, opacity: 0.14 },
  { offset: 220 / 1560, opacity: 1 },
  { offset: 310 / 1560, opacity: 1 },
  { offset: 470 / 1560, opacity: 0.14 },
  { offset: 520 / 1560, opacity: 0.14 },
  { offset: 740 / 1560, opacity: 1 },
  { offset: 830 / 1560, opacity: 1 },
  { offset: 990 / 1560, opacity: 0.14 },
  { offset: 1040 / 1560, opacity: 0.14 },
  { offset: 1260 / 1560, opacity: 1 },
  { offset: 1, opacity: 1 },
];

export function NavUnreadDot({ unread, active = true }: { unread: number; active?: boolean }) {
  const previous = useRef(unread);
  const dot = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const increased = unread > previous.current;
    previous.current = unread;
    if (!increased || !active || !dot.current || document.hidden) return;
    if (document.documentElement.classList.contains('reduce-motion') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;

    const animation = dot.current.animate?.(flashes, { duration: 1560 });
    return () => animation?.cancel();
  }, [active, unread]);

  return unread > 0 ? <span ref={dot} aria-hidden="true" className="nav-unread-dot" /> : null;
}
