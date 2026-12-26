import { holdUntilRead } from '@/hooks/use-older-lines';
import { drawAfresh } from '@/lib/draw-afresh';

const MARKER = '[data-chat-unread-marker]';

/**
 * Opens a chat on its "Unread messages" line, `gap` under the top edge. The
 * line often comes in together with the older lines it was found in, so this
 * is another part of the chat, not the one on screen that moved. It then stays
 * there until the reader scrolls, whatever still opens above it.
 */
export function landOnUnread(container: HTMLElement, gap: number): void {
  drawAfresh(container);
  const marker = container.querySelector<HTMLElement>(MARKER);
  if (!marker) return;
  const offset = marker.getBoundingClientRect().top - container.getBoundingClientRect().top;
  container.scrollTop = Math.max(0, container.scrollTop + offset - gap);
  holdUntilRead(container);
}
