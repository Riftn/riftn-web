import { createPortal } from 'react-dom';
import { useSharedIn } from '@/hooks/use-shared-in';
import { groupShareKey } from '@/lib/shared-in';
import { ChatLinesLoading } from '@/components/app/chat/ChatLoading';
import { outsideImage } from '@/lib/outside-image';
import { useTranslation as _useCopy } from 'react-i18next';
import { useHoldBottomNav } from '@/lib/bottom-nav-hold';
import { useSwipeReply } from '@/hooks/use-swipe-reply';
import { useDoubleTap } from '@/hooks/use-double-tap';
import { chatDoubleTapEmoji } from '@/lib/double-tap-reaction';
import { dblClickReact } from '@/lib/dblclick-reply';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useDraftState } from '@/hooks/use-draft-state';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { spanText } from '@/lib/short-span';
/**
 * Community Chat
 * ===============
 * Full chat UI for community members. Matches SidebarChat style exactly.
 * Supports text, emoji, GIF, replies, and reactions.
 *
 * Moderation state (pinning, delete rights, mutes, slow mode, media rights) is
 * derived from useCommunityAbilities — a mirror of the server's rules, so every
 * control the database would refuse simply does not render. The server stays
 * the authority: nothing here is a security boundary.
 */

import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, Fragment, lazy, Suspense, useContext, type ReactElement } from 'react';
import { walledRow } from '@/components/ErrorBoundary';
import { CozyDayPill, cozyDayKey } from '../chat/CozyDayPill';
import { UnreadMarker, UnreadJumpButton } from '../chat/UnreadJump';
import type { UnreadAnchor } from '@/lib/chat-unread-anchor';
import { anchorFromReadSpot, countFromLine, newestLineOnScreen, spotBefore } from '@/lib/chat-read-position';
import { useChatPrefs } from '@/hooks/use-chat-prefs';
import { useChatReadPosition } from '@/hooks/use-chat-read-position';
import { glideToBottom } from '@/lib/chat-lines-below';
import { roomChatId } from '@/lib/api/dehub/chat-prefs';
import { holderGateOf, runHolderCheck } from '@/hooks/use-holder-gate';
import { useQueryClient } from '@tanstack/react-query';
import { markCommunityChatSeen, COMMUNITY_CHAT_SEEN_INTERVAL_MS } from '@/lib/community-chat-notify';
import { useRoomChatReading } from '@/hooks/use-room-chat-summaries';
import { InlineEmoji } from '@/components/app/emoji/EmojiText';
import { Loader2, SmilePlus, CornerDownRight, Pin, PinOff, ImagePlus, Wrench } from "lucide-react";
import Reply from "@/components/ui/cut-icons/reply";
import Pencil from "@/components/ui/cut-icons/edit";
import Check from "@/components/ui/cut-icons/check";
import Trash2 from "@/components/ui/cut-icons/delete";
import MicOff from "@/components/ui/cut-icons/mic-off";
import Megaphone from "@/components/ui/cut-icons/advertising";
import { communityKindOf, isPublicChatCommunity } from "@/lib/community-kinds";
import { GroupCallButtons } from "@/components/app/chat/calls/GroupCallButtons";
import Ban from "@/components/ui/cut-icons/blocked";

import Send from "@/components/ui/cut-icons/send";
import X from "@/components/ui/cut-icons/close";
import Search from "@/components/ui/cut-icons/search";

import { NoteRecordButton } from '../chat/NoteRecordButton';
import { RoundVideoNote } from '../chat/RoundVideoNote';
import { VIDEO_NOTE_MESSAGE_TYPE } from '@/lib/video-note';
import { VOICE_RECORDING_SECONDS } from '@/lib/voice-recording';
import { voiceRecordingFile } from '@/lib/voice-recording';
import { VoiceWaveformPlayer } from '../chat/VoiceWaveformPlayer';
import { supabase } from '@/integrations/supabase/client';
import { getAuthToken, uploadChatImage } from '@/lib/api/dehub';
import { ensureFreshToken } from '@/lib/api/dehub/core';
import { PUBLIC_CHAT_IMAGE_TYPES, PUBLIC_CHAT_IMAGE_MAX_SIZE } from '@/lib/public-chat-media';
import { toast } from 'sonner';
import { readTerm } from './useGroupBoost';
import { NameBadge } from '@/components/app/NameBadge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { CHAT_MENU_CONTENT } from '@/components/app/chat/ChatOptionsMenu';
import Plus from '@/components/ui/cut-icons/add';
import { ChatTextSizeButton } from '@/components/app/chat/ChatTextSizeButton';
import { ChatSearchBar, ChatSearchPanel, ChatSearchPill, rememberChatSearch, useChatSearch, type ChatSearchPerson, type ChatSearchSource } from '@/components/app/chat/ChatSearch';
import { searchCommunityChat } from '@/lib/community-chat-search';
import { SEARCH_FILTERS } from '@/lib/community-search-filters';
import { ChatLinkTextarea } from '@/components/app/chat/ChatLinkTextarea';
import { gifLink, pastedGif } from '@/lib/pasted-gif';
import { useSaveGifAction } from '../chat/SavedGifs';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { AppState } from '@/components/app/AppState';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EmojiGifPicker } from '../chat/EmojiGifPicker';
import { GroupGiftCard } from '../chat/GroupGiftCard';
import { GROUP_GIFT_MESSAGE_TYPE, groupGiftId, lineWords } from '@/lib/group-gift';
import { useAppTokensEnabled } from '@/hooks/use-app-tokens';
import GiftIcon from '@/components/ui/cut-icons/gifts';
import { UserMentionDropdown } from '@/components/app/mentions';
import { useMention } from '@/hooks/use-mention';
import { formatTimeAgo } from '@/lib/feed-utils';
import { useAuth } from '@/contexts/AuthContext';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, chatPhoto } from '@/lib/media-url';
import { useCommunityChat, type CommunityChatMessage } from '@/hooks/use-community-chat';
import { useOlderLines } from '@/hooks/use-older-lines';
import { landOnUnread } from '@/lib/land-on-unread';
import { keepRows } from '@/lib/kept-rows';
import { DehubLinkEmbeds, useDehubLinks } from '@/components/app/cards/DehubLinkEmbedsLazy';
import { useCommunityAbilities } from '@/hooks/use-community-admin';
import type { Community, CommunityMember } from '@/hooks/use-communities';
import { DeleteMessageDialog, type DeleteScope } from '@/components/app/chat/DeleteMessageDialog';
import { MemberActionsDialog } from './manage/MemberActionsDialog';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { useNavigate } from 'react-router-dom';
import { CatchUpSubmenu, runCatchUp } from '@/components/app/communities/CatchUpMenu';
import { isCatchUpCommand } from '@/lib/community-recap';
import { CHAT_LIMIT, PREVIEW_LIMIT, messagePreview, toolCopy } from '@/lib/community-tools';
import { CommunityChatTools } from './CommunityChatTools';
import { outgoing, quoteDraft, roomLabels } from '@/lib/community-extras';
import { TranslatableText, SharedTranslationContext } from '../TranslatableText';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { MarkdownText } from '@/lib/markdown';
import { CommunityBlock } from './CommunityBlock';
import { ASSISTANT_AVATAR as assistantAvatar } from '@/lib/assistant';
import Sparkles from "@/components/ui/cut-icons/assistant";




import { QUICK_CHAT_REACTIONS } from '@/components/app/chat/reaction-options';
import { pushRecent, recentFirst } from '@/lib/emoji';
import { MoreReactionsButton } from '@/components/app/chat/MoreReactionsButton';
import { ChatHoldSheet, isTouchHold, type ChatHoldAction } from '@/components/app/chat/ChatHoldSheet';
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import { menuIcons, messageMenuMeta, keepBrowserMenu } from '@/components/app/chat/message-menu-kit';
import { useHoldMenu } from '@/hooks/use-hold-menu';
import { canLinkMessage, chatMessageLink, copyChatMessageLink, copyLinkLabel, useLinkedMessage } from '@/lib/chat-message-link';
import { publicRoom } from '@/lib/community-sessions';
import { canRespondToChoices, parseChoices } from '@/lib/community-choices';
import { CommunityChoices } from './CommunityChoices';
import { personName } from '@/lib/person-name';

/** "Forever" mutes are stored as a date far in the future rather than as null. */
const FOREVER_YEAR = 9000;

/**
 * A text message with its Riftn links carded. A shared community or invite
 * leads and the words follow, matching the DM bubble and the app; before this
 * the channel printed an invite as a lone 🔗 with nothing behind it.
 */
