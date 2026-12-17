/**
 * A group, channel or community chat opened inside Chat, beside DMs and the
 * public chat. The message list and composer are the community chat itself
 * (CommunityChat), so the chat tab on the community page and this pane are
 * one piece of code: a change to one is a change to both.
 */

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import Images from '@/components/ui/cut-icons/images';
import { ExternalLink, Image as ImageIcon, Palette } from 'lucide-react';
import { ChatBubbleColorDrawer } from '@/components/app/chat/ChatBubbleColorDrawer';
import ArrowLeft from '@/components/ui/cut-icons/back';
import Users from '@/components/ui/cut-icons/communities';
import Megaphone from '@/components/ui/cut-icons/advertising';
import { CommunityChat } from '@/components/app/communities/CommunityChat';
import { useIsCommunityMember, isMembershipLoading, type Community } from '@/hooks/use-communities';
import { isEffectivelyActive } from '@/hooks/use-community-admin';
import { communityKindOf } from '@/lib/community-kinds';
import { storageImage, deviceWidth } from '@/lib/media-url';
import { useChatPrefs } from '@/hooks/use-chat-prefs';
import { roomChatId } from '@/lib/api/dehub/chat-prefs';
import { useAuth } from '@/contexts/AuthContext';
import { ChatBackgroundEditor, ChatBackgroundLayer } from '@/components/app/chat/ChatBackground';

import { formatCount } from '@/lib/format-count';
import { typingLine, useRoomTypers } from '@/lib/community-typing';

const ChatMediaSheet = lazy(() => import('@/components/app/chat/ChatMediaSheet').then((m) => ({ default: m.ChatMediaSheet })));
export function RoomChatPane({ community, onBack, headerActions }: {
  community: Community;
  onBack: () => void;
  /** Window controls (minimise/close) when shown in the desktop chat window. */
  headerActions?: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const membershipQuery = useIsCommunityMember(community.id);
  const membership = membershipQuery.data;
  const isMember = isEffectivelyActive(membership);
  const kind = communityKindOf(community);
  const KindIcon = kind === 'channel' ? Megaphone : Users;
  const pageUrl = `/app/communities/${community.slug}`;
  // Your own photo behind this chat. Only you see it.
  const { isAuthenticated, walletAddress } = useAuth();
  // "Araf is typing…" in place of the member count while someone types.
  const typingText = typingLine(useRoomTypers(community.id, walletAddress), t);
  const { byId: chatPrefs, update: updateChatPref } = useChatPrefs();
  const prefId = roomChatId(community.id);
  const background = chatPrefs.get(prefId)?.background ?? null;
  const [editingBackground, setEditingBackground] = useState(false);
  const [bubbleColorOpen, setBubbleColorOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  // Stays mounted after the first open so closing slides out.
  const [mediaMounted, setMediaMounted] = useState(false);

  return (
    <div data-room-chat-pane={kind} className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 px-2 py-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back', 'Back')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => navigate(pageUrl)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-0.5 text-left hover:bg-white/[0.04]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-avatar bg-white/[0.08]">
            {community.avatar_url
              ? <img src={storageImage(community.avatar_url, deviceWidth(36))} alt="" className="h-full w-full object-cover" />
              : <KindIcon className="h-5 w-5 text-white/80" />}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-white">{community.name}</span>
            <span className="block truncate text-xs text-zinc-500" data-group-typing={typingText ? '' : undefined} aria-live="polite">
              {typingText ?? t('communities.chat.paneMembers', { defaultValue: '{{formattedCount}} members', count: community.member_count ?? 0, formattedCount: formatCount(community.member_count ?? 0) })}
            </span>
          </span>
        </button>
        {isAuthenticated && !headerActions && (
          <button
            type="button"
            data-room-chat-background
            onClick={() => setEditingBackground(true)}
            title={t('chatBackground.menu', 'Background')}
            aria-label={t('chatBackground.menu', 'Background')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
        )}
        {isAuthenticated && !headerActions && (
          <button
            type="button"
            data-room-chat-bubble-color
            onClick={() => setBubbleColorOpen(true)}
            title={t('chatBubble.title')}
            aria-label={t('chatBubble.title')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <Palette className="h-4 w-4" />
          </button>
        )}
        {isAuthenticated && (
          <button
            type="button"
            data-room-chat-media
            onClick={() => { setMediaMounted(true); setMediaOpen(true); }}
            title={t('chatMedia.title', 'Chat media')}
            aria-label={t('chatMedia.title', 'Chat media')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-white"
          >
            <Images className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate(pageUrl)}
          title={t('communities.chat.openPage', 'Open the community page')}
          aria-label={t('communities.chat.openPage', 'Open the community page')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.06] hover:text-white"
        >
          <ExternalLink className="h-4 w-4" />
        </button>
        {headerActions}
      </div>
      <div className="relative isolate min-h-0 flex-1">
        <ChatBackgroundLayer background={background} />
        <CommunityChat
          key={community.id}
          fill
          communityId={community.id}
          community={community}
          membership={membership}
          isMember={isMember}
          membershipLoading={isMembershipLoading(membershipQuery)}
          onJoin={() => navigate(`${pageUrl}?tab=chat`)}
          onLeave={onBack}
          typingInHeader
        />
      </div>
      <ChatBackgroundEditor
        open={editingBackground}
        onOpenChange={setEditingBackground}
        current={background}
        onSave={(patch) => updateChatPref(prefId, patch)}
      />
      <ChatBubbleColorDrawer chatId={prefId} open={bubbleColorOpen} onOpenChange={setBubbleColorOpen} />
      {mediaMounted && (
        <Suspense fallback={null}>
          <ChatMediaSheet open={mediaOpen} onOpenChange={setMediaOpen} communityId={community.id} />
        </Suspense>
      )}
    </div>
  );
}
