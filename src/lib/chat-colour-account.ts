import { apiCall, getAuthToken } from '@/lib/api/dehub';
import { PUBLIC_CHAT_BUBBLE_ID, getOwnChatBubbleColor, type ChatBubbleColor } from './chat-bubble-color';
import { parseChatColour, setMyChatColour } from './chat-people-colours';

type Answer = { result?: { color?: unknown } };

/** Bring a colour picked on another device onto this one. */
export async function loadMyChatColour(): Promise<void> {
  if (!getAuthToken()) return;
  const before = getOwnChatBubbleColor(PUBLIC_CHAT_BUBBLE_ID);
  const res = await apiCall<Answer>('/api/livechat/my-color', { requiresAuth: true }).catch(() => null);
  const saved = parseChatColour(res?.result?.color);
  // A pick made while this was loading wins.
  if (saved && saved !== before && getOwnChatBubbleColor(PUBLIC_CHAT_BUBBLE_ID) === before) setMyChatColour(saved);
}

/** Show the pick at once and save it on the account, so everyone sees it. Signed out it stays on this device. */
export async function pickMyChatColour(color: ChatBubbleColor | null): Promise<void> {
  setMyChatColour(color);
  if (!getAuthToken()) return;
  await apiCall<Answer>('/api/livechat/my-color', { method: 'PUT', body: { color }, requiresAuth: true });
}
