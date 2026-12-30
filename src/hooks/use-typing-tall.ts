import { useEffect, useRef, useState } from 'react';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { HOLD_EVENT } from '@/components/app/chat/chat-hold-event';

/**
 * When a phone comments sheet should stand tall: while its box is typed in,
 * and through the moments around it. Shared by the feed and Shorts sheets.
 */
export function useTypingTall(enabled: boolean): { typing: boolean; tall: boolean } {
  const typing = useKeyboardOpen(enabled);

  // Holding a comment while typing drops the keyboard. Stay tall until the
  // hold sheet closes: snapping to half height under the finger moved the
  // held comment behind the sheet, and Reply then grew it straight back.
  const [holdTall, setHoldTall] = useState(false);
  // The press itself can blur the field a moment before the sheet opens, so
  // "typing" counts for a second after the keyboard went.
  const typedAt = useRef(0);
  if (typing) typedAt.current = Date.now();
  // A hold blurs the field on touch, half a second before its sheet opens.
  // Wait a beat before shrinking so a hold started while typing never drops
  // the sheet to half and then has to hold it there.
  const [linger, setLinger] = useState(false);
  useEffect(() => {
    if (typing) { setLinger(false); return; }
    if (!enabled) { typedAt.current = 0; setLinger(false); return; }
    if (!typedAt.current) return;
    typedAt.current = Date.now();
    setLinger(true);
    const timer = window.setTimeout(() => setLinger(false), 700);
    return () => window.clearTimeout(timer);
  }, [typing, enabled]);
  useEffect(() => {
    if (!enabled) { setHoldTall(false); return; }
    const onHold = (event: Event) => {
      const open = (event as CustomEvent<boolean>).detail;
      const recent = Date.now() - typedAt.current < 1200;
      setHoldTall((was) => (open ? was || recent : false));
    };
    window.addEventListener(HOLD_EVENT, onHold);
    return () => window.removeEventListener(HOLD_EVENT, onHold);
  }, [enabled]);

  return { typing, tall: typing || holdTall || linger };
}
