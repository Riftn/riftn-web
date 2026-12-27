import { useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

/**
 * Bubble colour for your own messages, chosen per chat and kept on this
 * device only (`riftn.chatBubbleColor.<chatId>`), plus one for every chat
 * (`riftn.chatBubbleColor.*`). Default leaves the theme's own bubble. The app stores the same choice under the same key.
 */

export const CHAT_BUBBLE_BASE = ['violet', 'blue', 'teal', 'green', 'pink', 'orange'] as const;
export type ChatBubbleBase = (typeof CHAT_BUBBLE_BASE)[number];
/** The same six in a pale shade. */
export const CHAT_BUBBLE_LIGHT = ['violet-light', 'blue-light', 'teal-light', 'green-light', 'pink-light', 'orange-light'] as const;
export const CHAT_BUBBLE_COLORS = [...CHAT_BUBBLE_BASE, ...CHAT_BUBBLE_LIGHT] as const;
export type ChatBubbleColor = (typeof CHAT_BUBBLE_COLORS)[number];

export const CHAT_BUBBLE_HEX: Record<ChatBubbleColor, string> = {
  violet: '#7c3aed',
  blue: '#2563eb',
  teal: '#0f766e',
  green: '#15803d',
  pink: '#db2777',
  orange: '#c2410c',
  'violet-light': '#c4b5fd',
  'blue-light': '#93c5fd',
  'teal-light': '#5eead4',
  'green-light': '#86efac',
  'pink-light': '#f9a8d4',
  'orange-light': '#fdba74',
};

const PREFIX = 'riftn.chatBubbleColor.';
const listeners = new Set<() => void>();

function channel(hex: string, i: number) {
  const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** White or near-black text, whichever reads better on the bubble. */
export function bubbleInk(hex: string): '#ffffff' | '#0b0b0c' {
  const l = 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
  const onWhite = 1.05 / (l + 0.05);
  const onBlack = (l + 0.05) / (0.0039 + 0.05);
  return onWhite >= onBlack ? '#ffffff' : '#0b0b0c';
}

function isColor(v: unknown): v is ChatBubbleColor {
  return typeof v === 'string' && (CHAT_BUBBLE_COLORS as readonly string[]).includes(v);
}

/** The Messages menu choice for every chat. A chat's own colour still wins. */
export const ALL_CHATS_BUBBLE = '*';
/** Public Chat's own key; unset, it follows the every-chat colour. */
export const PUBLIC_CHAT_BUBBLE_ID = 'global';

/** The colour set for exactly this id, without the all-chats fallback. */
export function getOwnChatBubbleColor(chatId: string | null | undefined): ChatBubbleColor | null {
  if (!chatId) return null;
  try {
    const v = window.localStorage.getItem(PREFIX + chatId);
    return isColor(v) ? v : null;
  } catch {
    return null;
  }
}

/** The colour a chat shows: its own, else the all-chats one, else the theme's (null). */
export function getChatBubbleColor(chatId: string | null | undefined): ChatBubbleColor | null {
  if (!chatId) return null;
  return getOwnChatBubbleColor(chatId) ?? (chatId === ALL_CHATS_BUBBLE ? null : getOwnChatBubbleColor(ALL_CHATS_BUBBLE));
}

export function setChatBubbleColor(chatId: string, color: ChatBubbleColor | null): void {
  try {
    if (color) window.localStorage.setItem(PREFIX + chatId, color);
    else window.localStorage.removeItem(PREFIX + chatId);
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
  mirrorPublicBubble();
  listeners.forEach((fn) => fn());
}

/**
 * Your own lines in Public Chat (live chat page, side chat) take your bubble
 * colour too: mirrored onto <html data-chat-public-bubble> + a CSS variable
 * (styles/chat-own-bubble.css), so the chat never re-renders for it.
 */
export function mirrorPublicBubble(): void {
  if (typeof document === 'undefined') return;
  const color = getChatBubbleColor(PUBLIC_CHAT_BUBBLE_ID);
  const root = document.documentElement;
  if (color) {
    root.dataset.chatPublicBubble = '';
    root.style.setProperty('--chat-public-bubble', CHAT_BUBBLE_HEX[color]);
  } else {
    delete root.dataset.chatPublicBubble;
    root.style.removeProperty('--chat-public-bubble');
  }
}

if (typeof window !== 'undefined') {
  mirrorPublicBubble();
  window.addEventListener('storage', (e) => { if (!e.key || e.key.startsWith(PREFIX)) mirrorPublicBubble(); });
}

/** Opens the colour picker from a message's own menu (ChatBubbleColorHost listens). */
export const BUBBLE_PICKER_EVENT = 'riftn:bubble-picker';
export function openBubblePicker(chatId: string): void {
  window.dispatchEvent(new CustomEvent(BUBBLE_PICKER_EVENT, { detail: chatId }));
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (!e.key || e.key.startsWith(PREFIX)) fn(); };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

export function useChatBubbleColor(chatId: string | null | undefined): ChatBubbleColor | null {
  return useSyncExternalStore(subscribe, () => getChatBubbleColor(chatId), () => null);
}

/** For the picker: shows Default when this chat follows the all-chats colour. */
export function useOwnChatBubbleColor(chatId: string | null | undefined): ChatBubbleColor | null {
  return useSyncExternalStore(subscribe, () => getOwnChatBubbleColor(chatId), () => null);
}

/** CSS variables the bubble styles read (styles/chat-bubble-look.css). */
export function chatBubbleVars(color: ChatBubbleColor | null): CSSProperties | undefined {
  if (!color) return undefined;
  const hex = CHAT_BUBBLE_HEX[color];
  return { '--chat-bubble-me': hex, '--chat-bubble-me-ink': bubbleInk(hex) } as CSSProperties;
}