/** Phone: drag a line left to reply to it, like Public Chat and DMs. */
function SwipeReplyRow({ onReply, onDoubleTap, children }: { onReply?: () => void; onDoubleTap?: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useSwipeReply(ref, onReply);
  // Phone double tap: the reaction picked in Settings > Appearance.
  const doubleTap = useDoubleTap(onDoubleTap);
  return <div ref={ref} {...doubleTap} style={onDoubleTap ? { touchAction: 'manipulation' } : undefined}>{children}</div>;
}

const CommunityMessageBody = walledRow(function CommunityMessageBody({ content }: { content: string }) {
  const { links, displayText } = useDehubLinks(content);
  const { i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const copy = toolCopy(i18n.language);
  return (
    <>
      {links.length > 0 && (
        <div className="w-[288px] max-w-full mb-1 [&>*:first-child]:!mt-1">
          <DehubLinkEmbeds links={links} compact />
        </div>
      )}
      {displayText.trim() && (
        <TranslatableText text={expanded ? displayText : messagePreview(displayText)} className="chat-body text-sm leading-5 text-zinc-100 whitespace-pre-wrap [overflow-wrap:anywhere]" as="p" />
      )}
      {displayText.length > PREVIEW_LIMIT && (
        <button type="button" className="text-sm font-medium underline" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>{expanded ? copy.less : copy.more}</button>
      )}
    </>
  );
}, (props) => props.content, 'CommunityMessage');

/** mm:ss once we are past a minute, plain seconds below it. */
function formatCountdown(seconds: number): string {
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${mins}:${String(rest).padStart(2, '0')}`;
  }
  return spanText({ second: seconds });
}

// Buy alert card imported from shared component
import { BuyAlertCard } from '../chat/BuyAlertCard';
import { useBuyBotHidden } from '@/hooks/use-buy-bot-hidden';
import { SendStatus } from '@/components/app/chat/SendStatus';
import { profilePath } from '@/lib/profile-path';
import { CommunityPinBar } from './CommunityPinBar';
import { CommunityPinsPanel } from './CommunityPinsPanel';
import { typingLine, useAnnounceTyping, useRoomTypers } from '@/lib/community-typing';
import { BoldText, stripBold } from '@/lib/bold-markup';
import { chatBubbleVars, openBubblePicker, useChatBubbleColor } from '@/lib/chat-bubble-color';
import '@/styles/chat-bubble-look.css';
import { shortDayTime } from '@/lib/short-date';

const GroupGiftSheet = lazy(() => import('../chat/GroupGiftSheet'));

function ChatAvatar({ src, address, name }: { src?: string | null; address?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const [cdnFailed, setCdnFailed] = useState(false);
  const cdnUrl = address ? buildAvatarCdnFallbackUrl(address, src ?? undefined) : undefined;
  const activeSrc = failed ? cdnUrl : (src ?? undefined);
  return (
    <Avatar className="w-7 h-7">
      {activeSrc && !cdnFailed && (
        <AvatarImage
          src={activeSrc}
          onError={() => failed ? setCdnFailed(true) : setFailed(true)}
        />
      )}
      <AvatarFallback className="bg-zinc-700 text-white text-[10px] font-medium">
        {name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

const ChatReactions = walledRow(function ChatReactions({
  reactions,
  currentUserAddress,
  onReact,
  onRemoveReaction,
  messageId,
}: {
  reactions: Record<string, string[]>;
  currentUserAddress?: string;
  onReact: (id: string, emoji: string) => void;
  onRemoveReaction: (id: string, emoji: string) => void;
  messageId: string;
}) {
  const entries = Object.entries(reactions).filter(([, addrs]) => addrs.length > 0);
  if (entries.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-0.5 mt-0.5">
      {entries.map(([emoji, addresses]) => {
        const mine = currentUserAddress
          ? addresses.some((a) => a.toLowerCase() === currentUserAddress.toLowerCase())
          : false;
        return (
          <button
            aria-pressed={mine}
            key={emoji}
            onClick={() => mine ? onRemoveReaction(messageId, emoji) : onReact(messageId, emoji)}
            className={`group/reaction inline-flex items-center gap-0.5 text-[10px] px-1 py-0.5 rounded-md border transition-colors ${
              mine
                ? 'border-white/30 bg-white/10 text-white'
                : 'border-zinc-700 bg-zinc-800/50 text-zinc-400 hover:border-zinc-600'
            }`}
          >
            <span className="text-xs inline-flex items-center"><InlineEmoji value={emoji} className="h-4 m-0" /></span>
            {mine ? (
              <>
                <span className="group-hover/reaction:hidden">{addresses.length}</span>
                <X className="w-2.5 h-2.5 hidden group-hover/reaction:block text-white" />
              </>
            ) : (
              <span>{addresses.length}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}, (props) => props.reactions, 'ChatReactions');

interface CommunityChatProps {
  communityId: string;
  community: Community;
  membership: CommunityMember | null | undefined;
  isMember: boolean;
  /** Membership is still being read: show neither the join prompt nor the message box yet. */
  membershipLoading?: boolean;
  /** The chat is the tab on screen. Defaults to true for a chat shown on its own. */
  active?: boolean;
  /** Joins the community: the "join to chat" bar calls it. */
  onJoin?: () => void;
  joining?: boolean;
  /** Fill the parent's height (the chat opened inside Chat) instead of the community tab's fixed size. */
  fill?: boolean;
  /** Back to the chat list (the chat opened inside Chat). "Mark unread from here" goes back too. */
  onLeave?: () => void;
  /** The parent shows "Araf is typing…" under the chat's name, so the chat itself doesn't. */
  typingInHeader?: boolean;
  /** The page's top bar slot: call, search, text size and + sit there instead of a row of their own (community page). */
  toolbarHost?: HTMLElement | null;
}

/** History pages (50 lines each) a chat may pull in at open to reach where you left off. */
const MAX_READ_SPOT_PAGES = 10;

/** Older lines drawn in one go while scrolling back. A whole page at once held a phone up for half a second. */
const LINES_AT_ONCE = 20;

export function CommunityChat({ communityId, community, membership, isMember, membershipLoading = false, active = true, onJoin, joining, fill = false, onLeave, typingInHeader = false, toolbarHost = null }: CommunityChatProps) {
  const { t: _copy, i18n } = _useCopy();
  const bubbleColor = useChatBubbleColor(roomChatId(communityId));
  const [noteRecording, setNoteRecording] = useState(false);
  const [newMessage, setNewMessage] = useSurfaceDraft("components/app/communities/CommunityChat.tsx:newMessage", '', communityId);
  const [replyTo, setReplyTo] = useDraftState<CommunityChatMessage | null>(`community:${communityId}:reply`, null);
  const [cleanOnSend, setCleanOnSend] = useDraftState<boolean>(`community:${communityId}:clean`, false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editInitial, setEditInitial] = useState('');
  const [editText, setEditText] = useDraftState(editingId ? `chat:edit:${editingId}` : null, editInitial);
  const commitDraftEdit = async (id: string) => {
    if (!editText.trim()) return;
    try {
      const result = await editMessage(id, editText);
      if (result !== false && setEditText.complete(editText, editText)) setEditingId(current => current === id ? null : current);
    } catch { /* Keep the edit available for retry. */ }
  };

  const [searchQuery, setSearchQuery] = useSurfaceDraft("components/app/communities/CommunityChat.tsx:searchQuery", '', communityId);
  const [showSearch, setShowSearch] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [adminThinking, setAdminThinking] = useState(false);
  const PAGE_SIZE = 15;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const pendingUnread = useRef(new Set<string>());
  const followLatest = useRef(true);
  const [highlight, setHighlight] = useState<{ id: string; nonce: number } | null>(null);
  const [pinPendingId, setPinPendingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CommunityChatMessage | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [slowModeRemaining, setSlowModeRemaining] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const didInitialScrollRef = useRef(false);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingJumpRef = useRef<string | null>(null);
  const prevLastMessageIdRef = useRef<string | null>(null);
  const navigate = useNavigate();
  const { isHidden: buyBotHidden, hide: hideBuyBot } = useBuyBotHidden();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const { user } = useAuth();
  // Holder groups: re-read this member's balance when the chat opens, so a
  // top-up lets them talk again and a sale is caught before they type.
  useEffect(() => {
    if (!active || !isMember || !walletAddress || !holderGateOf(community)) return;
    if (membership?.role === 'owner' || membership?.role === 'admin') return;
    runHolderCheck(communityId, walletAddress).catch(() => { /* the send guard still decides */ });
  }, [active, isMember, walletAddress, communityId, community, membership?.role]);
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Clears this chat's unread number in the Messages list.
  useRoomChatReading(communityId, walletAddress, active && isMember);

  // While the chat is on screen its notification is cleared and new pings are
  // held (lib/community-chat-notify). Re-sent every minute and on return to
  // the tab, so a reader who walks away starts hearing about it again.
  useEffect(() => {
    if (!active || !isAuthenticated || !isMember || !communityId) return;
    const ping = () => {
      if (document.visibilityState !== 'visible') return;
      void markCommunityChatSeen(communityId).then(() =>
        queryClient.invalidateQueries({ queryKey: ['notifications'] }));
    };
    ping();
    const timer = window.setInterval(ping, COMMUNITY_CHAT_SEEN_INTERVAL_MS);
    document.addEventListener('visibilitychange', ping);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', ping);
    };
  }, [active, isAuthenticated, isMember, communityId, queryClient]);

  // @mention autocomplete. The composer already had handles parsed out of the
  // sent text for notifications, but nothing offered suggestions while typing,
  // so a handle only worked if you already knew it letter for letter.
  const mention = useMention({
    inputRef: textareaRef,
    onMentionInsert: (_user, newText) => {
      if (newText.length <= CHAT_LIMIT) setNewMessage(newText);
      else toast.error(toolCopy(i18n.language).long);
    },
  });

  const profileData = user ? {
    handle: user.username,
    name: user.displayName || user.display_name,
    avatarUrl: user.avatarImageUrl || user.avatarUrl || user.avatar_url,
  } : null;

  const abilities = useCommunityAbilities(community, membership);
  const canPinMessages = abilities.can('pin_messages');

  // Who is typing here, and telling the others when I am (Requests 627a12c9).
  const typers = useRoomTypers(active ? communityId : null, walletAddress);
  const typingText = typingLine(typers, _copy);
  const announce = useAnnounceTyping(
    active && isMember && walletAddress ? communityId : null,
    walletAddress ? { address: walletAddress.toLowerCase(), name: personName(profileData) } : null,
  );
  const typedOnce = useRef(false);
  useEffect(() => {
    // A draft restored on open is not someone typing.
    if (!typedOnce.current) { typedOnce.current = true; return; }
    announce.typing(newMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newMessage]);
  const canDeleteAnyMessage = abilities.can('delete_messages');
  const canSendMedia = abilities.can('send_media');
  const canSendMessages = abilities.can('send_messages');
  const canRestrictMembers = abilities.isOwner || abilities.can('restrict_members');
  const [memberActions, setMemberActions] = useState<CommunityMember | null>(null);
  const openMemberActions = useCallback(async (wallet: string, fallback?: () => void) => {
    try {
      const { data } = await withWalletHeader(
        supabase
          .from('community_members')
          .select('*')
          .eq('community_id', community.id)
          .eq('wallet_address', wallet.toLowerCase())
          .maybeSingle(),
        walletAddress,
      );
      const row = data as CommunityMember | null;
      // Same rank rule as the dialog: never the owner, an admin only for the owner.
      if (row && row.role !== 'owner' && (row.role !== 'admin' || abilities.isOwner)) { setMemberActions(row); return; }
    } catch { /* fall through to the profile */ }
    fallback?.();
  }, [community.id, walletAddress, abilities.isOwner]);

  const {
    messages,
    pinnedMessage,
    pinnedMessages,
    isLoading,
    hasOlderMessages, isLoadingOlder, loadOlder, showMessage, showLatest, isHistoryWindow, error: historyError, refreshHistory,
    sendMessage,
    retrySend,
    discardSend,
    editMessage,
    deleteMessage,
    hideMessage,
    setPinned,
    addReaction,
    removeReaction,
  } = useCommunityChat(communityId, { isPrivate: community.is_private });

  // ─── Where you left off ───────────────────────────────────────────────────
  // Saved on the server per chat, so every device opens on the first line you
  // haven't seen, under an "Unread messages" line.
  const readSpot = useChatReadPosition(isAuthenticated && communityId ? roomChatId(communityId) : null);
  const myLowerAddress = walletAddress?.toLowerCase() ?? null;
  const readLines = useMemo(() => messages.map((m) => ({
    id: m.id,
    own: !!myLowerAddress && m.wallet_address?.toLowerCase() === myLowerAddress,
    at: m.created_at,
    // Bot cards have no row of their own to land on.
    skip: !!m.send_state || m.message_type === 'buy_alert' || m.message_type === 'admin_response',
  })), [messages, myLowerAddress]);
  // "Mark unread from here": the chat goes bold in the list with the count
  // from this line, and the next open lands on it.
  const { update: updateChatPref } = useChatPrefs();
  const markUnreadFrom = useCallback((msg: CommunityChatMessage) => {
    const spot = spotBefore({ id: msg.id, at: msg.created_at });
    if (!spot) return;
    readSpot.hold(spot);
    void updateChatPref(roomChatId(communityId), {
      unread: true,
      unreadFrom: { messageId: msg.id, at: new Date(msg.created_at).toISOString(), count: countFromLine(readLines, msg.id) },
    });
    toast.success(_copy('msgMenu.markedUnread', { defaultValue: 'Marked unread from here' }));
    onLeave?.();
  }, [readSpot.hold, updateChatPref, communityId, readLines, _copy, onLeave]);
  const [unreadAnchor, setUnreadAnchor] = useState<UnreadAnchor | null>(null);
  const hasUnreadMarker = useRef(false);
  hasUnreadMarker.current = !!unreadAnchor;
  const [unreadMarkerSeen, setUnreadMarkerSeen] = useState(false);
  const [unreadMarkerAbove, setUnreadMarkerAbove] = useState(false);
  const [unreadBelow, setUnreadBelow] = useState(0);
  const unreadPlacedRef = useRef(false);
  const readSpotPagesRef = useRef(0);
  const readTrackingRef = useRef(false);

  // ─── Slow mode ────────────────────────────────────────────────────────────
  // Owners and admins are exempt server-side, so only plain members see this.
  // The countdown is feedback only — the database raises slow_mode_active on
  // its own clock, so the last-send stamp lives in localStorage purely to keep
  // the timer honest across a reload rather than to gate anything.
  const slowModeSeconds = community?.slow_mode_seconds ?? 0;
  const slowModeApplies = slowModeSeconds > 0 && abilities.role === 'member';
  const slowModeKey = walletAddress && communityId
    ? `community-slow-mode:${communityId}:${walletAddress.toLowerCase()}`
    : null;

  const readSlowModeRemaining = useCallback(() => {
    if (!slowModeApplies || !slowModeKey) return 0;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(slowModeKey);
    } catch {
      return 0;
    }
    const lastSentAt = raw ? Number(raw) : 0;
    if (!Number.isFinite(lastSentAt) || lastSentAt <= 0) return 0;
    const elapsed = (Date.now() - lastSentAt) / 1000;
    return Math.max(0, Math.min(slowModeSeconds, Math.ceil(slowModeSeconds - elapsed)));
  }, [slowModeApplies, slowModeKey, slowModeSeconds]);

  useEffect(() => {
    if (!slowModeApplies) {
      setSlowModeRemaining(0);
      return;
    }
    setSlowModeRemaining(readSlowModeRemaining());
    const timer = window.setInterval(() => {
      setSlowModeRemaining(readSlowModeRemaining());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [slowModeApplies, readSlowModeRemaining]);

  const startSlowModeCountdown = useCallback(() => {
    if (!slowModeApplies || !slowModeKey) return;
    try {
      window.localStorage.setItem(slowModeKey, String(Date.now()));
    } catch {
      // Private mode / storage disabled — the timer just won't survive a reload.
    }
    setSlowModeRemaining(slowModeSeconds);
  }, [slowModeApplies, slowModeKey, slowModeSeconds]);

  const humanisedInterval = useMemo(() => {
    if (slowModeSeconds >= 3600) {
      const hours = Math.round(slowModeSeconds / 3600);
      return hours === 1
        ? t('communities.chat.intervalHour', { defaultValue: '1 hour' })
        : t('communities.chat.intervalHours', { defaultValue: '{{count}} hours', count: hours });
    }
    if (slowModeSeconds >= 60) {
      const minutes = Math.round(slowModeSeconds / 60);
      return minutes === 1
        ? t('communities.chat.intervalMinute', { defaultValue: '1 minute' })
        : t('communities.chat.intervalMinutes', { defaultValue: '{{count}} minutes', count: minutes });
    }
    return slowModeSeconds === 1
      ? t('communities.chat.intervalSecond', { defaultValue: '1 second' })
      : t('communities.chat.intervalSeconds', { defaultValue: '{{count}} seconds', count: slowModeSeconds });
  }, [slowModeSeconds, t]);

  // ─── Why the composer may be closed, in the order the server checks ───────
  const mutedNotice = useMemo(() => {
    const until = abilities.mutedUntil;
    if (!until || until.getFullYear() >= FOREVER_YEAR) {
      return t('communities.chat.muted', { defaultValue: 'You are muted' });
    }
    return t('communities.chat.mutedUntil', {
      defaultValue: 'You are muted until {{until}}',
      until: shortDayTime(until),
    });
  }, [abilities.mutedUntil, t]);

  const readOnlyChannel = communityKindOf(community) === 'channel' && !abilities.isOwner && !abilities.isAdmin;
  const canChoose = canRespondToChoices(
    isAuthenticated && isMember && !abilities.isMuted && canSendMessages, readOnlyChannel, walletAddress,
  );
  const composerNotice: { icon: React.ReactNode; text: React.ReactNode } | null = readOnlyChannel
    ? { icon: <Megaphone className="w-4 h-4" />, text: t('communities.newChat.adminsOnly', { defaultValue: 'Only admins post in this channel.' }) }
    : abilities.isMuted
    ? { icon: <MicOff className="w-4 h-4" />, text: mutedNotice }
    : !canSendMessages
      ? {
          icon: <Ban className="w-4 h-4" />,
          text: t('communities.chat.postingDisabled', { defaultValue: 'Posting is disabled for members here' }),
        }
      : null;

  // Filter by search query (searches content + sender names)
  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => {
      const name = (m.display_name || m.username || '').toLowerCase();
      return m.content?.toLowerCase().includes(q) || name.includes(q);
    });
  }, [messages, searchQuery]);

  // Paginate: show last `visibleCount` messages. When searching, show all matches.
  const displayedMessages = useMemo(() => {
    if (searchQuery.trim()) return filteredMessages;
    if (filteredMessages.length <= visibleCount) return filteredMessages;
    return filteredMessages.slice(filteredMessages.length - visibleCount);
  }, [filteredMessages, visibleCount, searchQuery]);

  const hasMore = !searchQuery.trim() && (filteredMessages.length > displayedMessages.length || hasOlderMessages);

  // Open where you left off: on the "Unread messages" line when there are lines
  // you haven't seen, otherwise at the newest line.
  useLayoutEffect(() => {
    if (didInitialScrollRef.current) return;
    if (messages.length === 0) return;
    if (!readSpot.ready) return;
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return;
    let anchor: UnreadAnchor | null = null;
    if (readSpot.opening && !isHistoryWindow && !searchQuery.trim()) {
      const found = anchorFromReadSpot(readLines, readSpot.opening, hasOlderMessages);
      if (found.kind === 'older') {
        if (readSpotPagesRef.current < MAX_READ_SPOT_PAGES) {
          if (!isLoadingOlder) {
            readSpotPagesRef.current += 1;
            void loadOlder().catch(() => {});
          }
          return;
        }
        const theirs = readLines.filter((l) => !l.own && !l.skip);
        if (theirs.length) anchor = { id: theirs[0].id, ids: theirs.map((l) => l.id), count: theirs.length };
      } else if (found.kind === 'anchor') {
        anchor = found.anchor;
      }
    }
    if (anchor) {
      const index = messages.findIndex((m) => m.id === anchor!.id);
      // Show enough history that the marker and a few lines above it render.
      if (index >= 0) setVisibleCount((c) => Math.max(c, messages.length - index + 3));
      pendingUnread.current = new Set(anchor.ids);
      followLatest.current = false;
      setUnreadAnchor(anchor);
      didInitialScrollRef.current = true;
      prevLastMessageIdRef.current = messages[messages.length - 1]?.id ?? null;
      window.setTimeout(() => { readTrackingRef.current = true; }, 1500);
      return;
    }
    scrollContainer.scrollTop = scrollContainer.scrollHeight;
    didInitialScrollRef.current = true;
    readTrackingRef.current = true;
    prevLastMessageIdRef.current = messages[messages.length - 1]?.id ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, readSpot.ready, hasOlderMessages, isLoadingOlder]);

  /** How many unread lines sit below the fold, and whether the marker is above it. */
  const refreshUnreadJump = useCallback(() => {
    const container = scrollRef.current;
    if (!container || !didInitialScrollRef.current || searchQuery.trim()) return;
    const box = container.getBoundingClientRect();
    const distance = container.scrollHeight - container.clientHeight - container.scrollTop;
    followLatest.current = distance <= 4;
    setShowJumpToLatest(distance > 40);
    const pending = pendingUnread.current;
    if (followLatest.current) pending.clear();
    for (const id of pending) {
      const row = messageRefs.current[id];
      if (row && row.getBoundingClientRect().top >= box.bottom - 4) break;
      pending.delete(id);
    }
    setUnreadBelow(pending.size);
    // Looking for a marker that isn't there reads the whole chat, on every frame of a scroll.
    const marker = hasUnreadMarker.current ? container.querySelector<HTMLElement>('[data-chat-unread-marker]') : null;
    if (!marker) { setUnreadMarkerAbove(false); return; }
    const r = marker.getBoundingClientRect();
    const above = r.bottom < box.top;
    setUnreadMarkerAbove(above);
    if (!above && r.top < box.bottom) setUnreadMarkerSeen(true);
  }, [searchQuery]);

  /** Saves the newest line on screen as where you left off. */
  const reportReadSpot = useCallback(() => {
    const container = scrollRef.current;
    if (!container || !readTrackingRef.current || searchQuery.trim()) return;
    const ids: string[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (!m.send_state && m.created_at) ids.push(m.id);
    }
    const id = newestLineOnScreen(container, ids, (x) => messageRefs.current[x]);
    if (!id) return;
    const line = messages.find((m) => m.id === id);
    if (line) readSpot.report(line.id, line.created_at);
  }, [messages, searchQuery, readSpot.report]);


  const scrollFrame = useRef(0);
  const scheduleScrollWork = useCallback(() => {
    if (scrollFrame.current) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0;
      refreshUnreadJump();
      reportReadSpot();
    });
  }, [refreshUnreadJump, reportReadSpot]);
  useEffect(() => () => {
    cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = 0;
  }, [scheduleScrollWork]);
  // Lines landing while you sit at the bottom are read as they arrive.
  useEffect(() => {
    scheduleScrollWork();
  }, [messages, scheduleScrollWork]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') scheduleScrollWork(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [scheduleScrollWork]);

  // Land on the marker: just under the top edge, the unread lines below it.
  useLayoutEffect(() => {
    if (!unreadAnchor || unreadPlacedRef.current) return;
    const container = scrollRef.current;
    const marker = container?.querySelector<HTMLElement>('[data-chat-unread-marker]');
    if (!container || !marker) return;
    unreadPlacedRef.current = true;
    landOnUnread(container, 8);
    readTrackingRef.current = true;
    scheduleScrollWork();
  }, [unreadAnchor, displayedMessages, scheduleScrollWork]);

  const jumpToUnreadMarker = useCallback(() => {
    const container = scrollRef.current;
    const marker = container?.querySelector<HTMLElement>('[data-chat-unread-marker]');
    if (!container || !marker) return;
    const offset = marker.getBoundingClientRect().top - container.getBoundingClientRect().top;
    container.scrollTo({ top: Math.max(0, container.scrollTop + offset - 8), behavior: 'smooth' });
    setUnreadMarkerSeen(true);
  }, []);

  // Auto-scroll to bottom on new message arrival (only if user is near bottom)
  //
  // The count is derived from where the previous tail sits in the current list,
  // never accumulated one-per-signal. A blind `c + 1` trusts that every firing
  // of this effect means exactly one new message, and anything that makes the
  // last id flip back and forth — an optimistic id swapped for a real one, two
  // messages sharing a timestamp, a refetch reordering the tail — then ratchets
  // the pill up on every render. That is how it reached "602070 new messages".
  // Re-deriving is self-correcting: an id that comes back around scores zero.
  const lastMessageId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!didInitialScrollRef.current) return;
    const scrollContainer = scrollRef.current;
    if (!scrollContainer) return;

    const prevLastId = prevLastMessageIdRef.current;
    const prevIndex = prevLastId ? messages.findIndex((m) => m.id === prevLastId) : -1;
    // Old tail gone (full refetch, or an id swap) — count nothing rather than
    // guess, so the pill can't lie.
    const appended = prevIndex === -1 ? 0 : messages.length - 1 - prevIndex;
    prevLastMessageIdRef.current = lastMessageId ?? null;
    if (appended <= 0) return;

    if (followLatest.current && !isHistoryWindow) {
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
    } else {
      for (const line of readLines.slice(prevIndex + 1)) {
        if (!line.own && !line.skip) pendingUnread.current.add(line.id);
      }
      scheduleScrollWork();
    }
    // `messages` is read but deliberately not a dependency: only a change of
    // tail is a new message, and re-running on every list identity change is
    // exactly the over-firing this guards against.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMessageId]);

  // Jumping to the pinned message: if it sits above the paginated window we
  // widen the window first and finish the jump once its node exists.
  const jumpToMessage = useCallback(async (messageId: string) => {
    const node = messageRefs.current[messageId];
    if (node && !searchQuery.trim()) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight({ id: messageId, nonce: Date.now() });
      return;
    }
    try {
      await showMessage(messageId);
      pendingJumpRef.current = messageId;
      setSearchQuery('');
      setVisibleCount(Math.max(messages.length, 50));
    } catch {
      toast.error(t('common.failedToLoad'));
    }
  }, [showMessage, messages.length, searchQuery, setSearchQuery, t]);

  // Search: the shared chat search (public chat's), reading this chat's table.
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = useState('');
  const [searchPerson, setSearchPerson] = useState<ChatSearchPerson | null>(null);
  const [searchView, setSearchView] = useState<'list' | 'chat'>('list');
  const [activeHit, setActiveHit] = useState(-1);
  const [jumping, setJumping] = useState(false);
  const searchReadable = isAuthenticated || !community.is_private;
  const searchSource = useCallback<ChatSearchSource>(
    (roomId, params) => searchCommunityChat(roomId, params, walletAddress),
    [walletAddress],
  );
  const search = useChatSearch(communityId, showSearch && searchReadable, searchText, searchPerson?.address ?? null, searchSource);
  const showSearchList = showSearch && searchView === 'list';
  const openSearch = useCallback(() => {
    setShowSearch(true);
    setSearchView('list');
    setTimeout(() => searchInputRef.current?.focus(), 100);
  }, []);
  const closeSearch = useCallback(() => {
    setShowSearch(false);
    setSearchText('');
    setSearchPerson(null);
    setSearchView('list');
    setActiveHit(-1);
  }, []);
  const openResult = useCallback(async (index: number) => {
    if (index < 0 || jumping) return;
    let hit = search.results[index];
    if (!hit && search.hasMore) {
      setJumping(true);
      const more = await search.loadMore();
      hit = more[index - search.results.length];
    }
    if (!hit) { setJumping(false); return; }
    rememberChatSearch(searchText);
    searchInputRef.current?.blur();
    setActiveHit(index);
    setSearchView('chat');
    setJumping(true);
    await jumpToMessage(hit.id);
    setJumping(false);
  }, [jumping, search, searchText, jumpToMessage]);

  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending) return;
    const node = messageRefs.current[pending];
    if (!node) {
      // Already inside the rendered window but with no bubble of its own (bot
      // cards) — drop the jump rather than leaving it armed forever.
      if (displayedMessages.some(m => m.id === pending)) pendingJumpRef.current = null;
      return;
    }
    pendingJumpRef.current = null;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlight({ id: pending, nonce: Date.now() });
  }, [displayedMessages]);

  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), 1500);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  const loadEarlier = useCallback(async () => {
    const inHand = messages.length - visibleCount;
    if (inHand > 0) {
      // Never past what is here, or the next page would join by itself when it lands.
      setVisibleCount(c => Math.min(c + LINES_AT_ONCE, messages.length));
      // The next page is read while there are still lines to show.
      if (inHand < LINES_AT_ONCE * 3 && hasOlderMessages && !isLoadingOlder) void loadOlder().catch(() => {});
      return;
    }
    if (isLoadingOlder) return;
    try {
      // What lands joins in one go below, not half with the page and half after it.
      setVisibleCount(messages.length);
      if (await loadOlder()) setVisibleCount(c => c + LINES_AT_ONCE);
    } catch {
      toast.error(t('common.failedToLoad'));
    }
  }, [isLoadingOlder, visibleCount, messages.length, hasOlderMessages, loadOlder, t]);
  const older = useOlderLines(scrollRef, {
    chat: communityId,
    line: '[data-cc-msg]',
    oldest: displayedMessages[0]?.id,
    hasOlder: hasMore,
    // A page on its way does not hold back the lines that are already here.
    loadingOlder: isLoadingOlder && visibleCount >= messages.length,
    loadOlder: loadEarlier,
    near: 100,
    gap: 8,
  });
  const lookForOlder = older.onScroll;

  const takeScrollControl = () => {
    older.onReader();
    if (didInitialScrollRef.current || !messages.length) return;
    didInitialScrollRef.current = true;
    readTrackingRef.current = true;
    prevLastMessageIdRef.current = lastMessageId ?? null;
  };

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    followLatest.current = distanceFromBottom <= 4;
    scheduleScrollWork();
    if (didInitialScrollRef.current) lookForOlder();
  }, [lookForOlder, scheduleScrollWork]);

  const scrollToBottom = useCallback(async () => {
    try {
      await showLatest();
      setSearchQuery('');
      // Folding the loaded history back to one page mid-glide made the list
      // snap; only do it when we were in an old window or a search.
      if (isHistoryWindow || searchQuery.trim()) setVisibleCount(PAGE_SIZE);
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) glideToBottom(el);
      });
      setShowJumpToLatest(false);
    } catch { toast.error(t('common.failedToLoad')); }
  }, [showLatest, setSearchQuery, t, isHistoryWindow, searchQuery]);

  const handleSetPinned = useCallback(async (messageId: string, pinned: boolean) => {
    setPinPendingId(messageId);
    try {
      await setPinned(messageId, pinned);
    } finally {
      setPinPendingId(null);
    }
  }, [setPinned]);

  const handleConfirmDelete = useCallback(async (scope: DeleteScope) => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    setDeletePending(true);
    try {
      if (scope === 'everyone') await deleteMessage(target.id);
      else await hideMessage(target.id);
    } finally {
      setDeletePending(false);
    }
  }, [deleteTarget, deleteMessage, hideMessage]);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const mediaScope = JSON.stringify([communityId, walletAddress]);
  type Selection = { scope: string } & (
    | { type: 'image'; file: File; rest?: File[] }
    | { type: 'gif'; url: string }
  );
  const [selection, setPendingMedia] = useState<Selection | null>(null);
  const pendingMedia = selection?.scope === mediaScope && canSendMedia && isAuthenticated ? selection : null;
  const [photoPreview, setPhotoPreview] = useState<string>();
  useLayoutEffect(() => {
    if (!pendingMedia && selection) setPendingMedia(null);
    if (pendingMedia?.type !== 'image') return;
    const url = URL.createObjectURL(pendingMedia.file);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingMedia, selection]);

  const sendingRef = useRef(false);
  const handleSend = async () => {
    if (sendingRef.current) return;
    if (!isAuthenticated) { openLoginModal(); return; }
    if (slowModeRemaining > 0) return;
    if (pendingMedia) return sendPendingMedia(pendingMedia);
    const trimmed = outgoing(newMessage, cleanOnSend);
    if (!trimmed) return;
    // "catch me up" is never posted: the recap goes to your DMs instead.
    if (isCatchUpCommand(trimmed) && walletAddress && isMember) {
      setNewMessage.complete(newMessage, '');
      void runCatchUp({ communityId, walletAddress, text: trimmed, t: _copy, lang: i18n.language, navigate });
      return;
    }
    const replyToId = replyTo?.id;
    sendingRef.current = true;

    // Detect /admin command
    const adminMatch = trimmed.match(/^\/admin\b\s*(.*)$/i);
    if (adminMatch) {
      const term = await readTerm(communityId).catch(() => null);
      if (!term?.endsAt || Date.parse(term.endsAt) <= Date.parse(term.serverTime)) {
        sendingRef.current = false;
        toast.info(term ? _copy('boost.ask', { defaultValue: 'Boost the group in About to use Assistant Replies' }) : _copy('boost.load', { defaultValue: 'Couldn’t load. Try again' }));
        return;
      }
    }

    let sent = false;
    // The line shows in the chat at once (a small ring until it is stored,
    // Retry on it if it fails), so the box lets go of it straight away.
    if (setNewMessage.complete(newMessage, '')) setReplyTo.complete(replyTo, null);
    try {
      await sendMessage(trimmed, 'text', undefined, replyToId, {
        username: profileData?.handle || undefined,
        displayName: profileData?.name || undefined,
        avatarUrl: profileData?.avatarUrl || undefined,
        badgeBalance: user?.badgeBalance || undefined,
      });
      sent = true;
    } catch {
      // Error handled in hook
    }
    sendingRef.current = false;
    if (!sent) return;
    startSlowModeCountdown();

    if (adminMatch) {
      const prompt = (adminMatch[1] || '').trim();
      if (!prompt) {
        toast.info(_copy("copy.2c7bc98141ec", { defaultValue: "Try: /admin <your question>" }));
        return;
      }
      setAdminThinking(true);
      try {
        const token = await ensureFreshToken();
        const { error } = await supabase.functions.invoke('community-admin-chat', {
          headers: { 'x-dehub-token': token },
          body: {
            communityId,
            prompt,
            askerName: profileData?.name || profileData?.handle || 'Member',
          },
        });
        if (error) throw error;
      } catch (err: any) {
        console.error('[CommunityChat] AI Admin error:', err);
        toast.error(err?.message || _copy("copy.b49ffce28586", { defaultValue: "AI Admin didn't answer" }));
      } finally {
        setAdminThinking(false);
      }
    }
  };


  const handleEmojiSelect = (emoji: string) => {
    setNewMessage(prev => prev.length + emoji.length > CHAT_LIMIT ? prev : prev + emoji);
  };

  const handleGifSelect = (url: string) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (!canSendMedia || slowModeRemaining > 0 || sendingRef.current) return;
    setPendingMedia({ scope: mediaScope, type: 'gif', url });
  };

  // Shared from another app: photos and words wait here until Send.
  useSharedIn(isAuthenticated && canSendMedia ? groupShareKey(communityId) : null, ({ text, files }) => {
    if (text) setNewMessage((prev) => (prev.trim() ? `${prev.trimEnd()}\n${text}` : text).slice(0, CHAT_LIMIT));
    const photos = files.filter((f) => (PUBLIC_CHAT_IMAGE_TYPES as readonly string[]).includes(f.type.toLowerCase()) && f.size <= PUBLIC_CHAT_IMAGE_MAX_SIZE);
    if (photos.length) setPendingMedia({ scope: mediaScope, type: 'image', file: photos[0], rest: photos.slice(1) });
    if (photos.length < files.length) toast.error(t('communities.chat.imageSize', { defaultValue: 'Image must be less than 10MB' }));
  });

  const handleImageFile = (file: File) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (!canSendMedia || slowModeRemaining > 0 || sendingRef.current) return;
    const type = (file.type || '').toLowerCase();
    if (!(PUBLIC_CHAT_IMAGE_TYPES as readonly string[]).includes(type)) {
      toast.error(t('communities.chat.imageType', { defaultValue: 'Send a photo: JPG, PNG, GIF or WebP.' }));
      return;
    }
    if (file.size > PUBLIC_CHAT_IMAGE_MAX_SIZE) {
      toast.error(t('communities.chat.imageSize', { defaultValue: 'Image must be less than 10MB' }));
      return;
    }
    setPendingMedia({ scope: mediaScope, type: 'image', file });
  };

  const sendPendingMedia = async (item: Selection) => {
    if (!canSendMedia || composerNotice || item.scope !== mediaScope || newMessage.length > CHAT_LIMIT) return;
    sendingRef.current = true;
    setImageUploading(true);
    let sending: Selection = item;
    try {
      // GIFs have no caption. Leave any typed draft in the composer.
      const caption = item.type === 'image' ? outgoing(newMessage, cleanOnSend) : '';
      // Several shared photos go one after another; whatever is left after a
      // failure (or a slow mode wait) stays in the box for the next Send.
      for (;;) {
        const first = sending === item;
        const url = sending.type === 'image' ? (await uploadChatImage(sending.file)).url : sending.url;
        // Once uploaded, the chat line owns Retry. Keep only failed uploads here.
        const next: Selection | null = sending.type === 'image' && sending.rest?.length
          ? { scope: item.scope, type: 'image', file: sending.rest[0], rest: sending.rest.slice(1) } : null;
        const sent = sending;
        setPendingMedia(current => current === sent ? next : current);
        await sendMessage(first ? caption : '', sent.type, url, first ? replyTo?.id : undefined, {
          username: profileData?.handle || undefined,
          displayName: profileData?.name || undefined,
          avatarUrl: profileData?.avatarUrl || undefined,
          badgeBalance: user?.badgeBalance || undefined,
        });
        if (first) {
          if (caption) setNewMessage.complete(newMessage, '');
          setReplyTo.complete(replyTo, null);
          startSlowModeCountdown();
        }
        if (!next || slowModeApplies) break;
        sending = next;
      }
    } catch (err: any) {
      if (item.type === 'image') {
        toast.error(err?.message || t('communities.chat.imageFailed', { defaultValue: 'Failed to send photo' }));
      }
    } finally {
      sendingRef.current = false;
      setImageUploading(false);
    }
  };
  const handlePaste = (e: React.ClipboardEvent) => {
    if (!canSendMedia) return;
    const gif = pastedGif(e.clipboardData);
    if (gif) {
      e.preventDefault();
      handleGifSelect(gif);
      return;
    }
    const file = Array.from(e.clipboardData?.files || []).find(f => f.type.startsWith('image/'));
    if (!file) return;
    e.preventDefault();
    handleImageFile(file);
  };

  const handleVoiceRecordingComplete = useCallback(async (blob: Blob, _duration: number) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    const toastId = 'community-voice-upload';
    toast.loading(_copy("copy.97a0afff525e", { defaultValue: "Uploading voice note…" }), { id: toastId });
    try {
      const token = getAuthToken();
      const file = voiceRecordingFile(blob);
      const formData = new FormData();
      formData.append('file', file, file.name);
      const { data, error } = await supabase.functions.invoke('dm-upload-media', {
        body: formData,
        headers: {
          'x-wallet-address': walletAddress?.toLowerCase() || '',
          'x-dehub-token': token || '',
        },
      });
      if (error || !data?.ok || !data?.url) {
        throw new Error(data?.error || error?.message || _copy("copy.6efc5d27f30b", { defaultValue: "Upload failed" }));
      }
      await sendMessage(data.url, 'voice', data.url, replyTo?.id, {
        username: profileData?.handle || undefined,
        displayName: profileData?.name || undefined,
        avatarUrl: profileData?.avatarUrl || undefined,
        badgeBalance: user?.badgeBalance || undefined,
      });
      setReplyTo.complete(replyTo, null);
      startSlowModeCountdown();
      toast.success(_copy("copy.690c816e9745", { defaultValue: "Voice note sent" }), { id: toastId });
    } catch (err: any) {
      console.error('[CommunityChat] Voice upload failed:', err);
      toast.error(err?.message || _copy("copy.615d555f779c", { defaultValue: "Couldn't send voice note" }), { id: toastId });
    }
  }, [isAuthenticated, walletAddress, sendMessage, replyTo, profileData, user, openLoginModal, startSlowModeCountdown, setReplyTo, _copy]);

  const giftsOn = useAppTokensEnabled();
  const [giftOpen, setGiftOpen] = useState(false);
  const postGift = async (line: string) => {
    await sendMessage(line, GROUP_GIFT_MESSAGE_TYPE, undefined, undefined, {
      username: profileData?.handle || undefined,
      displayName: profileData?.name || undefined,
      avatarUrl: profileData?.avatarUrl || undefined,
      badgeBalance: user?.badgeBalance || undefined,
      // Its own key: the line shows once it is stored, never as a "Not sent" one to retry after its Tokens came back.
    }, `gift:${line}`);
    startSlowModeCountdown();
  };

  const handleVideoNote = useCallback(async (file: File) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    const toastId = 'community-video-note-upload';
    toast.loading(_copy('dm.videoNoteSending', { defaultValue: 'Sending video note…' }), { id: toastId });
    try {
      const token = getAuthToken();
      const formData = new FormData();
      formData.append('file', file, file.name);
      const { data, error } = await supabase.functions.invoke('dm-upload-media', {
        body: formData,
        headers: {
          'x-wallet-address': walletAddress?.toLowerCase() || '',
          'x-dehub-token': token || '',
        },
      });
      if (error || !data?.ok || !data?.url) {
        throw new Error(data?.error || error?.message || _copy("copy.6efc5d27f30b", { defaultValue: "Upload failed" }));
      }
      await sendMessage(data.url, VIDEO_NOTE_MESSAGE_TYPE, data.url, replyTo?.id, {
        username: profileData?.handle || undefined,
        displayName: profileData?.name || undefined,
        avatarUrl: profileData?.avatarUrl || undefined,
        badgeBalance: user?.badgeBalance || undefined,
      });
      setReplyTo.complete(replyTo, null);
      startSlowModeCountdown();
      toast.dismiss(toastId);
    } catch (err: any) {
      console.error('[CommunityChat] Video note failed:', err);
      toast.error(err?.message || _copy('dm.videoNoteFailedSend', { defaultValue: "Couldn't send the video note" }), { id: toastId });
    }
  }, [isAuthenticated, walletAddress, sendMessage, replyTo, profileData, user, openLoginModal, startSlowModeCountdown, setReplyTo, _copy]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mention.isOpen) {
      const handled = mention.handleKeyDown(e);
      if (handled) {
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const liveResults = (window as any).__mentionResults || [];
          if (liveResults[mention.selectedIndex]) {
            mention.handleSelect(liveResults[mention.selectedIndex]);
          }
        }
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleReact = useCallback((messageId: string, emoji: string) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    const msg = messages.find(m => m.id === messageId);
    const myReaction = walletAddress && msg?.reactions?.[emoji]?.some(
      (a) => a.toLowerCase() === walletAddress.toLowerCase()
    );
    if (myReaction) {
      removeReaction(messageId, emoji);
    } else {
      addReaction(messageId, emoji);
    }
  }, [isAuthenticated, walletAddress, messages, addReaction, removeReaction]);

  // A line with nothing new is handed back as it was, so React skips it: every
  // page of older lines, and every key typed, used to draw the whole chat again.
  const [keepRow] = useState(() => keepRows<ReactElement | null>());
  // What a kept line calls is looked up when it is tapped, so it is never an old one.
  const actions = {
    addReaction, commitDraftEdit, discardSend, handleReact, handleSetPinned, hideBuyBot, jumpToMessage,
    navigate, openMemberActions, removeReaction, retrySend, setEditText, setReplyTo,
  };
  const act = useRef(actions);
  act.current = actions;

  // Hold a line on a phone, or right-click it with a mouse: reactions and the
  // line's actions, Copy link among them.
  const [held, setHeld] = useState<{ msg: CommunityChatMessage; el: HTMLElement } | null>(null);
  const [menu, setMenu] = useState<{ msg: CommunityChatMessage; point: { x: number; y: number } } | null>(null);
  const [menuMounted, setMenuMounted] = useState(false);
  const hold = useHoldMenu((point, target) => {
    if (editingId) return false;
    const el = target.closest<HTMLElement>('[data-cc-msg]');
    const msg = el ? messages.find((m) => m.id === el.dataset.ccMsg) : undefined;
    if (!el || !msg || msg.send_state) return false;
    if (isTouchHold()) { setHeld({ msg, el }); return; }
    if (keepBrowserMenu(target, el)) return false;
    setMenuMounted(true);
    setMenu({ msg, point });
  });
  const saveGifAction = useSaveGifAction();
  const lineActions = (msg: CommunityChatMessage | undefined, phone: boolean) => {
    const list: (MessageMenuAction & { prime?: boolean; secondary?: boolean })[] = [];
    if (!msg) return list;
    const mine = !!walletAddress && msg.wallet_address?.toLowerCase() === walletAddress.toLowerCase();
    if (isAuthenticated && isMember) list.push({ key: 'reply', prime: phone, icon: menuIcons.reply, label: t('communities.reply'), onSelect: () => setReplyTo(msg), hint: 'R' });
    const gift = groupGiftId(msg);
    if (msg.content?.trim() && msg.message_type !== 'gif' && !gift) list.push({
      key: 'copy', icon: menuIcons.copy,
      label: phone ? _copy('chatHold.copy', { defaultValue: 'Copy' }) : _copy('msgMenu.copyText', { defaultValue: 'Copy text' }), hint: 'C',
      onSelect: () => { void navigator.clipboard?.writeText(msg.content).then(() => toast.success(_copy('chatHold.copied', { defaultValue: 'Copied' })), () => undefined); },
    });
    const saveGif = saveGifAction(msg.message_type === 'gif' ? msg.image_url || msg.content : gifLink(msg.image_url ?? ''));
    if (saveGif) list.push(saveGif);
    if (community.slug && canLinkMessage(msg.id)) list.push({
      key: 'copy-link', icon: menuIcons.link, label: copyLinkLabel(), hint: 'L',
      onSelect: () => copyChatMessageLink({ kind: 'community', slug: community.slug }, msg.id),
    });
    if (mine && isAuthenticated && isMember && msg.message_type !== 'gif' && !gift) list.push({ key: 'edit', icon: menuIcons.edit, label: t('communities.edit'), onSelect: () => { setEditingId(msg.id); setEditInitial(msg.content); }, hint: 'E' });
    if (canPinMessages && isAuthenticated && isMember) list.push({
      key: 'pin', icon: msg.pinned_at ? menuIcons.unpin : menuIcons.pin,
      label: msg.pinned_at ? t('communities.chat.unpin', { defaultValue: 'Unpin' }) : t('communities.chat.pin', { defaultValue: 'Pin' }),
      onSelect: () => void handleSetPinned(msg.id, !msg.pinned_at), hint: 'P',
    });
    if (isAuthenticated && readSpot.enabled && !msg.send_state) list.push({
      key: 'mark-unread', icon: menuIcons.unread, hint: 'U',
      label: _copy('msgMenu.markUnreadFromHere', { defaultValue: 'Mark unread from here' }),
      onSelect: () => markUnreadFrom(msg),
    });
    if (mine) list.push({ key: 'bubble-color', icon: menuIcons.bubble, label: _copy('chatBubble.title', { defaultValue: 'Bubble colour' }), onSelect: () => openBubblePicker(roomChatId(communityId)) });
    if (isAuthenticated && isMember) list.push({ key: 'delete', divided: true, destructive: true, secondary: phone, icon: menuIcons.delete, label: t('communities.chat.delete', { defaultValue: 'Delete' }), onSelect: () => setDeleteTarget(msg) });
    return list;
  };
  const reactedByMe = (msg: CommunityChatMessage | undefined) => (msg && walletAddress
    ? Object.entries(msg.reactions ?? {})
        .filter(([, addrs]) => addrs?.some((a) => a.toLowerCase() === walletAddress.toLowerCase()))
        .map(([emoji]) => emoji)
    : []);

  // A copied message link to this community's chat: open on that line,
  // reading the history around it when it is older than what is held.
  useLinkedMessage(
    community.slug ? `community:${community.slug.toLowerCase()}` : null,
    active && !isLoading && messages.length > 0 && readSpot.ready,
    async (id) => {
      didInitialScrollRef.current = true;
      readTrackingRef.current = true;
      setUnreadAnchor(null);
      setSearchQuery('');
      if (!messages.some((m) => m.id === id)) await showMessage(id);
      setVisibleCount((c) => Math.max(c, messages.length + 50));
      return true;
    },
    (id) => messageRefs.current[id] ?? null,
  );

  // Pins: the strip, the list panel, and stepping back after a jump.
  const pinPreviewOf = useCallback((m: typeof pinnedMessages[number]) => lineWords(m.content)
    || (m.message_type === 'gif' ? t('communities.chat.pinnedGif', { defaultValue: 'GIF' }) : t('communities.chat.pinnedMedia', { defaultValue: 'Media' })), [t]);
  const pinBarItems = useMemo(() => pinnedMessages.map(m => ({
    id: m.id, pinned_at: m.pinned_at, sender: personName(m, _copy("copy.90395d452a30", { defaultValue: "Anon" })), preview: pinPreviewOf(m),
  })), [pinnedMessages, pinPreviewOf, _copy]);
  const pinPanelItems = useMemo(() => pinnedMessages.map((m, i) => ({
    ...pinBarItems[i], message_type: m.message_type, image_url: m.image_url, pinned_by: m.pinned_by,
    reactionCount: Object.values(m.reactions ?? {}).reduce((n, who) => n + who.length, 0),
  })), [pinnedMessages, pinBarItems]);
  const [pinsOpen, setPinsOpen] = useState(false);
  // Seen pins are remembered on this browser only: there is no server read state for pins.
  const seenKey = `riftn:community-pins-seen:${communityId}`;
  const [pinsSeenAt, setPinsSeenAt] = useState<string | null>(() => { try { return localStorage.getItem(seenKey); } catch { return null; } });
  const markPinsSeen = useCallback((at: string) => {
    setPinsSeenAt(prev => {
      const next = !prev || at > prev ? at : prev;
      try { localStorage.setItem(seenKey, next); } catch { /* private mode */ }
      return next;
    });
  }, [seenKey]);
  // Distance from the bottom survives older pages loading above, so it is where we return to.
  const [pinReturn, setPinReturn] = useState<number | null>(null);
  const jumpFromPin = useCallback((id: string) => {
    const el = scrollRef.current;
    if (el) setPinReturn(el.scrollHeight - el.scrollTop);
    void jumpToMessage(id);
  }, [jumpToMessage]);
  const returnFromPin = useCallback(() => {
    const el = scrollRef.current;
    if (el && pinReturn != null) el.scrollTo({ top: el.scrollHeight - pinReturn, behavior: 'smooth' });
    setPinReturn(null);
  }, [pinReturn]);

  // Members get a message box at the bottom: the phone bottom bar stands down.
  // Only while its page is on screen: Messages stays mounted (hidden) after
  // you leave it, and an open group there kept the bar hidden on Home.
  const pageOnScreen = useContext(CachedPageActiveContext);
  useHoldBottomNav(active && isMember && pageOnScreen);
  const translateSignal = 0;
  const originalSignal = 0;

  const chatToolbar = (
        <div data-live-chat-toolbar className={toolbarHost && active && !showSearch ? "flex items-center gap-0.5" : "px-1 pb-1 flex items-center justify-end gap-1"}>
          {!showSearch && isMember && communityKindOf(community) !== 'channel' && !isPublicChatCommunity(communityId) ? (
            <GroupCallButtons roomOnly={communityKindOf(community) !== 'group'} groupId={communityId} groupName={community?.name ?? ''} groupTopic={community?.description} canStart={abilities.isOwner || abilities.isAdmin || abilities.can('start_calls')} />
          ) : null}
          {showSearch ? (
            <div className="flex-1 min-w-0">
              <ChatSearchBar
                inputRef={searchInputRef}
                text={searchText}
                person={searchPerson}
                onText={(value) => { setSearchText(value); setSearchView('list'); setActiveHit(-1); }}
                onClearPerson={() => { setSearchPerson(null); setSearchView('list'); setActiveHit(-1); searchInputRef.current?.focus(); }}
                onFocusList={() => setSearchView('list')}
                onClose={closeSearch}
              />
            </div>
          ) : (
            <>
            <button
              data-community-chat-search
              onClick={openSearch}
              type="button"
              aria-label={t('communities.searchMessages', 'Search')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-white"
            >
              <Search className="h-4 w-4" />
            </button>
            <ChatTextSizeButton />
            {isMember && walletAddress && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label={t('chatTabs.menu', { defaultValue: 'Chat options' })}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-white">
                    <Plus className="h-5 w-5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={6} data-chat-options-menu className={CHAT_MENU_CONTENT}>
                  <DropdownMenuItem data-chat-tools-toggle onSelect={() => setToolsOpen(!toolsOpen)}
                    className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-zinc-100">
                    <Wrench aria-hidden="true" />{toolCopy(i18n.language).tools}{toolsOpen ? ' −' : ''}
                  </DropdownMenuItem>
                  <CatchUpSubmenu communityId={communityId} walletAddress={walletAddress}
                    className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-zinc-100" />
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            </>
          )}
        </div>
  );

  return (
    <div data-room-chat={fill ? 'pane' : 'tab'} className={fill ? 'flex h-full min-h-0 flex-col' : 'flex flex-col'} style={{ ...(fill ? null : { height: 'calc(100vh - 340px)', minHeight: '300px' }), ...chatBubbleVars(bubbleColor) }}>
      <SharedTranslationContext.Provider value={{ translateSignal, originalSignal, requestTranslate: () => {}, requestOriginal: () => {} }}>
        {/* Search bar */}
        {toolbarHost && active && !showSearch ? createPortal(chatToolbar, toolbarHost) : chatToolbar}
        {/* Pinned row: its own full-width row outside the scrolling list, so nothing shows through it. */}
        {pinnedMessage && !showSearchList && (
          <CommunityPinBar
            pins={pinBarItems}
            canUnpin={canPinMessages}
            pendingId={pinPendingId}
            seenAt={pinsSeenAt}
            onJump={jumpFromPin}
            onUnpin={(id) => void handleSetPinned(id, false)}
            onOpenList={() => setPinsOpen(true)}
            onSeen={markPinsSeen}
          />
        )}
        <CommunityPinsPanel open={pinsOpen} onOpenChange={setPinsOpen} items={pinPanelItems} onJump={jumpFromPin} />
        {/* Messages area */}
        <div data-community-chat-viewport className="relative min-h-0 flex-1 overflow-hidden">
          {/* The same search as the public chat: people, words, and stepping through results. */}
          {showSearchList && (
            <ChatSearchPanel
              filters={SEARCH_FILTERS}
              text={searchText}
              person={searchPerson}
              search={search}
              signedIn={searchReadable}
              activeId={search.results[activeHit]?.id ?? null}
              onSignIn={() => openLoginModal()}
              onPickPerson={(person) => { setSearchPerson(person); setSearchText(''); setActiveHit(-1); }}
              onPickText={(value) => { setSearchText(value); searchInputRef.current?.focus(); }}
              onOpenResult={openResult}
            />
          )}
          {showSearch && searchView === 'chat' && activeHit >= 0 && (
            <ChatSearchPill
              position={activeHit + 1}
              total={Math.max(search.total ?? 0, search.results.length)}
              busy={jumping}
              canOlder={activeHit + 1 < search.results.length || search.hasMore}
              canNewer={activeHit > 0}
              onList={() => setSearchView('list')}
              onOlder={() => void openResult(activeHit + 1)}
              onNewer={() => void openResult(activeHit - 1)}
            />
          )}
          {pinReturn != null && (
            <button
              type="button"
              data-pin-return
              onClick={returnFromPin}
              className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-card-foreground shadow"
            >
              {t('communities.chat.backToWhereYouWere', { defaultValue: 'Back to where you were' })}
            </button>
          )}
          <div ref={scrollRef} onScroll={handleScroll} onWheel={takeScrollControl} onTouchMove={takeScrollControl} className={`absolute inset-0 chat-text-zone overflow-y-auto py-2 space-y-2 ${showSearchList ? 'invisible' : ''}`} {...hold}>
            {older.shift}
            {historyError && (
              <button onClick={() => void refreshHistory()} className="mx-3 px-3 py-2 text-sm" role="alert">
                {t('common.failedToLoad')}. {t('common.retry')}
              </button>
            )}
            {isLoading ? (
              <ChatLinesLoading size="room" />
            ) : messages.length === 0 && historyError ? null : messages.length === 0 ? (
              <AppState
                icon="messages"
                title={t('communities.noMessagesYet')}
                size="section"
                className="h-full"
              />
            ) : displayedMessages.length === 0 ? (
              <AppState
                icon="search"
                title={_copy("copy.bf3cda441288", { defaultValue: "No matching messages" })}
                kind="search-empty"
                size="compact"
                className="h-full"
              />
            ) : (
              <>
                {hasMore && (
                  <div className="flex justify-center py-1">
                    <button
                      onClick={older.ask}
                      disabled={isLoadingOlder}
                      aria-busy={isLoadingOlder}
                      className="text-[11px] text-zinc-500 hover:text-white px-2 py-1 rounded-md hover:bg-white/[0.04] transition-colors"
                    >{_copy("copy.f17671d83db0", { defaultValue: "Load older messages" })}</button>
                  </div>
                )}
                {displayedMessages.map((msg, index) => {
                // Everything a line is drawn from. Something new it uses goes in here too.
                const { reply_to: quoted, ...line } = msg;
                const from = [...Object.values(line), quoted?.id, quoted?.content, quoted?.sender_name,
                  formatTimeAgo(msg.created_at), highlight?.id === msg.id, editingId === msg.id ? editText : null,
                  pinPendingId === msg.id, buyBotHidden, walletAddress, isAuthenticated, isMember, canRestrictMembers,
                  canPinMessages, canChoose, i18n.language, t, _copy];
                const row = keepRow(msg.client_key ?? msg.id, from, displayedMessages.length * 2 + 20, () => {
                // Buy alert messages get a special card treatment
                if (String(msg.message_type) === 'group_boost') {
                  const parts = /^(.+) boosted the group for (\d+) months?$/.exec(msg.content);
                  return <div key={msg.id} className="px-4 py-1.5 text-center text-xs text-zinc-400 break-words">
                    {parts ? _copy('boost.announcement', { name: parts[1], count: Number(parts[2]) }) : msg.content}
                  </div>;
                }
                if (msg.message_type === 'buy_alert') {
                  if (buyBotHidden) return null;
                  return (
                    <BuyAlertCard
                      key={msg.id}
                      content={msg.content}
                      timestamp={msg.created_at}
                      onHide={() => act.current.hideBuyBot()}
                    />
                  );
                }

                // AI Admin response — styled like the AI Assistant page
                if (msg.message_type === 'admin_response') {
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      data-text-menu="row"
                      className="flex items-start gap-2 px-3"
                    >
                      <img
                        src={assistantAvatar}
                        alt={_copy("copy.d544dcff425e", { defaultValue: "AI admin" })}
                        className="w-7 h-7 rounded-avatar shrink-0 mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="inline-flex max-w-full flex-wrap items-baseline gap-1.5">
                          <span className="text-xs font-semibold text-white">{_copy("copy.d544dcff425e", { defaultValue: "AI admin" })}</span>
                          <span className="text-zinc-400 text-[11px]">{formatTimeAgo(msg.created_at)}</span>
                        </span>
                        <div className="mt-1 rounded-2xl border border-white/[0.12] bg-white/[0.03] backdrop-blur-[24px] px-3 py-2 text-white">
                          <MarkdownText content={msg.content} className="text-xs" />
                        </div>
                      </div>
                    </motion.div>
                  );
                }



                const avatarUrl = buildAvatarUrl(msg.wallet_address, msg.avatar_url);
                const name = personName(msg, _copy("copy.90395d452a30", { defaultValue: "Anon" }));
                const handle = msg.username;
                const openProfile = handle ? () => act.current.navigate(profilePath(handle)) : undefined;
                // Owners and admins who may restrict members get the member's
                // actions (mute, ban, remove) from a click on the name or face.
                const canActHere = canRestrictMembers && !!msg.wallet_address
                  && !(walletAddress && msg.wallet_address.toLowerCase() === walletAddress.toLowerCase());
                const goToProfile = canActHere ? () => void act.current.openMemberActions(msg.wallet_address!, openProfile) : openProfile;
                const isMine = !!walletAddress && msg.wallet_address?.toLowerCase() === walletAddress.toLowerCase();
                const choices = msg.message_type === 'text' && !msg.edited_at && canLinkMessage(msg.id)
                  ? parseChoices(msg.content, i18n.language) : null;
                // Anyone can delete a line for themselves; for everyone needs it
                // to be yours, or the delete_messages right.
                const canDeleteThis = !msg.send_state;
                const isPinned = !!msg.pinned_at;
                const isHighlighted = highlight?.id === msg.id;

                return (
                  <SwipeReplyRow
                    key={msg.client_key ?? msg.id}
                    onReply={isMember && !msg.send_state ? () => act.current.setReplyTo(msg) : undefined}
                    onDoubleTap={isMember && !isMine && !!walletAddress && !msg.send_state ? () => {
                      const emoji = chatDoubleTapEmoji();
                      if (!msg.reactions?.[emoji]?.some((a) => a.toLowerCase() === (walletAddress ?? '').toLowerCase())) act.current.addReaction(msg.id, emoji);
                    } : undefined}
                  >
                  <div
                    ref={(node) => { messageRefs.current[msg.id] = node; }}
                    data-cc-msg={msg.id}
                    onDoubleClick={(e) => dblClickReact(e, msg.reactions, walletAddress, isMember && !isMine && !msg.send_state && ((emoji) => act.current.addReaction(msg.id, emoji)))}
                    className={`group relative flex gap-2 px-3 py-1 justify-start ${isMine ? 'flex-nowrap items-start' : 'flex-wrap items-end'}`}
                  >
                    {/* Your own lines read like Public Chat: your picture on the
                        left and the message in a full-width bubble. */}
                    <button onClick={goToProfile} disabled={!goToProfile} className={`shrink-0 ${goToProfile ? 'cursor-pointer' : 'cursor-default'}`}>
                      <ChatAvatar src={avatarUrl} address={msg.wallet_address} name={name} />
                    </button>
                    <div
                      data-dm-bubble={isMine ? 'me' : 'them'}
                      data-dm-bubble-first=""
                      data-dm-bubble-last=""
                      className={`min-w-0 rounded-xl px-4 py-2 transition-shadow max-sm:rounded-[20px] ${isMine
                        ? 'flex-1 bg-white/[0.11] text-white'
                        : 'max-w-[75%] border border-white/[0.16] text-zinc-100 !rounded-bl-sm'} ${isHighlighted ? 'ring-1 ring-white/30' : ''}`}
                    >
                    {msg.reply_to && (
                      <button
                        type="button"
                        onClick={() => void act.current.jumpToMessage(msg.reply_to!.id)}
                        aria-label={t('communities.chat.jumpToReply', { defaultValue: 'Jump to replied message' })}
                        className="flex max-w-full items-center gap-1 text-left text-[11px] text-zinc-500 hover:text-zinc-300 focus-visible:outline focus-visible:outline-2 mb-1"
                      >
                        <CornerDownRight className="w-2.5 h-2.5" />
                        <span className="font-medium">{msg.reply_to.sender_name}</span>
                        <span className="min-w-0 truncate max-w-[200px]">{stripBold(msg.reply_to.content)}</span>
                      </button>
                    )}
                        <span className="inline-flex max-w-full flex-wrap items-baseline gap-1.5">
                          <span className="inline-flex items-baseline gap-1 shrink min-w-0">
                            <button onClick={goToProfile} disabled={!goToProfile} className={`text-xs font-semibold text-white truncate ${goToProfile ? 'hover:underline cursor-pointer' : 'cursor-default'}`}>
                              {name}
                            </button>
                            <NameBadge address={msg.wallet_address} badgeBalance={(msg as any).badge_balance} username={msg.username} />
                          </span>
                          <span className="text-zinc-400 text-[11px]">{formatTimeAgo(msg.created_at)}</span>
                          {isMine && msg.client_key && (
                            <SendStatus
                              state={msg.send_state}
                              className="self-center text-zinc-500"
                              onRetry={() => act.current.retrySend(msg.client_key!)}
                              onDiscard={() => act.current.discardSend(msg.client_key!)}
                            />
                          )}
                          {isPinned && (
                            <span
                              className="inline-flex items-center text-zinc-500"
                              title={t('communities.chat.pinnedMessage', { defaultValue: 'Pinned message' })}
                            >
                              <Pin className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </span>
                        {groupGiftId(msg) ? (
                          <GroupGiftCard id={groupGiftId(msg)!} communityId={communityId} walletAddress={walletAddress} canTake={isAuthenticated && isMember} />
                        ) : msg.message_type === 'gif' && (msg.image_url || msg.content) ? (
                          <img src={outsideImage(msg.image_url || msg.content)} alt="GIF" className="max-w-full w-auto max-h-48 rounded mt-0.5" loading="lazy" />
                        ) : msg.message_type === 'image' && msg.image_url ? (
                          <div className="mt-1" data-community-chat-image>
                            <a href={msg.image_url} target="_blank" rel="noopener noreferrer" className="block w-fit max-w-full">
                              <img src={chatPhoto(msg.image_url)} alt={msg.content || t('communities.chat.photo', { defaultValue: 'Photo' })} className="max-w-full w-auto max-h-72 rounded-lg object-cover" loading="lazy" />
                            </a>
                            {!!msg.content && (
                              <p className="text-sm text-zinc-200 mt-1 whitespace-pre-wrap break-words"><BoldText text={msg.content} /></p>
                            )}
                          </div>
                        ) : msg.message_type === VIDEO_NOTE_MESSAGE_TYPE && msg.image_url ? (
                          <div className="mt-1">
                            <RoundVideoNote src={msg.image_url} />
                          </div>
                        ) : msg.message_type === 'voice' && msg.image_url ? (
                          <div className="mt-1">
                            <VoiceWaveformPlayer src={msg.image_url} />
                          </div>
                        ) : editingId === msg.id ? (
                          <div className="flex items-center gap-1 mt-0.5">
                            <input
                              autoFocus
                              value={editText}
                              onChange={(e) => act.current.setEditText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  void act.current.commitDraftEdit(msg.id);
                                } else if (e.key === 'Escape') {
                                  setEditingId(null);
                                }
                              }}
                              className="flex-1 text-xs text-white bg-white/5 border border-white/10 rounded px-1.5 py-0.5 outline-none"
                              maxLength={CHAT_LIMIT}
                            />
                            <button aria-label={t('common.save')}
                              onClick={() => { void act.current.commitDraftEdit(msg.id); }}
                              className="p-0.5 text-emerald-400 hover:text-emerald-300"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button aria-label={t('common.cancel')}
                              onClick={() => setEditingId(null)}
                              className="p-0.5 text-zinc-500 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <CommunityBlock text={msg.content}>
                            <CommunityMessageBody content={msg.content} />
                          </CommunityBlock>
                        )}
                        {choices && editingId !== msg.id && (
                          <CommunityChoices options={choices} language={i18n.language} address={walletAddress}
                            reactions={msg.reactions} respond={canChoose
                              ? emoji => act.current.handleReact(msg.id, emoji) : undefined} />
                        )}
                        {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                          <ChatReactions
                            reactions={msg.reactions}
                            currentUserAddress={walletAddress || undefined}
                            onReact={(id, emoji) => act.current.addReaction(id, emoji)}
                            onRemoveReaction={(id, emoji) => act.current.removeReaction(id, emoji)}
                            messageId={msg.id}
                          />
                        )}
                      </div>
                      {isAuthenticated && isMember && (
                        <div className={`flex max-w-full flex-wrap items-center gap-0.5 self-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 ${isMine ? 'justify-end' : ''}`}>
                          {isMine && msg.message_type !== 'gif' && !groupGiftId(msg) && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  onClick={() => { setEditingId(msg.id); setEditInitial(msg.content); }}
                                  className="p-0.5 text-zinc-500 hover:text-white transition-colors rounded"
                                  aria-label={t('communities.edit')}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent side="top">{t('communities.edit')}</TooltipContent>
                            </Tooltip>
                          )}
                          {canPinMessages && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  onClick={() => act.current.handleSetPinned(msg.id, !isPinned)}
                                  disabled={pinPendingId === msg.id}
                                  className="p-0.5 text-zinc-500 hover:text-white transition-colors rounded disabled:opacity-50"
                                  aria-label={isPinned
                                    ? t('communities.chat.unpin', { defaultValue: 'Unpin' })
                                    : t('communities.chat.pin', { defaultValue: 'Pin' })}
                                >
                                  {pinPendingId === msg.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isPinned ? (
                                    <PinOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Pin className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                {isPinned
                                  ? t('communities.chat.unpin', { defaultValue: 'Unpin' })
                                  : t('communities.chat.pin', { defaultValue: 'Pin' })}
                              </TooltipContent>
                            </Tooltip>
                          )}
                          {canDeleteThis && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  onClick={() => setDeleteTarget(msg)}
                                  className="p-0.5 text-zinc-500 hover:text-red-400 transition-colors rounded"
                                  aria-label={t('communities.chat.delete', { defaultValue: 'Delete' })}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent side="top">
                                {t('communities.chat.delete', { defaultValue: 'Delete' })}
                              </TooltipContent>
                            </Tooltip>
                          )}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                onClick={() => act.current.setReplyTo(msg)}
                                className="p-0.5 text-zinc-500 hover:text-white transition-colors rounded"
                                aria-label={t('communities.reply')}
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top">{t('communities.reply')}</TooltipContent>
                          </Tooltip>
                          <Popover>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <PopoverTrigger asChild>
                                  <button
                                    className="p-0.5 text-zinc-500 hover:text-white transition-colors rounded"
                                    aria-label={t('communities.react')}
                                  >
                                    <SmilePlus className="w-3.5 h-3.5" />
                                  </button>
                                </PopoverTrigger>
                              </TooltipTrigger>
                              <TooltipContent side="top">{t('communities.react')}</TooltipContent>
                            </Tooltip>
                            <PopoverContent
                              side="top"
                              align="end"
                              className="w-auto p-1 bg-zinc-800 border-zinc-700 rounded-xl"
                            >
                              <div className="flex gap-0.5">
                                {recentFirst(QUICK_CHAT_REACTIONS, 9).map((emoji) => {
                                  const isActive = walletAddress && msg.reactions?.[emoji]?.some(
                                    (a) => a.toLowerCase() === walletAddress.toLowerCase()
                                  );
                                  return (
                                    <button
                                      aria-pressed={!!isActive}
                                      key={emoji}
                                      onClick={() => { pushRecent(emoji); act.current.handleReact(msg.id, emoji); }}
                                      className={`w-8 h-8 flex items-center justify-center text-sm rounded-lg transition-colors ${
                                        isActive ? 'bg-white/15 ring-1 ring-white/30' : 'hover:bg-zinc-700'
                                      }`}
                                    >
                                      {emoji}
                                    </button>
                                  );
                                })}
                                <MoreReactionsButton
                                  onPick={(emoji) => act.current.handleReact(msg.id, emoji)}
                                  reactions={msg.reactions}
                                  viewerAddress={walletAddress}
                                />
                              </div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      )}
                  </div>
                  </SwipeReplyRow>
                );
                });
                const older = displayedMessages[index - 1];
                const newDay = !older || cozyDayKey(older.created_at) !== cozyDayKey(msg.created_at);
                const unread = unreadAnchor?.id === msg.id && !searchQuery.trim() ? unreadAnchor.count : null;
                if (!newDay && unread === null) return row;
                return (
                  <Fragment key={`marked-${msg.id}`}>
                    {newDay && <CozyDayPill iso={msg.created_at} />}
                    {unread !== null && <UnreadMarker count={unread} />}
                    {row}
                  </Fragment>
                );
              })}
              </>
            )}
            {adminThinking && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2 px-3"
              >
                <img src={assistantAvatar} alt={_copy("copy.d544dcff425e", { defaultValue: "AI admin" })} className="w-7 h-7 rounded-avatar shrink-0 mt-0.5" />
                <div className="mt-1 rounded-2xl border border-white/[0.12] bg-white/[0.03] backdrop-blur-[24px] px-3 py-2 inline-flex items-center gap-1.5 text-white/80 text-xs">
                  <span className="inline-flex gap-0.5">
                    <span className="w-1 h-1 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: '0ms' }} />
                    <span className="w-1 h-1 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: '120ms' }} />
                    <span className="w-1 h-1 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: '240ms' }} />
                  </span>
                </div>
              </motion.div>
            )}
            <div ref={bottomRef} />

          </div>

          {/* Jump control, same as DMs: up to the unread marker until it has
              been seen, then down to the newest line, with the count of
              unread lines still below. */}
          {(() => {
            const up = !!unreadAnchor && !unreadMarkerSeen && unreadMarkerAbove;
            return (
              <UnreadJumpButton
                show={up || showJumpToLatest || unreadBelow > 0 || isHistoryWindow}
                up={up}
                count={unreadBelow}
                onClick={up ? jumpToUnreadMarker : () => void scrollToBottom()}
                className="absolute bottom-3 right-3 z-10"
              />
            );
          })()}
        </div>
      </SharedTranslationContext.Provider>

      {/* Reply preview */}
      {replyTo && (
        <div className="flex items-center gap-1.5 mx-1 mb-1 px-2 py-1 bg-zinc-800/70 rounded-lg">
          <Reply className="w-3.5 h-3.5 text-white flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-medium text-white">
              {replyTo.display_name || replyTo.username || _copy("copy.b512d97e7cbf", { defaultValue: "User" })}
            </span>
            <p className="text-[11px] text-zinc-400 truncate">{lineWords(replyTo.content) || _copy("copy.d357175cfe89", { defaultValue: "Media" })}</p>
          </div>
          {replyTo.message_type === 'text' && !!replyTo.content?.trim() && (
            <button type="button" className="text-xs font-medium text-white py-2 px-1" onClick={() => {
              const next = quoteDraft(newMessage, replyTo.display_name || replyTo.username || '', replyTo.content);
              if (!next) return toast.error(toolCopy(i18n.language).long);
              setNewMessage(next);
              setReplyTo.complete(replyTo, null);
              mention.handleClose();
              textareaRef.current?.focus({ preventScroll: true });
            }}>{roomLabels(i18n.language).quote}</button>
          )}
          <button aria-label={t('common.cancel')} onClick={() => setReplyTo.complete(replyTo, null)} className="flex-shrink-0 p-0.5 text-zinc-500 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Input area */}
      {!isMember && membershipLoading && isAuthenticated ? (
        // Same height as the join bar, empty: a member must never see
        // "Join this community" flash while their row is still loading.
        <div className="px-1 py-3" data-composer-pending aria-hidden>
          <div className="h-[46px]" />
        </div>
      ) : !isMember ? (
        <div className="px-1 py-3">
          <Button
            variant="glass"
            onClick={() => {
              if (!isAuthenticated) { openLoginModal(); return; }
              if (membership?.status !== 'pending') onJoin?.();
            }}
            loading={joining}
            disabled={joining}
            className="h-[46px] w-full"
          >
            {t('communities.joinToChat')}
          </Button>
        </div>
      ) : composerNotice ? (
        <div className="px-1 py-3">
          <div className="w-full flex items-center justify-center gap-2 text-zinc-400 text-sm text-center">
            {composerNotice.icon}
            <span>{composerNotice.text}</span>
          </div>
        </div>
      ) : (
        <div className="px-1 py-2">
          {!typingInHeader && typingText && (
            <p data-group-typing className="truncate px-1 pb-1 text-xs text-zinc-400" aria-live="polite">{typingText}</p>
          )}
          {slowModeApplies && (
            <p className="text-zinc-500 text-xs px-1 pb-1">
              {t('communities.chat.slowMode', {
                defaultValue: 'Slow mode: one message every {{interval}}',
                interval: humanisedInterval,
              })}
            </p>
          )}
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
              {pendingMedia && (
                <div className="flex items-center gap-2 pb-2">
                  <img
                    src={pendingMedia.type === 'gif' ? outsideImage(pendingMedia.url) : photoPreview}
                    alt={pendingMedia.type === 'gif' ? 'GIF' : t('communities.chat.photo', { defaultValue: 'Photo' })}
                    className="h-20 w-24 rounded-lg object-contain"
                  />
                  {pendingMedia.type === 'image' && !!pendingMedia.rest?.length && (
                    <span className="text-sm font-semibold text-foreground">{`+${pendingMedia.rest.length}`}</span>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={imageUploading}
                    onClick={() => setPendingMedia(null)}
                    aria-label={t('common.cancel', { defaultValue: 'Cancel' })}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <CommunityChatTools key={communityId + ':' + walletAddress} room={communityId} language={i18n.language}
                open={toolsOpen} onOpenChange={setToolsOpen}
                cleanOnSend={cleanOnSend} toggleCleaning={() => setCleanOnSend(!cleanOnSend)}
                clearReply={() => setReplyTo.complete(replyTo, null)}
                source={replyTo?.message_type === 'text' && replyTo.content?.trim() ? {
                  text: replyTo.content, author: replyTo.display_name || replyTo.username || '',
                  link: publicRoom(community) && community.slug && canLinkMessage(replyTo.id)
                    ? chatMessageLink({ kind: 'community', slug: community.slug }, replyTo.id) : '',
                } : null}
                draft={newMessage} change={value => { setNewMessage(value); mention.handleClose(); }} />
              <div className="relative" onPointerDown={(event) => {
                if (event.target !== event.currentTarget) return;
                event.preventDefault();
                textareaRef.current?.focus({ preventScroll: true });
              }}>
                {/* The count only shows near the limit: an always-on "0/20000" was noise. */}
                {newMessage.length > CHAT_LIMIT * 0.8 && <span className="pointer-events-none absolute top-1 right-0 text-[11px] text-zinc-400 z-10">{newMessage.length}/{CHAT_LIMIT}</span>}
              <ChatLinkTextarea
                ref={textareaRef}
                placeholder={_copy("copy.8cbff9ea966c", { defaultValue: "Type here" })}
                value={newMessage}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.length <= CHAT_LIMIT) {
                    setNewMessage(val);
                    mention.handleInput(val, e.target.selectionStart);
                  }
                  const ta = e.target;
                  requestAnimationFrame(() => {
                    ta.style.height = 'auto';
                    ta.style.height = `${Math.min(ta.scrollHeight, 128)}px`;
                  });
                }}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                maxLength={CHAT_LIMIT}
                className="chat-text-input min-h-[44px] max-h-32 resize-none text-sm bg-transparent border-none text-white placeholder:text-zinc-500 p-0 pt-1 pr-20 focus-visible:ring-0 focus-visible:ring-offset-0 leading-[1.35]"
                rows={1}
                style={{ fieldSizing: 'content' } as React.CSSProperties}
              />
              <UserMentionDropdown
                query={mention.query}
                isOpen={mention.isOpen}
                position={mention.position}
                armed={mention.armed}
                selectedIndex={mention.selectedIndex}
                onSelectedIndexChange={mention.setSelectedIndex}
                onSelect={mention.handleSelect}
                onClose={mention.handleClose}
              />
            </div>
            <div className="flex items-center justify-end pt-1">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setNewMessage(prev => {
                      if (/^\/admin\b/i.test(prev)) return prev;
                      const next = prev.trim().length ? `/admin ${prev}` : '/admin ';
                      return next.length <= CHAT_LIMIT ? next : prev;
                    });
                    requestAnimationFrame(() => textareaRef.current?.focus());
                  }}
                  className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                  title={_copy("copy.aeec090ec6e7", { defaultValue: "Ask AI admin (/admin)" })}
                  aria-label={_copy("copy.5a5c6c721e7a", { defaultValue: "Ask AI admin" })}
                >
                  <Sparkles className="w-5 h-5" />
                </Button>
                {canSendMedia && (
                  <>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept={PUBLIC_CHAT_IMAGE_TYPES.join(',')}
                      className="hidden"
                      data-community-chat-image-input
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) handleImageFile(file);
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      data-community-chat-attach
                      onClick={() => { if (!isAuthenticated) { openLoginModal(); return; } imageInputRef.current?.click(); }}
                      disabled={imageUploading || slowModeRemaining > 0}
                      className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                      title={t('communities.chat.sendPhoto', { defaultValue: 'Send a photo' })}
                      aria-label={t('communities.chat.sendPhoto', { defaultValue: 'Send a photo' })}
                    >
                      {imageUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
                    </Button>
                    <EmojiGifPicker
                      onEmojiSelect={handleEmojiSelect}
                      onGifSelect={handleGifSelect}
                    />
                    {giftsOn && (
                      <Button
                        variant="ghost"
                        size="icon"
                        data-group-gift-open
                        onClick={() => { if (!isAuthenticated) { openLoginModal(); return; } setGiftOpen(true); }}
                        disabled={slowModeRemaining > 0}
                        className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-700"
                        title={t('groupGift.title', { defaultValue: 'Gift for the group' })}
                        aria-label={t('groupGift.title', { defaultValue: 'Gift for the group' })}
                      >
                        <GiftIcon className="w-5 h-5" />
                      </Button>
                    )}
                  </>
                )}
                {/* One place for both: the mic while the box is empty, Send as soon as there is something to send. */}
                {canSendMedia && (noteRecording || (!newMessage.trim() && !pendingMedia && !imageUploading && slowModeRemaining <= 0)) ? (
                  <NoteRecordButton
                    voiceMaxSeconds={VOICE_RECORDING_SECONDS}
                    onVoice={(blob, duration) => { void handleVoiceRecordingComplete(blob, duration); }}
                    onVideo={(file) => { void handleVideoNote(file); }}
                    disabled={!isAuthenticated}
                    onRecordingChange={setNoteRecording}
                  />
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleSend}
                    disabled={imageUploading || (!pendingMedia && !newMessage.trim()) || slowModeRemaining > 0}
                    className={`h-8 text-zinc-400 hover:text-white hover:bg-zinc-700 ${slowModeRemaining > 0 ? 'w-auto min-w-8 px-1.5' : 'w-8'}`}
                    title={slowModeRemaining > 0
                      ? t('communities.chat.slowModeWait', {
                          defaultValue: 'Slow mode: wait {{time}}',
                          time: formatCountdown(slowModeRemaining),
                        })
                      : t('communities.chat.send', { defaultValue: 'Send' })}
                    aria-label={t('communities.chat.send', { defaultValue: 'Send' })}
                  >
                    {slowModeRemaining > 0
                      ? <span className="text-[11px] tabular-nums">{formatCountdown(slowModeRemaining)}</span>
                      : <Send className="w-5 h-5" />}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ChatHoldSheet
        open={!!held}
        onOpenChange={(open) => { if (!open) setHeld(null); }}
        preview={{ sender: held ? personName(held.msg) : undefined,
          text: held?.msg.message_type === 'gif' ? 'GIF' : lineWords(held?.msg.content),
          image: held?.msg.message_type !== 'gif' ? held?.msg.image_url : undefined }}
        quickReactions={isAuthenticated && isMember ? QUICK_CHAT_REACTIONS.slice(0, 6) : null}
        mine={reactedByMe(held?.msg)}
        onReact={(emoji) => { if (held) handleReact(held.msg.id, emoji); }}
        actions={lineActions(held?.msg, true).map(({ hint: _hint, divided: _divided, ...a }) => a as ChatHoldAction)}
        reactors={held?.msg.reactions ? { reactions: held.msg.reactions } : null}
      />
      {menuMounted && (
        <MessageMenu
          point={menu?.point ?? null}
          onClose={() => setMenu(null)}
          quickReactions={isAuthenticated && isMember ? QUICK_CHAT_REACTIONS : null}
          mine={reactedByMe(menu?.msg)}
          onReact={(emoji) => { if (menu) handleReact(menu.msg.id, emoji); }}
          actions={lineActions(menu?.msg, false).map(({ prime: _prime, secondary: _secondary, ...a }) => a)}
          reactors={menu?.msg.reactions ? { reactions: menu.msg.reactions } : null}
          meta={menu ? messageMenuMeta(menu.msg.created_at, !!menu.msg.edited_at) : null}
        />
      )}
      {giftOpen && walletAddress && (
        <Suspense fallback={null}>
          <GroupGiftSheet communityId={communityId} walletAddress={walletAddress} post={postGift} onClose={() => setGiftOpen(false)} />
        </Suspense>
      )}
      <DeleteMessageDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open && !deletePending) setDeleteTarget(null); }}
        canDeleteForEveryone={!!deleteTarget && (canDeleteAnyMessage || (!!walletAddress && deleteTarget.wallet_address?.toLowerCase() === walletAddress.toLowerCase()))}
        onDelete={(scope) => { void handleConfirmDelete(scope); }}
      />
      <MemberActionsDialog
        community={community}
        membership={membership}
        target={memberActions}
        open={!!memberActions}
        onOpenChange={(v) => { if (!v) setMemberActions(null); }}
        onEditRights={() => setMemberActions(null)}
      />
    </div>
  );
}
