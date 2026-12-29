/**
 * Chat Inbox Dock
 * ===============
 * The desktop Messages window. Same floating panel as a docked DM, opened on
 * the inbox: Public Chat, your groups and every direct message in one list,
 * pinned first and then newest first, with the Messages page's own rows. A row opens that chat inside the
 * window and the back arrow returns to the list, so moving between chats never
 * closes it. Loaded only once the window is opened.
 */

import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ChatLinesLoading, ThreadLoading } from '@/components/app/chat/ChatLoading';
import { useTranslation } from 'react-i18next';
import { Minus } from 'lucide-react';
import X from '@/components/ui/cut-icons/close';
import Search from '@/components/ui/cut-icons/search';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { usePendingDeletes } from '@/lib/undoable-delete';
import { useConversations } from '@/hooks/use-messages';
import { useMinimizedChats } from '@/hooks/use-minimized-chats';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { isArchived, useChatPrefs } from '@/hooks/use-chat-prefs';
import { useUserCommunities, type Community } from '@/hooks/use-communities';
import { usePublicChatUnreadCount } from '@/hooks/use-public-chat-unread';
import { usePublicChatLastLine, useRoomChatSummaries } from '@/hooks/use-room-chat-summaries';
import { CHAT_INBOX_DOCK_ID, closeChatInbox, registerChatInboxMinimize } from '@/hooks/use-chat-inbox-dock';
import { chatsFromMemberships } from '@/lib/community-kinds';
import { roomChatId } from '@/lib/api/dehub/chat-prefs';
import { chatTime, chatTimes, publicChatAt, sortChats } from '@/lib/chat-list-order';
import { roomPreviewLine } from '@/lib/room-chat-read';
import { formatTimeAgo } from '@/lib/feed-utils';
import { conversationIdentity } from '@/lib/conversation-identity';
import type { DeHubConversation } from '@/lib/api/dehub';
import dehubLogo from '@/assets/dehub-logo.png';
import chatBubbleIcon from '@/assets/icons/chat-bubble.webp';
import { ConversationItem } from '@/pages/app/MessagesPage';
import { UnreadCountChip } from './UnreadCountChip';
import { GroupChatRow } from './GroupChatRow';
import { DockWindow } from './DmDock';
import { DirectMessageChat } from './DirectMessageChat';
import { PublicChat } from './PublicChat';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';

const RoomChatPane = lazy(() => import('./RoomChatPane').then(m => ({ default: m.RoomChatPane })));

type View =
  | { kind: 'list' }
  | { kind: 'public' }
  | { kind: 'dm'; conversation: DeHubConversation }
  | { kind: 'room'; community: Community };

/** A group is found by its name or its @name, as on the Messages page. */
function groupMatches(c: { name: string; slug?: string | null }, query: string) {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  return c.name.toLowerCase().includes(q) || (c.slug || '').toLowerCase().includes(q);
}

const lastActivity = (c: DeHubConversation) => c.lastMessage?.createdAt || c.updatedAt || '';

