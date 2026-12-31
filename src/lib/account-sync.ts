import type { QueryClient } from '@tanstack/react-query';
import { messagesKeys } from '@/lib/message-keys';

/** Same chat id as the room's own read spot. */
export const PUBLIC_CHAT_ID = 'live:global';
export const publicChatReadKey = (account: string) => ['public-chat-badge-read-position', account.toLowerCase()];

/**
 * A chat was read on another device of this account (socket `accountSync`):
 * its unread number goes here too, without waiting for the next poll.
 */
export function applyAccountSync(client: QueryClient, account: string, sync?: { what?: string; chatId?: string } | null) {
  if (sync?.what !== 'chatRead' || !sync.chatId) return;
  if (sync.chatId === PUBLIC_CHAT_ID) {
    void client.invalidateQueries({ queryKey: publicChatReadKey(account) });
    return;
  }
  client.setQueriesData({ queryKey: messagesKeys.conversations() }, (old: unknown) => {
    if (!Array.isArray(old)) return old;
    const at = old.findIndex((c) => (c?.id || c?._id) === sync.chatId && c.unreadCount > 0);
    return at < 0 ? old : old.map((c, i) => (i === at ? { ...c, unreadCount: 0 } : c));
  });
}
