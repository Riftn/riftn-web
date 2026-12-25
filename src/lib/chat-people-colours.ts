import { useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import {
  CHAT_BUBBLE_BASE,
  CHAT_BUBBLE_COLORS,
  CHAT_BUBBLE_HEX,
  PUBLIC_CHAT_BUBBLE_ID,
  getOwnChatBubbleColor,
  setChatBubbleColor,
  type ChatBubbleBase,
  type ChatBubbleColor,
} from './chat-bubble-color';

/**
 * Colours in Public Chat: everyone's name or bubbles in a colour of their own,
 * so a busy chat is easy to follow. How you see it is yours to pick (Off,
 * Names or Bubbles, on this device); with no pick, the Colourful theme starts
 * on Bubbles and every other theme on Off. styles/chat-people-colours.css
 * reads the pick from <html data-chat-colours>, so changing it or the theme
 * never re-renders the chat.
 *
 * Someone's colour is the one they picked (saved on their account), else one
 * worked out from their address. The app does the same (libs/chat-people-colours.ts).
 */
export const CHAT_COLOUR_MODES = ['off', 'names', 'bubbles'] as const;
export type ChatColourMode = (typeof CHAT_COLOUR_MODES)[number];

const STORAGE_KEY = 'riftn.chat.peopleColours';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function readPick(): ChatColourMode | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return (CHAT_COLOUR_MODES as readonly string[]).includes(v ?? '') ? (v as ChatColourMode) : null;
  } catch {
    return null;
  }
}

let pick: ChatColourMode | null = typeof window === 'undefined' ? null : readPick();

function mirror() {
  if (typeof document === 'undefined') return;
  if (pick) document.documentElement.dataset.chatColours = pick;
  else delete document.documentElement.dataset.chatColours;
}
mirror();

export function getChatColourMode(): ChatColourMode {
  if (pick) return pick;
  return typeof document !== 'undefined' && 'colourful' in document.documentElement.dataset ? 'bubbles' : 'off';
}

export function setChatColourMode(mode: ChatColourMode): void {
  pick = mode;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage blocked: the pick lasts for this page only.
  }
  mirror();
  emit();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    pick = readPick();
    mirror();
    fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

export function useChatColourMode(): ChatColourMode {
  return useSyncExternalStore(subscribe, getChatColourMode, () => 'off');
}

export function parseChatColour(raw: unknown): ChatBubbleColor | null {
  return typeof raw === 'string' && (CHAT_BUBBLE_COLORS as readonly string[]).includes(raw) ? (raw as ChatBubbleColor) : null;
}

/** The colour an address gets on its own. Must match the app's. */
export function autoChatColour(address: string | null | undefined): ChatBubbleBase {
  let h = 0x811c9dc5;
  for (const ch of (address || '').toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return CHAT_BUBBLE_BASE[((h ^ (h >>> 15)) >>> 0) % CHAT_BUBBLE_BASE.length];
}

/** What you picked since this page opened: your older lines still carry the colour before it. */
let minePicked: ChatBubbleColor | null | undefined;

/** Pick your own colour (null: automatic). Shows at once; the caller saves it on the account. */
export function setMyChatColour(color: ChatBubbleColor | null): void {
  minePicked = color;
  setChatBubbleColor(PUBLIC_CHAT_BUBBLE_ID, color);
  emit();
}

/** `undefined` until you pick one on this page, `null` once you go back to automatic. */
export function useMyChatColourPick(): ChatBubbleColor | null | undefined {
  return useSyncExternalStore(subscribe, () => minePicked, () => undefined);
}

/** The @assistant's own colour, the same everywhere. */
export const ASSISTANT_CHAT_COLOUR: ChatBubbleColor = 'violet';

/**
 * The colour one line shows, from its sender's address and saved pick. Your
 * own lines pass `mine` (useMyChatColourPick), which wins over both.
 */
export function personChatColour(address: string | null | undefined, saved: unknown, mine?: { pick: ChatBubbleColor | null | undefined } | null): ChatBubbleColor {
  if (mine?.pick) return mine.pick;
  if (mine?.pick === null) return autoChatColour(address);
  return parseChatColour(saved) ?? (mine ? getOwnChatBubbleColor(PUBLIC_CHAT_BUBBLE_ID) : null) ?? autoChatColour(address);
}

/** Paints one line (styles/chat-people-colours.css). Spread onto its row. */
export function personColourProps(color: ChatBubbleColor): { style: CSSProperties; 'data-who-pale'?: '' } {
  const pale = color.endsWith('-light');
  const base = color.replace('-light', '') as ChatBubbleBase;
  return {
    style: {
      '--who': CHAT_BUBBLE_HEX[color],
      '--who-strong': CHAT_BUBBLE_HEX[base],
      '--who-pale': CHAT_BUBBLE_HEX[`${base}-light` as ChatBubbleColor],
    } as CSSProperties,
    ...(pale ? { 'data-who-pale': '' as const } : null),
  };
}