function ChatInboxPanel() {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const { addChat, removeChat, chats } = useMinimizedChats();
  const minimized = chats.some(c => c.id === CHAT_INBOX_DOCK_ID);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 300);
  const searching = !!query.trim();

  const close = useCallback(() => {
    removeChat(CHAT_INBOX_DOCK_ID);
    closeChatInbox();
  }, [removeChat]);
  const minimize = useCallback(() => {
    addChat({ id: CHAT_INBOX_DOCK_ID, type: 'dm', title: t('nav.messages'), avatar: chatBubbleIcon });
  }, [addChat, t]);
  useEffect(() => {
    registerChatInboxMinimize(minimize);
    return () => registerChatInboxMinimize(null);
  }, [minimize]);
  const toList = useCallback(() => setView({ kind: 'list' }), []);

  const { conversations, isLoading, isError, refetch } = useConversations(debounced);
  const { byId: chatPrefs } = useChatPrefs();
  const { data: memberships } = useUserCommunities();
  const groups = useMemo(() => {
    const all = chatsFromMemberships(memberships, id => !!chatPrefs.get(roomChatId(id))?.listedAt);
    return searching ? all.filter(c => groupMatches(c, query)) : all;
  }, [memberships, chatPrefs, searching, query]);
  const roomSummaries = useRoomChatSummaries(groups.map(c => c.id), walletAddress);
  const pendingDeletes = usePendingDeletes();
  const dms = useMemo(() => (conversations || [])
    .filter(c => !pendingDeletes.has(c.id) && !c.isRequest && (searching || !isArchived(chatPrefs.get(c.id), c.lastMessage?.createdAt))),
  [conversations, pendingDeletes, chatPrefs, searching]);

  const publicUnread = usePublicChatUnreadCount();
  const publicLastLine = usePublicChatLastLine(true);
  const publicPreview = publicLastLine ? roomPreviewLine(publicLastLine, walletAddress || '', (key, options) => t(key, options)) : '';
  const showPublic = !searching || t('publicChat.title').toLowerCase().includes(query.trim().toLowerCase());

  const controls = (
    <>
      <Button aria-label={t('stages.minimize')} variant="ghost" size="icon" onClick={minimize} className="h-8 w-8 shrink-0 text-[color-mix(in_srgb,currentColor_60%,transparent)] hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)]">
        <Minus className="h-4 w-4" />
      </Button>
      <Button aria-label={t('common.close')} variant="ghost" size="icon" onClick={close} className="h-8 w-8 shrink-0 text-[color-mix(in_srgb,currentColor_60%,transparent)] hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)]">
        <X className="h-4 w-4" />
      </Button>
    </>
  );

  if (minimized) return null;

  let body: React.ReactNode;
  if (view.kind === 'dm') {
    body = (
      <Suspense fallback={<ThreadLoading />}>
        <DirectMessageChat key={conversationIdentity(view.conversation)} dock dockBack conversation={view.conversation} onBack={toList} headerActions={controls} />
      </Suspense>
    );
  } else if (view.kind === 'public') {
    body = <PublicChat onBack={toList} phoneB headerActions={controls} />;
  } else if (view.kind === 'room') {
    body = (
      <Suspense fallback={<ChatLinesLoading size="room" />}>
        <RoomChatPane key={view.community.id} community={view.community} onBack={toList} headerActions={controls} />
      </Suspense>
    );
  } else {
    // Pinned first, then newest message first, whatever kind of chat it is.
    // The first load shows only the spinner, so rows never shuffle into place.
    const publicRow = () => (
      <button
        key="public"
        type="button"
        onClick={() => setView({ kind: 'public' })}
        data-chat-list-row
        className="flex w-full items-center gap-3 border-t border-white/[0.07] text-left transition-colors hover:bg-white/[0.04]"
      >
        <span data-keep-dark className="flex h-12 w-12 shrink-0 items-center justify-center rounded-avatar bg-black">
          <img src={dehubLogo} alt="" className="h-8 w-8 object-contain" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-semibold text-white">{t('publicChat.title')}</span>
            {publicLastLine && <span className="ml-auto shrink-0 text-sm tabular-nums text-zinc-500">{formatTimeAgo(publicLastLine.created_at)}</span>}
            {publicUnread > 0 && <UnreadCountChip count={publicUnread} className={publicLastLine ? 'ml-0.5' : 'ml-auto'} />}
          </span>
          {publicPreview
            ? <span className={`block truncate text-sm text-white ${publicUnread > 0 ? 'font-bold' : 'font-normal'}`}>{publicPreview}</span>
            : <span className="block truncate text-sm text-zinc-500">{t('publicChat.subtitle')}</span>}
        </span>
      </button>
    );
    const rows = isLoading && !searching ? [] : sortChats([
      ...(showPublic ? [{ pinnedAt: 0, lastAt: publicChatAt(publicLastLine?.created_at), render: publicRow }] : []),
      ...groups.map(chat => ({
        pinnedAt: chatTime(chatPrefs.get(roomChatId(chat.id))?.pinnedAt),
        lastAt: chatTime(roomSummaries[chat.id]?.last?.created_at) || chatTimes.get(walletAddress, chat.id) || chatTime(chat.joined_at, chat.created_at),
        render: () => (
          <GroupChatRow
            key={chat.id}
            community={chat}
            pref={chatPrefs.get(roomChatId(chat.id))}
            summary={roomSummaries[chat.id]}
            me={walletAddress || ''}
            reactions={chatPrefs.get(roomChatId(chat.id))?.reactions}
            onClick={() => setView({ kind: 'room', community: chat })}
          />
        ),
      })),
      ...dms.map(conversation => ({
        pinnedAt: chatTime(chatPrefs.get(conversation.id)?.pinnedAt),
        lastAt: chatTime(lastActivity(conversation)),
        render: () => (
          <ConversationItem
            key={conversation.id}
            conversation={conversation}
            isSelected={false}
            pref={chatPrefs.get(conversation.id)}
            reactions={chatPrefs.get(conversation.id)?.reactions}
            onClick={() => setView({ kind: 'dm', conversation })}
            onDelete={() => setView({ kind: 'dm', conversation })}
            onBlock={() => setView({ kind: 'dm', conversation })}
          />
        ),
      })),
    ]);
    body = (
      <div data-chat-inbox-dock className="flex h-full min-h-0 flex-col text-white">
        <div data-chat-header className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-2">
          <h2 className="min-w-0 flex-1 truncate pl-1 text-sm font-semibold">{t('nav.messages')}</h2>
          {controls}
        </div>
        <div className="px-3 pt-2.5 pb-1.5">
          <label className="flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3">
            <Search className="h-4 w-4 shrink-0 opacity-60" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('messages.searchConversations')}
              aria-label={t('messages.searchConversations')}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[color-mix(in_srgb,currentColor_50%,transparent)]"
            />
          </label>
        </div>
        <div data-chat-list-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain [&_[data-chat-list-row]]:px-3 [&_[data-chat-list-row]]:py-2.5">
          {rows.map(row => row.render())}
          {isLoading && dms.length === 0 && <PageRowsLoading rows={5} round className="px-3 py-2.5" />}
          {!isLoading && isError && dms.length === 0 && groups.length === 0 && <LoadFailed onRetry={refetch} />}
          {!isLoading && !isError && dms.length === 0 && groups.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-zinc-500">{t('messages.noConversationsYet')}</p>
          )}
        </div>
      </div>
    );
  }

  return <DockWindow chatId={CHAT_INBOX_DOCK_ID}>{body}</DockWindow>;
}

export function ChatInboxDock() {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return null;
  return <ChatInboxPanel />;
}
