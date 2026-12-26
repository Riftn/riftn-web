/**
 * Chat Inbox Dock
 * ===============
 * The desktop Messages window: the same floating bottom-right panel a docked
 * DM uses, opened on an inbox (Public Chat, then every DM and group) instead
 * of one thread. Opened from the Messages button in the desktop top bar and
 * from the back arrow of a DM opened off a profile.
 */

import { useCallback, useEffect, useState } from 'react';
import { useMinimizedChats } from '@/hooks/use-minimized-chats';

export const CHAT_INBOX_DOCK_ID = 'dm-dock-inbox';

let inboxOpen = false;
/** The open window's own minimise, so the rail orb gets its face from the (lazy) panel. */
let minimizeOpenInbox: (() => void) | null = null;

export function registerChatInboxMinimize(fn: (() => void) | null) {
  minimizeOpenInbox = fn;
}
const listeners = new Set<(open: boolean) => void>();

function notify() {
  listeners.forEach((listener) => listener(inboxOpen));
}

export function openChatInbox() {
  if (inboxOpen) return;
  inboxOpen = true;
  notify();
}

export function closeChatInbox() {
  if (!inboxOpen) return;
  inboxOpen = false;
  notify();
}

export function useChatInboxOpen() {
  const [open, setOpen] = useState(inboxOpen);
  useEffect(() => {
    listeners.add(setOpen);
    setOpen(inboxOpen);
    return () => { listeners.delete(setOpen); };
  }, []);
  return open;
}

/**
 * The top-bar button: opens the window, minimises it while it is up, and
 * brings it back from the chat rail when it is minimised.
 */
export function useChatInboxToggle() {
  const open = useChatInboxOpen();
  const { removeChat, chats } = useMinimizedChats();
  const minimized = chats.some((c) => c.id === CHAT_INBOX_DOCK_ID);

  const toggle = useCallback(() => {
    if (!open) {
      removeChat(CHAT_INBOX_DOCK_ID);
      openChatInbox();
    } else if (minimized) {
      removeChat(CHAT_INBOX_DOCK_ID);
    } else {
      minimizeOpenInbox?.();
    }
  }, [open, minimized, removeChat]);

  return { open: open && !minimized, toggle };
}
