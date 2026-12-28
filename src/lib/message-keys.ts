import type { QueryClient } from '@tanstack/react-query';
import type { DeHubConversation } from '@/lib/api/dehub';

// Apart from use-messages, which brings the encryption along: a page that only
// mutes a chat needs none of it.

const MESSAGES_BASE_KEY = ['messages'] as const;

export const messagesKeys = {
  all: MESSAGES_BASE_KEY,
  conversations: () => [...MESSAGES_BASE_KEY, 'conversations'] as const,
  conversation: (id: string) => [...MESSAGES_BASE_KEY, 'conversation', id] as const,
  messages: (conversationId: string) => [...MESSAGES_BASE_KEY, 'thread', conversationId] as const,
  head: (conversationId: string) => [...MESSAGES_BASE_KEY, 'head', conversationId] as const,
  userSearch: (query: string) => [...MESSAGES_BASE_KEY, 'userSearch', query] as const,
};

/**
 * The address a conversation's messages are encrypted with. A DM has exactly
 * two participants and the session key is symmetric, so the peer is whoever
 * is not me — for messages they sent and for messages I sent alike. Sources:
 * a virtual `new_0x…`/`0x…` id, the conversations cache, then any sender in
 * the thread cache who is not me.
 */
export function peerAddressForConversation(
  queryClient: QueryClient,
  conversationId: string | null | undefined,
  myAddress: string | null | undefined,
): string | null {
  if (!conversationId) return null;
  if (conversationId.startsWith('new_')) return conversationId.slice(4).toLowerCase();
  if (/^0x[0-9a-fA-F]{40}$/.test(conversationId)) return conversationId.toLowerCase();
  const me = (myAddress || '').toLowerCase();

  for (const [, data] of queryClient.getQueriesData<DeHubConversation[]>({ queryKey: messagesKeys.conversations() })) {
    const conv = data?.find((c) => (c.id || (c as any)._id) === conversationId);
    if (!conv) continue;
    const addr =
      conv.otherUser?.address ||
      conv.participants?.find((p) => p.address && p.address.toLowerCase() !== me)?.address;
    if (addr) return addr.toLowerCase();
  }

  const thread = queryClient.getQueryData<any>(messagesKeys.messages(conversationId));
  for (const page of thread?.pages ?? []) {
    for (const m of page?.items ?? []) {
      const a = m?.sender?.address?.toLowerCase();
      if (a && a !== me) return a;
    }
  }
  return null;
}
