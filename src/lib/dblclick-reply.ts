import type { MouseEvent as ReactMouseEvent } from 'react';
import { chatDoubleTapEmoji } from './double-tap-reaction';

// Things that own their own double-click (or a click we must not hijack).
const SKIP = 'a,button,input,textarea,select,label,video,audio,img,canvas,iframe,[role="button"],[role="link"],[contenteditable=""],[contenteditable="true"],[data-no-dblclick-reply]';

/**
 * Desktop: double-click a chat line. Skips links, media and buttons, and touch
 * screens (they have their own double tap, hooks/use-double-tap). Clears the
 * word the double-click selected.
 */
function onLineDblClick(e: ReactMouseEvent, act: () => void) {
  if (e.button !== 0 || e.defaultPrevented) return;
  if (typeof window !== 'undefined' && !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
  const target = e.target as Element | null;
  if (!target || target.closest?.(SKIP)) return;
  e.preventDefault();
  try { window.getSelection()?.removeAllRanges(); } catch { /* no selection api */ }
  act();
}

/** For lines that take no reactions (the assistant's cards): double-click replies. */
export function dblClickReply(e: ReactMouseEvent, reply: (() => void) | undefined | false) {
  if (reply) onLineDblClick(e, reply);
}

/**
 * Double-click someone else's line to send the reaction picked in Settings >
 * Appearance (the heart by default), like the phone's double tap. It only ever
 * adds: a reaction already there stays. Reply is on the hover button.
 */
export function dblClickReact(
  e: ReactMouseEvent,
  reactions: Record<string, string[]> | null | undefined,
  me: string | null | undefined,
  react: ((emoji: string) => void) | undefined | false,
) {
  if (!me || !react) return;
  onLineDblClick(e, () => {
    const emoji = chatDoubleTapEmoji();
    if (!reactions?.[emoji]?.some((address) => address.toLowerCase() === me.toLowerCase())) react(emoji);
  });
}
