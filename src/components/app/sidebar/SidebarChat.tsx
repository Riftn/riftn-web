import { PublicAttachment } from '@/components/app/chat/PublicAttachment';
import { ChatLinesLoading } from '@/components/app/chat/ChatLoading';
import { outsideImage } from '@/lib/outside-image';
import { FullscreenImageViewerLazy } from '@/components/app/cards/FullscreenImageViewerLazy';
import CornerDownRight from "@/components/ui/cut-icons/reply";
import { useTranslation as _useCopy } from 'react-i18next';
import { InPlaceEditField, editOnClick } from '@/components/app/chat/InPlaceEdit';
import { cn } from '@/lib/utils';
import { useDraft } from '@/hooks/use-draft';
import { followsNewest, useStickToBottom } from '@/hooks/use-stick-to-bottom';
import { lazy, Suspense, useState, useId, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { walledRow } from '@/components/ErrorBoundary';
import { Loader2 } from "lucide-react";
import Reply from "@/components/ui/cut-icons/reply";

import Send from "@/components/ui/cut-icons/send";
import Plus from "@/components/ui/cut-icons/add";
import Attach from "@/components/ui/cut-icons/attach";
import Fullscreen from "@/components/ui/cut-icons/fullscreen";
import X from "@/components/ui/cut-icons/close";

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Textarea } from '@/components/ui/textarea';
import { UserMentionDropdown } from '@/components/app/mentions';
import { useMention } from '@/hooks/use-mention';
import { TranslatableText, replaceLinksWithEmoji, SharedTranslationContext } from '../TranslatableText';

import { PastedGif } from '@/components/app/chat/PastedGif';
import { pastedGif } from '@/lib/pasted-gif';
import { EmojiGifPicker } from '../chat/EmojiGifPicker';
import { formatTimeAgo } from '@/lib/feed-utils';
import { useLiveChatRooms, useLiveChatMessages, useLiveChatPresence, useLiveChatRoomDetails, type SupabaseLiveChatMessage } from '@/hooks/use-livechat';
import { getMediaUrl, getAuthToken, uploadLiveChatVoice, uploadChatImage, banLiveChatUser, unbanLiveChatUser, pinLiveChatMessage, unpinLiveChatMessage, forwardPublicChatLine } from '@/lib/api/dehub';
import { PUBLIC_CHAT_ACCEPT, validatePublicChatMedia } from '@/lib/public-chat-media';
import { SendStatus } from '@/components/app/chat/SendStatus';
import { sendPublicChatImage } from '@/lib/public-chat-attachment';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import { usePublicTyping } from '@/hooks/use-public-typing';
import { typingLine } from '@/lib/community-typing';
import { useAuth } from '@/contexts/AuthContext';
import { usePublicChatReading } from '@/hooks/use-public-chat-unread';
import { dblClickReact } from '@/lib/dblclick-reply';
import { supabase } from '@/integrations/supabase/client';
import { useStableNavigate } from '@/hooks/use-stable-navigate';
import { useQueryClient } from '@tanstack/react-query';
import { readyProfile } from '@/lib/open-profile';
import { preloadRoute } from '@/lib/route-preload';
import { expandChat, forgetChatOrigin } from '@/lib/chat-expand';
import { AppState } from '@/components/app/AppState';
import { VoiceRecorder } from '@/components/app/chat/VoiceRecorder';
import { VoiceWaveformPlayer } from '../chat/VoiceWaveformPlayer';
import { NameBadge } from '@/components/app/NameBadge';
import type { BadgeLock } from '@/lib/staking-badges';
import { toast } from 'sonner';
import { wasShownToUser } from '@/lib/chat-refusal';
import { DownvoteControl, type ReactionData } from '../chat/ChatMessage';
import { CommunityMuteNotice, isCommunityMuted } from '../chat/CommunityMuteNotice';
import { useBuyAlerts, type BuyAlertMessage } from '@/hooks/use-buy-alerts';
import { BuyAlertCard } from '../chat/BuyAlertCard';
import { useBuyBotHidden } from '@/hooks/use-buy-bot-hidden';
import { ASSISTANT_AVATAR as assistantAvatar, ASSISTANT_USERNAME, isAssistantAddress } from '@/lib/assistant';
import { useAssistantReplies, useAssistantReplyEngine, type AssistantReply } from '@/hooks/use-assistant-replies';
import Sparkles from "@/components/ui/cut-icons/assistant";

import { DehubLinkEmbeds, useDehubLinks } from '@/components/app/cards/DehubLinkEmbedsLazy';
import { ChatLinkPreviews } from '../chat/ChatLinkPreviews';

import { QUICK_CHAT_REACTIONS } from '@/components/app/chat/reaction-options';
import { ReactionGlyph, RollingCount, useReactionHost } from '@/components/app/chat/ReactionArrival';
import { ChatReactorsDrawer } from '@/components/app/chat/ChatReactorsDrawer';
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import { PUBLIC_CHAT_BUBBLE_ID, openBubblePicker } from '@/lib/chat-bubble-color';
import { ASSISTANT_CHAT_COLOUR, personChatColour, personColourProps, useMyChatColourPick } from '@/lib/chat-people-colours';
import { menuIcons, messageMenuMeta, keepBrowserMenu, useMenuPoint, MessageMoreButton, copyMediaWithToast } from '@/components/app/chat/message-menu-kit';
import { copyableMediaUrl } from '@/lib/copy-media';
import { useSaveGifAction } from '@/components/app/chat/SavedGifs';
import { LiveChatOnlineCount } from '@/components/app/chat/LiveChatOnlineCount';
import { ChatTextSizeButton } from '@/components/app/chat/ChatTextSizeButton';
import { ASSISTANT_PROFILE_PATH, profilePath } from '@/lib/profile-path';
import { usePublicChatDelete } from '@/components/app/chat/PublicChatDeleteDialog';
import { useHiddenLines } from '@/lib/public-chat-hidden';
import { stripBold } from '@/lib/bold-markup';
import { personName } from '@/lib/person-name';
import { canLinkMessage, copyChatMessageLink, copyLinkLabel } from '@/lib/chat-message-link';
import { GROUP_GIFT_MESSAGE_TYPE, groupGiftId, lineWords } from '@/lib/group-gift';
import GiftIcon from '@/components/ui/cut-icons/gifts';
import { useAppTokensEnabled } from '@/hooks/use-app-tokens';

// Opened or drawn only when needed, so the panel stays light on Home.
const GroupGiftSheet = lazy(() => import('../chat/GroupGiftSheet'));
const GroupGiftCard = lazy(() => import('../chat/GroupGiftCard').then((m) => ({ default: m.GroupGiftCard })));
const ForwardMessageDialog = lazy(() => import('../chat/ForwardMessageDialog').then((m) => ({ default: m.ForwardMessageDialog })));

/**
 * A text message in the side panel, with the same cards every other chat
 * surface gives it: a native entity card for our own links, an OG preview for
 * an outside one. The panel was the last surface still printing a bare URL —
 * paste a store or a stage link into live chat and it read as a 🔗 with nothing
 * behind it, while the identical message carded up in a DM.
 *
 * `useDehubLinks` strips exactly the links being carded out of the printed
 * text, which is why the paragraph is skipped when nothing survives stripping.
 * The cards navigate in-app (see `DehubLinkEmbed`), so opening one keeps the
 * panel and the socket alive instead of reloading the page.
 */
/** Lines the side chat opens on, and reads back per press of Load older. */
const SIDE_CHAT_PAGE = 30;

const ASSISTANT_COLOUR = personColourProps(ASSISTANT_CHAT_COLOUR);

const SidebarMessageBody = walledRow(function SidebarMessageBody({ content, onEditAt, className }: { content: string; onEditAt?: (caret: number | null) => void; className?: string }) {
  const { links, displayText } = useDehubLinks(content);
  return (
    <>
      {displayText.trim() && (
        // Your own words edit in place: click into them and type.
        <div
          className={cn(onEditAt && 'cursor-text')}
          onClick={onEditAt ? editOnClick((caret) => onEditAt(displayText === content ? caret : null)) : undefined}
        >
          <TranslatableText text={displayText} className={cn('chat-body text-xs text-zinc-300 break-words', className)} as="p" auto="chat" />
        </div>
      )}
      <DehubLinkEmbeds links={links} compact />
      <ChatLinkPreviews content={displayText} />
    </>
  );
}, (props) => props.content, 'SidebarMessage');

/** Avatar with cascading fallback: primary → CDN → initials */
function SidebarAvatar({ src, address, name }: { src?: string | null; address?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const [cdnFailed, setCdnFailed] = useState(false);
  const cdnUrl = address ? buildAvatarCdnFallbackUrl(address, src ?? undefined) : undefined;
  const activeSrc = failed ? cdnUrl : (src ?? undefined);
  return (
    <Avatar className="w-6 h-6">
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

/** Compact reaction pills for sidebar */
const SidebarReactions = walledRow(function SidebarReactions({
  reactions,
  currentUserAddress,
  onReact,
  onRemoveReaction,
  messageId,
  ownLine,
}: {
  reactions: ReactionData;
  currentUserAddress?: string;
  onReact: (id: string, emoji: string) => void;
  onRemoveReaction: (id: string, emoji: string) => void;
  messageId: string;
  /** Your own line: a reaction opens the list of who left it. */
  ownLine?: boolean;
}) {
  useReactionHost(messageId);
  const [showWho, setShowWho] = useState(false);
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
            key={emoji}
            data-chat-reaction-chip
            onClick={() => ownLine ? setShowWho(true) : mine ? onRemoveReaction(messageId, emoji) : onReact(messageId, emoji)}
            className={`group/reaction inline-flex items-center gap-0.5 text-[10px] px-0.5 py-0.5 transition-colors ${
              mine
                ? 'text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <span className="text-xs inline-flex items-center"><ReactionGlyph messageId={messageId} emoji={emoji} addresses={addresses} me={currentUserAddress} className="h-4 m-0" /></span>
            {mine && !ownLine ? (
              <>
                <RollingCount value={addresses.length} className="group-hover/reaction:hidden" />
                <X className="w-2.5 h-2.5 hidden group-hover/reaction:block text-white" />
              </>
            ) : (
              <RollingCount value={addresses.length} />
            )}
          </button>
        );
      })}
      {showWho && <ChatReactorsDrawer messageId={messageId} reactions={reactions} onClose={() => setShowWho(false)} />}
    </div>
  );
}, (props) => props.reactions, 'SidebarReactions');

interface SidebarChatProps {
  isActive: boolean;
}

export function SidebarChat({ isActive }: SidebarChatProps) {
  const { t: _copy } = _useCopy();
  // A tapped photo opens full screen, with Download.
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  // Back beside the feed (by any route): the full page's back arrow no longer
  // owes a trip back here.
  useEffect(() => { forgetChatOrigin(); }, []);
  const [replyTo, setReplyTo] = useState<SupabaseLiveChatMessage | null>(null);
  // Edits happen in the row itself rather than in the composer at the foot of
  // the rail — the composer is a 169-character single line shared with the
  // mention picker, and hijacking it would strand a half-typed message.
  // Same as a Requests comment: the words become the field, a pause saves.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaret, setEditCaret] = useState<number | null>(null);
  const startEdit = (id: string, caret: number | null = null) => { setEditCaret(caret); setEditingId(id); };
  const stopEdit = useCallback(() => setEditingId(null), []);

  // Translate from a line's menu translates the whole side chat, the same as
  // Translate in the full chat (which also translates every line above).
  const [translateSignal, setTranslateSignal] = useState(0);
  const [originalSignal, setOriginalSignal] = useState(0);
  const [sideTranslated, setSideTranslated] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  usePublicChatReading(isActive, scrollContainerRef);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  // A pasted GIF, shown above the box until it is sent.
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const mediaSendInFlight = useRef(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [composerToolsOpen, setComposerToolsOpen] = useState(false);
  const composerToolsId = useId();
  useEffect(() => {
    if (!imageFile) { setImagePreview(null); return; }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);
  const navigate = useStableNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const myColour = useMyChatColourPick();

  const { rooms, isLoading: roomsLoading } = useLiveChatRooms();
  const roomId = rooms[0]?.id || null;
  const { typingNames, onTypingActivity } = usePublicTyping(roomId, walletAddress);
  const typingText = typingLine(typingNames, _copy);
  const [newMessage, setNewMessage] = useDraft(roomId ? `room:${roomId}` : null);

  // A saved draft of only spaces hides the placeholder and looks like an empty,
  // unlabeled box. Start such a room empty so "Type a message" shows.
  const whitespaceDraft = !!newMessage && !newMessage.trim();
  const draftChecked = useRef<string | null>(null);
  useEffect(() => {
    if (!roomId || draftChecked.current === roomId) return;
    draftChecked.current = roomId;
    if (whitespaceDraft) setNewMessage('');
  }, [roomId, whitespaceDraft, setNewMessage]);

  // Auto-resize writes a fixed inline height while the user types. Clearing
  // the controlled value after send does not clear that style, so a composer
  // that reached several lines otherwise stays tall with an empty value.
  useLayoutEffect(() => {
    if (!newMessage && textareaRef.current) {
      textareaRef.current.style.height = '';
    }
  }, [newMessage]);

  const {
    messages, isLoading: messagesLoading, isSending, send, retrySend, discardSend, addReaction, removeReaction, editMessage, deleteMessage,
    staff, communityMute, toggleDownvote, isModerator, isSuperModerator, catchUp,
    hasOlder, loadingOlder, loadOlder: loadOlderPage, signInWall,
  } = useLiveChatMessages(roomId, { pageSize: SIDE_CHAT_PAGE });
  const { onlineCount } = useLiveChatPresence(roomId);
  const giftsOn = useAppTokensEnabled();
  const [giftOpen, setGiftOpen] = useState(false);
  const messageLimit = roomId === 'global' && isModerator ? 5000 : 169;
  const wasActive = useRef(isActive);
  useEffect(() => {
    if (isActive && !wasActive.current) void catchUp();
    wasActive.current = isActive;
  }, [isActive, catchUp]);

  const mention = useMention({
    inputRef: textareaRef,
    onMentionInsert: (_user, newText) => setNewMessage(newText.slice(0, messageLimit)),
  });

  // Buy alerts
  const buyAlerts = useBuyAlerts();
  const { isHidden: buyBotHidden, hide: hideBuyBot } = useBuyBotHidden();

  // Assistant replies are real chat messages from the API now, so they already
  // arrive inside `messages`. The local engine is a fallback for deployments
  // where the API side is not live yet, and stands down once a real one lands.
  useAssistantReplyEngine(messages);
  const localAssistantReplies = useAssistantReplies();

  // Lines you deleted for yourself only; "Delete" asks for everyone or for me.
  const hiddenLines = useHiddenLines(walletAddress);
  const { requestDelete, dialog: deleteDialog } = usePublicChatDelete({
    account: walletAddress,
    canDeleteAny: isModerator,
    deleteForEveryone: deleteMessage,
  });

  // Merge livechat messages + buy alerts + any local fallback replies
  type MergedItem =
    | { type: 'message'; data: typeof messages[0] }
    | { type: 'buy_alert'; data: BuyAlertMessage }
    | { type: 'assistant'; data: AssistantReply };
  const mergedItems: MergedItem[] = useMemo(() => {
    const items: MergedItem[] = [
      ...messages.filter((m) => !hiddenLines.has(m.id)).map((m) => ({ type: 'message' as const, data: m })),
      // Buy alerts sit beside the history that is loaded, never further back.
      ...(buyBotHidden ? [] : buyAlerts
        .filter((a) => !messages.length || a.created_at >= messages[0].created_at)
        .map((a) => ({ type: 'buy_alert' as const, data: a }))),
      ...localAssistantReplies.map((a) => ({ type: 'assistant' as const, data: a })),
    ];
    const tsOf = (it: MergedItem) =>
      it.type === 'assistant' ? it.data.timestamp.getTime() : new Date(it.data.created_at).getTime();
    items.sort((a, b) => tsOf(a) - tsOf(b));
    return items;
  }, [messages, buyAlerts, localAssistantReplies, buyBotHidden, hiddenLines]);

  // The rail is only 400px tall. Mount recent rows first so old link previews,
  // badges and media do not compete with the feed at startup.
  const [visibleCount, setVisibleCount] = useState(12);
  const olderAnchor = useRef<{ top: number; height: number } | null>(null);
  /** Set while older rows are being added above, so the list does not jump to the newest line. */
  const addingOlder = useRef(false);
  const visibleItems = mergedItems.slice(-visibleCount);
  const hiddenLoaded = mergedItems.length > visibleCount;
  // Rows already loaded are shown first; after that each press reads the next
  // page of history from the server, all the way back to the first message.
  const loadOlder = async () => {
    if (addingOlder.current) return;
    const el = scrollContainerRef.current;
    if (el) olderAnchor.current = { top: el.scrollTop, height: el.scrollHeight };
    addingOlder.current = true;
    if (!hiddenLoaded) await loadOlderPage();
    setVisibleCount(count => count + SIDE_CHAT_PAGE);
  };
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    const anchor = olderAnchor.current;
    if (el && anchor) el.scrollTop = anchor.top + el.scrollHeight - anchor.height;
    olderAnchor.current = null;
    // Released after this commit's other effects have run, so none of them
    // reads the longer list as a new message and jumps to the bottom.
    const release = window.setTimeout(() => { addingOlder.current = false; }, 60);
    return () => window.clearTimeout(release);
  }, [visibleCount]);

  // Anchor once on activation or first data. The observer follows later
  // image and message resizes without pulling a reader out of history.
  const followLatest = useRef(true);
  const hasMessages = mergedItems.length > 0;
  useLayoutEffect(() => {
    if (!isActive || !hasMessages || addingOlder.current) return;
    followLatest.current = true;
    const node = scrollContainerRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [isActive, hasMessages]);
  useStickToBottom(scrollContainerRef, () => followLatest.current && !addingOlder.current && !olderAnchor.current, isActive);

  const handleVoiceRecordingComplete = useCallback(async (blob: Blob, _duration: number) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    const toastId = 'sidebarchat-voice-upload';
    toast.loading(_copy("copy.97a0afff525e", { defaultValue: "Uploading voice note…" }), { id: toastId });
    try {
      const { url, duration } = await uploadLiveChatVoice(blob);
      await send('', 'audio', undefined, replyTo?.id, url, duration);
      toast.success(_copy("copy.690c816e9745", { defaultValue: "Voice note sent" }), { id: toastId });
    } catch (err: any) {
      console.error('[SidebarChat] Voice upload failed:', err);
      if (wasShownToUser(err)) toast.dismiss(toastId);
      else toast.error(err?.message || _copy("copy.615d555f779c", { defaultValue: "Couldn't send voice note" }), { id: toastId });
    }
  }, [isAuthenticated, openLoginModal, send, replyTo, _copy]);

  const handleSend = async () => {
    onTypingActivity(false);
    if (!isAuthenticated) { openLoginModal(); return; }
    if (gifUrl) {
      if (!roomId) return;
      // A GIF has no caption: whatever is typed stays in the box.
      setGifUrl(null);
      await handleGifSelect(gifUrl);
      return;
    }
    const trimmed = newMessage.trim();
    if ((!trimmed && !imageFile) || !roomId || mediaSendInFlight.current) return;
    mediaSendInFlight.current = true;
    const pendingImage = imageFile;
    const replyToId = replyTo?.id;
    try {
      if (pendingImage) {
        setUploadingImage(true);
        await sendPublicChatImage(pendingImage, trimmed, replyToId, uploadChatImage, send);
        setImageFile(current => current === pendingImage ? null : current);
      } else {
        // The line shows in the list at once (with a small ring until it
        // lands, Retry if it fails), so the box lets go of it straight away.
        setNewMessage(current => current === newMessage ? '' : current);
        setReplyTo(current => current?.id === replyToId ? null : current);
        await send(trimmed, 'text', undefined, replyToId);
      }
      setReplyTo(current => current?.id === replyToId ? null : current);
      setNewMessage(current => current === newMessage ? '' : current);
    } catch (err) {
      console.error('[SidebarChat] Send failed:', err);
      if (!wasShownToUser(err)) toast.error(_copy("copy.66b8e077d85f", { defaultValue: "Couldn't send message" }));
    } finally {
      mediaSendInFlight.current = false;
      setUploadingImage(false);
    }
  };

  const handleEmojiSelect = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
  };

  const handleGifSelect = async (gifUrl: string) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    if (mediaSendInFlight.current) return;
    const replyToId = replyTo?.id;
    setReplyTo(null);
    try {
      // The URL belongs in the attachment: passed as the body it arrived with
      // no image_url at all, so the row below fell through to the text branch
      // and the GIF rendered as a link on every client.
      await send('', 'gif', gifUrl, replyToId);
    } catch (err) {
      console.error('[SidebarChat] GIF send failed:', err);
      if (!wasShownToUser(err)) toast.error(_copy("copy.f59dcbd274a8", { defaultValue: "Couldn't send GIF" }));
    }
  };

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
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  const handleReact = useCallback((messageId: string, emoji: string) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    // Toggle: remove if already reacted
    const msg = messages.find((m) => m.id === messageId);
    const myReaction = walletAddress && msg?.reactions?.[emoji]?.some(
      (a) => a.toLowerCase() === walletAddress.toLowerCase()
    );
    if (myReaction) {
      removeReaction(messageId, emoji);
    } else {
      addReaction(messageId, emoji);
    }
  }, [isAuthenticated, walletAddress, messages, addReaction, removeReaction]);

  // Right-click a line: the same message menu as the full chat, with who reacted.
  const menuPoint = useMenuPoint();
  const saveGifAction = useSaveGifAction();
  const [menuMsg, setMenuMsg] = useState<SupabaseLiveChatMessage | null>(null);
  const openLineMenu = (e: React.MouseEvent<HTMLDivElement>, msg: SupabaseLiveChatMessage) => {
    if (msg.client_key && msg.send_state === 'failed') return;
    if (keepBrowserMenu(e.target as Element, e.currentTarget)) return;
    e.preventDefault();
    setMenuMsg(msg);
    menuPoint.openAt({ x: e.clientX, y: e.clientY });
  };
  const menuMine = menuMsg && walletAddress
    ? Object.entries(menuMsg.reactions ?? {}).filter(([, who]) => who.some((a) => a.toLowerCase() === walletAddress.toLowerCase())).map(([emoji]) => emoji)
    : [];
  // Moderators pin from here too, so they need to know what is pinned now.
  const { room: roomDetails } = useLiveChatRoomDetails(isModerator ? roomId : null);
  const [pinOverride, setPinOverride] = useState<string | null | undefined>(undefined);
  const lastPin = (roomDetails?.pinnedMessages as unknown[] | undefined)?.slice(-1)[0] as { id?: string; _id?: string } | string | undefined;
  const pinnedId = pinOverride !== undefined ? pinOverride : (typeof lastPin === 'string' ? lastPin : lastPin?.id || lastPin?._id || null);
  const togglePin = async (id: string) => {
    if (!roomId) return;
    const unpin = pinnedId === id;
    try {
      await (unpin ? unpinLiveChatMessage(roomId, id) : pinLiveChatMessage(roomId, id));
      setPinOverride(unpin ? null : id);
      toast.success(unpin ? _copy('msgMenu.unpinned', { defaultValue: 'Message unpinned' }) : _copy('msgMenu.pinned', { defaultValue: 'Message pinned' }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : _copy('msgMenu.pinFailed', { defaultValue: 'Could not pin the message' }));
    }
  };
  const setBanned = async (msg: SupabaseLiveChatMessage, banned: boolean) => {
    if (!roomId || !msg.sender_address) return;
    const value1 = personName({ displayName: msg.sender_display_name, username: msg.sender_username }, _copy('copy.b512d97e7cbf', { defaultValue: 'User' }));
    try {
      await (banned ? banLiveChatUser(roomId, msg.sender_address) : unbanLiveChatUser(roomId, msg.sender_address));
      toast.success(banned
        ? _copy('copy.40d34517b8a0', { defaultValue: '{{value1}} has been banned', value1 })
        : _copy('copy.4715f5cd4252', { defaultValue: '{{value1}} has been unbanned', value1 }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : banned
        ? _copy('copy.d0cae9640dc7', { defaultValue: "Couldn't ban user" })
        : _copy('copy.29166786d637', { defaultValue: "Couldn't unban user" }));
    }
  };
  // Forward a line to someone's DM: it lands there as a quote card.
  const [forwardId, setForwardId] = useState<string | null>(null);
  const forwardTo = (conversationId: string) => {
    if (!forwardId) return;
    forwardPublicChatLine(forwardId, conversationId).then(
      () => toast.success(_copy('publicQuote.sent', { defaultValue: 'Forwarded' })),
      (e: unknown) => toast.error(e instanceof Error && e.message ? e.message : _copy('copy.60761edbfeb6', { defaultValue: 'Could not forward the message.' })),
    );
  };
  const menuActions: MessageMenuAction[] = [];
  if (menuMsg) {
    const saved = /^[0-9a-f]{24}$/i.test(menuMsg.id) && !menuMsg.send_state;
    const assistant = isAssistantAddress(menuMsg.sender_address);
    const words = lineWords(menuMsg.content).trim();
    const pinned = pinnedId === menuMsg.id;
    const own = !!walletAddress && menuMsg.sender_address?.toLowerCase() === walletAddress.toLowerCase();
    if (isAuthenticated) menuActions.push({ key: 'reply', icon: menuIcons.reply, label: _copy('copy.c253f451bdd5', { defaultValue: 'Reply' }), onSelect: () => setReplyTo(menuMsg), hint: 'R' });
    if (own && (!menuMsg.message_type || menuMsg.message_type === 'text')) menuActions.push({ key: 'edit', icon: menuIcons.edit, label: _copy('copy.464c4ffd019e', { defaultValue: 'Edit' }), onSelect: () => startEdit(menuMsg.id), hint: 'E' });
    if (isModerator && saved) menuActions.push({
      key: 'pin', icon: pinned ? menuIcons.unpin : menuIcons.pin, hint: 'P',
      label: pinned ? _copy('copy.ee3c71613054', { defaultValue: 'Unpin' }) : _copy('chatHold.pin', { defaultValue: 'Pin' }),
      onSelect: () => void togglePin(menuMsg.id),
    });
    // Captions and gifts have words too; a GIF's content is only its address.
    if (words && menuMsg.message_type !== 'gif') menuActions.push({
      key: 'copy', icon: menuIcons.copy, label: _copy('msgMenu.copyText', { defaultValue: 'Copy text' }), hint: 'C',
      onSelect: () => { void navigator.clipboard?.writeText(words).then(() => toast.success(_copy('chatHold.copied', { defaultValue: 'Copied' })), () => undefined); },
    });
    if (roomId && canLinkMessage(menuMsg.id)) menuActions.push({ key: 'copy-link', icon: menuIcons.link, label: copyLinkLabel(), hint: 'L', onSelect: () => copyChatMessageLink({ kind: 'public', roomId }, menuMsg.id) });
    if (isAuthenticated && saved) menuActions.push({ key: 'forward', icon: menuIcons.forward, label: _copy('messages.forward', { defaultValue: 'Forward' }), hint: 'F', onSelect: () => setForwardId(menuMsg.id) });
    if (menuMsg.content?.trim() && (!menuMsg.message_type || menuMsg.message_type === 'text')) menuActions.push(
      sideTranslated
        ? { key: 'original', icon: menuIcons.translate, label: _copy('chatHold.showOriginal', { defaultValue: 'Original' }), onSelect: () => { setSideTranslated(false); setOriginalSignal((n) => n + 1); } }
        : { key: 'translate', icon: menuIcons.translate, label: _copy('chatHold.translate', { defaultValue: 'Translate' }), hint: 'T', onSelect: () => { setSideTranslated(true); setTranslateSignal((n) => n + 1); } },
    );
    const sideMediaUrl = menuMsg.message_type === 'image' ? copyableMediaUrl(getMediaUrl(menuMsg.image_url) || menuMsg.image_url)
      : menuMsg.message_type === 'gif' ? copyableMediaUrl(menuMsg.image_url || menuMsg.content) : null;
    const saveGif = saveGifAction(menuMsg.message_type === 'gif' ? sideMediaUrl : null);
    if (saveGif) menuActions.push(saveGif);
    if (sideMediaUrl) menuActions.push({ key: 'copy-media', icon: menuIcons.copyMedia, label: _copy('msgMenu.copyMedia', { defaultValue: 'Copy media' }), onSelect: () => copyMediaWithToast(sideMediaUrl, menuMsg.message_type === 'gif' ? 'gif' : 'image', _copy) });
    if (!own && roomId === 'global' && !assistant && !staff.includes((menuMsg.sender_address || '').toLowerCase()) && !menuMsg.send_state) menuActions.push({
      key: 'downvote', divided: true, icon: menuIcons.downvote,
      label: menuMsg.downvoted ? _copy('publicChat.removeDownvote', { defaultValue: 'Remove downvote' }) : _copy('publicChat.downvote', { defaultValue: 'Downvote' }),
      onSelect: () => (isAuthenticated ? toggleDownvote(menuMsg.id) : openLoginModal()),
    });
    if (own) menuActions.push({ key: 'bubble-color', icon: menuIcons.bubble, label: _copy('chatBubble.title', { defaultValue: 'Bubble colour' }), onSelect: () => openBubblePicker(PUBLIC_CHAT_BUBBLE_ID) });
    if (own || (isModerator && saved)) menuActions.push({ key: 'delete', divided: true, destructive: true, icon: menuIcons.delete, label: _copy('copy.e2d0a54968ea', { defaultValue: 'Delete' }), onSelect: () => requestDelete(menuMsg.id, own) });
    if (isModerator && saved && !own && !assistant) {
      // Moderators can't ban each other: only a super moderator can.
      if (isSuperModerator || !staff.includes((menuMsg.sender_address || '').toLowerCase())) menuActions.push({ key: 'ban', destructive: true, icon: menuIcons.ban, label: _copy('chatHold.ban', { defaultValue: 'Ban' }), onSelect: () => void setBanned(menuMsg, true) });
      menuActions.push({ key: 'unban', icon: menuIcons.unban, label: _copy('chatHold.unban', { defaultValue: 'Unban' }), onSelect: () => void setBanned(menuMsg, false) });
    }
  }
  const lineMenu = menuPoint.mounted && menuMsg ? (
    <MessageMenu
      point={menuPoint.point}
      onClose={menuPoint.close}
      quickReactions={QUICK_CHAT_REACTIONS}
      mine={menuMine}
      onReact={(emoji) => handleReact(menuMsg.id, emoji)}
      actions={menuActions}
      reactors={menuMsg.reactions ? { reactions: menuMsg.reactions, remoteMessageId: menuMsg.id } : null}
      meta={messageMenuMeta(menuMsg.created_at, menuMsg.is_edited)}
    />
  ) : null;

  const isLoading = roomsLoading || messagesLoading;

  return (
    <div data-sidebar-chat className="flex flex-col h-full pl-px">
      {lineMenu}
      {deleteDialog}
      {forwardId && (
        <Suspense fallback={null}>
          <ForwardMessageDialog open onOpenChange={(open) => { if (!open) setForwardId(null); }} onSelect={forwardTo} />
        </Suspense>
      )}
      <SharedTranslationContext.Provider value={{ translateSignal, originalSignal, requestTranslate: () => {}, requestOriginal: () => {} }}>
      <div className="relative flex-1">
        <div
          ref={scrollContainerRef}
          onScroll={(event) => {
            followLatest.current = followsNewest(event.currentTarget, followLatest.current, 120);
          }}
          className="absolute inset-0 chat-text-zone overflow-y-auto overflow-x-hidden py-2 space-y-2"
        >
          {!isLoading && (hiddenLoaded || (hasOlder && !signInWall)) && (
            <button type="button" data-side-chat-older onClick={loadOlder} disabled={loadingOlder} className="w-full py-2 text-xs text-zinc-400 hover:text-white disabled:opacity-60">
              {_copy("copy.f17671d83db0", { defaultValue: "Load older messages" })}
            </button>
          )}
          {!isLoading && !hiddenLoaded && signInWall && (
            <button type="button" data-side-chat-sign-in onClick={() => openLoginModal()} className="w-full py-2 text-xs text-zinc-400 hover:text-white">
              {_copy("copy.27c26a5a38b3", { defaultValue: "Sign in to see older messages" })}
            </button>
          )}
          {!isLoading && !hiddenLoaded && !hasOlder && !signInWall && messages.length > 0 && (
            <p data-side-chat-start className="py-2 text-center text-[11px] text-zinc-500">
              {_copy("copy.feaf753f6557", { defaultValue: "Start of the chat" })}
            </p>
          )}
          {isLoading ? (
            <ChatLinesLoading size="side" />
          ) : mergedItems.length === 0 ? (
            <AppState icon="messages" title={_copy("copy.f42e0f66017d", { defaultValue: "No messages yet" })} size="compact" className="h-full" />
          ) : (
            visibleItems.map((item, index) => {
              if (item.type === 'buy_alert') {
                if (buyBotHidden) return null;
                return (
                  <BuyAlertCard
                    key={`buy-alert-${item.data.id}`}
                    content={item.data.content}
                    timestamp={item.data.created_at}
                    onHide={hideBuyBot}
                  />
                );
              }
              // Both shapes render identically: a real assistant message from
              // the API, or a local fallback reply while the API side is not
              // live. Normalise first so the markup stays single-source.
              const assistantView =
                item.type === 'assistant'
                  ? {
                      id: `assistant-${item.data.id}`,
                      content: item.data.content,
                      replyToName: item.data.replyToName,
                      at: item.data.timestamp.toISOString(),
                    }
                  : isAssistantAddress(item.data.sender_address)
                    ? {
                        id: item.data.id,
                        content: item.data.content,
                        replyToName: item.data.reply_to?.sender_name,
                        at: item.data.created_at,
                      }
                    : null;

              if (assistantView) {
                // A real line takes reactions and the menu like anyone's; a
                // reply that only exists on this screen can't.
                const line = item.type === 'message' ? item.data : null;
                return (
                  <div
                    key={assistantView.id}
                    data-message-id={assistantView.id}
                    data-assistant-row
                    data-msg-menu-open={line && menuPoint.point && menuMsg?.id === line.id ? '' : undefined}
                    onContextMenu={line ? (e) => openLineMenu(e, line) : undefined}
                    onDoubleClick={line ? (e) => dblClickReact(e, line.reactions, walletAddress, isAuthenticated && ((emoji) => addReaction(line.id, emoji))) : undefined}
                    className="group relative"
                    data-chat-row-side
                    {...ASSISTANT_COLOUR}
                    style={{ ...ASSISTANT_COLOUR.style, paddingLeft: '10px', paddingRight: '10px' }}
                  >
                    <div className="relative flex items-start gap-2">
                      <button type="button" onClick={() => navigate(ASSISTANT_PROFILE_PATH)} className="flex-shrink-0" aria-label={_copy("copy.a39a7ffad4a3", { defaultValue: "assistant" })}>
                      <Avatar className="w-6 h-6 flex-shrink-0">
                        <AvatarImage src={assistantAvatar} alt={_copy("copy.a39a7ffad4a3", { defaultValue: "assistant" })} />
                        <AvatarFallback className="bg-primary/20 text-primary">
                          <Sparkles className="w-3 h-3" />
                        </AvatarFallback>
                      </Avatar>
                      </button>
                      <div data-chat-bubble className="min-w-0 flex-1">
                        {assistantView.replyToName && (
                          <div className="flex items-center gap-1 text-[11px] text-zinc-500 mb-0.5">
                            <CornerDownRight className="w-2.5 h-2.5" />
                            <span className="font-medium">{assistantView.replyToName}</span>
                          </div>
                        )}
                        <span className="inline-flex items-baseline gap-1.5">
                          <span className="inline-flex items-baseline gap-1 text-xs">
                            <button data-chat-name type="button" onClick={() => navigate(ASSISTANT_PROFILE_PATH)} className="font-semibold text-white hover:underline">{_copy("copy.a39a7ffad4a3", { defaultValue: "assistant" })}</button>
                            <NameBadge username={ASSISTANT_USERNAME} />
                          </span>
                          <span className="text-xs text-zinc-400">
                            AI
                          </span>
                          <span className="text-zinc-400 text-[11px]">{formatTimeAgo(assistantView.at)}</span>
                        </span>
                        <SidebarMessageBody content={assistantView.content} className="whitespace-pre-wrap" />
                        {line && (
                          <SidebarReactions
                            reactions={line.reactions ?? {}}
                            currentUserAddress={walletAddress || undefined}
                            onReact={addReaction}
                            onRemoveReaction={removeReaction}
                            messageId={line.id}
                          />
                        )}
                      </div>
                      {line && (
                        <div data-sidebar-chat-actions className="pointer-events-none absolute right-0 top-0 z-10 rounded-l-md bg-zinc-900/90 pl-0.5 opacity-0 backdrop-blur-sm transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                          <MessageMoreButton
                            plain
                            className="h-5 w-5"
                            onOpen={(point) => { setMenuMsg(line); menuPoint.openAt(point); }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              // Unreachable — a local fallback reply always matched above.
              if (item.type !== 'message') return null;

              const msg = item.data;
              // Telegram-style runs: a second line from the same person within
              // a few minutes drops the repeated face and name, so a back and
              // forth reads as a conversation instead of a list of cards. The
              // name stays for screen readers.
              const prev = index > 0 ? visibleItems[index - 1] : null;
              const continued = !msg.reply_to
                && prev?.type === 'message'
                && !!msg.sender_address
                && prev.data.sender_address === msg.sender_address
                && Math.abs(new Date(msg.created_at).getTime() - new Date(prev.data.created_at).getTime()) < 5 * 60_000;
              const showSendState = !!msg.client_key && msg.send_state === 'failed';
              const mine = !!walletAddress && msg.sender_address?.toLowerCase() === walletAddress.toLowerCase();
              const person = personColourProps(personChatColour(msg.sender_address, msg.sender_chat_color, mine ? { pick: myColour } : null));
              const avatarUrl = buildAvatarUrl(msg.sender_address || '', msg.sender_avatar_url);
              const name = personName({ displayName: msg.sender_display_name, username: msg.sender_username }, _copy("copy.90395d452a30", { defaultValue: "Anon" }));
              const handle = msg.sender_username;
              const goToProfile = handle ? () => {
                // Seed what the row already shows, so the profile opens with
                // this person's photo and name instead of a blank placeholder.
                readyProfile(queryClient, { address: msg.sender_address || undefined, username: handle, displayName: name, avatarUrl }, walletAddress || undefined);
                navigate(profilePath(handle));
              } : undefined;
              return (
                <div key={msg.client_key ?? msg.id} data-message-id={msg.id} data-chat-own={mine || undefined} data-chat-row-side data-chat-continued={continued || undefined} data-msg-menu-open={menuPoint.point && menuMsg?.id === msg.id ? '' : undefined} onContextMenu={(e) => openLineMenu(e, msg)} onDoubleClick={(e) => dblClickReact(e, msg.reactions, walletAddress, isAuthenticated && !msg.send_state && msg.sender_address?.toLowerCase() !== walletAddress?.toLowerCase() && ((emoji) => addReaction(msg.id, emoji)))} className={`group relative transition-colors duration-500${continued ? ' -mt-1.5' : ''}`} {...person} style={{ ...person.style, paddingLeft: '10px', paddingRight: '10px' }}>
                  {/* Reply indicator – click to scroll to original */}
                  {msg.reply_to && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = scrollContainerRef.current?.querySelector(`[data-message-id="${msg.reply_to!.id}"]`);
                        if (target) {
                          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          (target as HTMLElement).classList.add('bg-white/10');
                          setTimeout(() => (target as HTMLElement).classList.remove('bg-white/10'), 1500);
                        }
                      }}
                      className="flex max-w-[calc(100%-2rem)] overflow-hidden items-center gap-1 text-[11px] text-zinc-500 ml-8 mb-0.5 hover:text-zinc-300 transition-colors cursor-pointer"
                    >
                      <CornerDownRight className="w-2.5 h-2.5" />
                      <span className="font-medium">{msg.reply_to.sender_name}</span>
                      <span className="truncate max-w-[120px]">{stripBold(lineWords(msg.reply_to.content))}</span>
                    </button>
                  )}
                  <div className="relative flex items-start gap-2">
                    {continued ? (
                      <span aria-hidden="true" className="w-6 flex-shrink-0" />
                    ) : (
                    <button onClick={goToProfile} onPointerEnter={handle ? () => preloadRoute('/app/profile') : undefined} disabled={!handle} className={`flex-shrink-0 ${handle ? 'cursor-pointer' : 'cursor-default'}`}>
                      <SidebarAvatar src={avatarUrl} address={msg.sender_address} name={name} />
                    </button>
                    )}
                    <div data-chat-bubble className="min-w-0 flex-1">
                      <span className={continued && !showSendState ? 'sr-only' : 'inline-flex items-baseline gap-1.5'}>
                        <span className="relative inline-flex items-baseline gap-1 shrink min-w-0 pr-3">
                          <button data-chat-name onClick={goToProfile} disabled={!handle} className={`text-xs font-semibold text-white truncate ${handle ? 'hover:underline cursor-pointer' : 'cursor-default'}`}>{name}</button>
                          <NameBadge address={msg.sender_address} badgeBalance={msg.sender_badge_balance} badgeLock={msg.sender_badge_lock} username={msg.sender_username} />
                        </span>
                        <span className="text-zinc-400 text-[11px]">{formatTimeAgo(msg.created_at)}</span>
                        {msg.client_key && (
                          <SendStatus
                            state={msg.send_state}
                            className="self-center text-zinc-500"
                            onRetry={() => retrySend(msg.client_key!)}
                            onDiscard={() => discardSend(msg.client_key!)}
                          />
                        )}
                      </span>
                      {editingId === msg.id ? (
                        <InPlaceEditField
                          draftKey={`chat:edit:${msg.id}`}
                          text={msg.content || ''}
                          caret={editCaret}
                          onSave={(next) => editMessage(msg.id, next)}
                          onDone={stopEdit}
                          maxLength={messageLimit}
                          className="chat-body text-xs text-zinc-300"
                        />
                      ) : msg.message_type === 'image' && msg.image_url ? (
                        <>
                          <PublicAttachment url={msg.image_url}><img src={getMediaUrl(msg.image_url)} alt="" className="max-w-full max-h-24 rounded mt-0.5 cursor-zoom-in" onClick={() => setViewingImage(getMediaUrl(msg.image_url) || msg.image_url)} /></PublicAttachment>
                          {/* A picture sent with words keeps them: the caption rides in content. */}
                          {msg.content?.trim() && <SidebarMessageBody content={msg.content} />}
                        </>
                      ) : msg.message_type === 'gif' && (msg.image_url || msg.content) ? (
                        <img src={outsideImage(msg.image_url || msg.content)} alt="GIF" className="max-w-full max-h-44 rounded mt-0.5" />
                      ) : (msg.message_type === 'audio' || msg.message_type === 'voice') && (msg.audio_url || msg.image_url) ? (
                        <div className="mt-1">
                          <VoiceWaveformPlayer src={msg.audio_url || msg.image_url || ''} />
                        </div>
                      ) : groupGiftId(msg) ? (
                        <Suspense fallback={<div aria-hidden className="mt-1 h-[184px] w-full rounded-2xl theme-skeleton" />}>
                          <GroupGiftCard compact id={groupGiftId(msg)!} communityId="global" walletAddress={walletAddress} canTake={isAuthenticated} />
                        </Suspense>
                      ) : (
                        <SidebarMessageBody
                          content={msg.content}
                          onEditAt={!!walletAddress && msg.sender_address?.toLowerCase() === walletAddress.toLowerCase() && !msg.send_state && !msg.id.startsWith('temp-')
                            ? (caret) => startEdit(msg.id, caret) : undefined}
                        />
                      )}
                      {/* Reactions */}
                      <SidebarReactions
                        reactions={msg.reactions ?? {}}
                        currentUserAddress={walletAddress || undefined}
                        onReact={addReaction}
                        onRemoveReaction={removeReaction}
                        messageId={msg.id}
                        ownLine={!!walletAddress && msg.sender_address?.toLowerCase() === walletAddress.toLowerCase()}
                      />
                      {(msg.downvotes ?? 0) > 0 && (
                        <div className="mt-0.5 flex">
                          <DownvoteControl
                            count={msg.downvotes ?? 0}
                            mine={!!walletAddress && msg.sender_address?.toLowerCase() === walletAddress.toLowerCase()}
                            active={!!msg.downvoted}
                            onToggle={isAuthenticated && !staff.includes((msg.sender_address || '').toLowerCase()) ? () => toggleDownvote(msg.id) : undefined}
                            toHide={6}
                          />
                        </div>
                      )}
                    </div>
                    {/* Every action lives in the line's menu (right-click, or this
                        "..." on hover for keyboard users). */}
                    {editingId !== msg.id && !(msg.client_key && msg.send_state === 'failed') && (
                      <div data-sidebar-chat-actions className="pointer-events-none absolute right-0 top-0 z-10 rounded-l-md bg-zinc-900/90 pl-0.5 opacity-0 backdrop-blur-sm transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                        <MessageMoreButton
                          plain
                          className="h-5 w-5"
                          onOpen={(point) => { setMenuMsg(msg); menuPoint.openAt(point); }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>
      </SharedTranslationContext.Provider>

      {/* Reply preview */}
      {replyTo && (
        <div className="flex items-center gap-1.5 mx-3 mb-1 px-2 py-1 bg-zinc-800/70 rounded-lg">
          <Reply className="w-3 h-3 text-white flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="text-[11px] font-medium text-white">
              {replyTo.sender_display_name || replyTo.sender_username || _copy("copy.b512d97e7cbf", { defaultValue: "User" })}
            </span>
            <p className="text-[11px] text-zinc-400 truncate">{lineWords(replyTo.content) || _copy("copy.d357175cfe89", { defaultValue: "Media" })}</p>
          </div>
          <button aria-label={_copy("copy.19766ed6ccb2", { defaultValue: "Cancel" })} onClick={() => setReplyTo(null)} className="flex-shrink-0 p-0.5 text-zinc-500 hover:text-white">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}


      {/* Input */}
      {/* One 12px inset on every side. The 32px buttons keep their hit area but
          sit out by their 6px of air (-mr/-mb-1.5), so the glyphs land on that
          inset rather than 6px inside it. */}
      {roomId === 'global' && isCommunityMuted(communityMute) ? (
        <div className="p-3"><CommunityMuteNotice mute={communityMute} className="text-xs" /></div>
      ) : (
      <div data-sidebar-chat-composer className="p-3">
        {gifUrl && <PastedGif url={gifUrl} onRemove={() => setGifUrl(null)} />}
        {imagePreview && (
          <div className="relative mb-2 w-fit">
            {imageFile?.type.startsWith('image/') ? <img src={imagePreview} alt={imageFile?.name || ''} className="h-16 max-w-full rounded-lg object-contain" /> : <span className="break-all pr-6">{imageFile?.name}</span>}
            <button type="button" disabled={uploadingImage} onClick={() => setImageFile(null)} aria-label={_copy("copy.595b066a8838", { defaultValue: "Remove attachment" })} className="absolute -right-1 -top-1 rounded-full bg-zinc-800 p-1 text-white">
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
        <input ref={imageInputRef} type="file" accept={PUBLIC_CHAT_ACCEPT} className="hidden" aria-label={_copy("copy.21298c62c8e5", { defaultValue: "Attach a file" })} onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          const check = validatePublicChatMedia(file);
          if (!check.ok) { toast.error(check.error); return; }
          setImageFile(file);
        }} />
        <div>
          <Textarea
            ref={textareaRef}
            placeholder={_copy("copy.69518e684f06", { defaultValue: "Type a message" })}
            value={newMessage}
            onChange={(e) => {
              const val = e.target.value;
              if (val.length <= 500) {
                setNewMessage(val);
                onTypingActivity(!!val.trim());
                mention.handleInput(val, e.target.selectionStart);
              }
              // Auto-resize — deferred to avoid forced synchronous reflow
              const ta = e.target;
              requestAnimationFrame(() => {
                ta.style.height = 'auto';
                ta.style.height = `${Math.min(ta.scrollHeight, 128)}px`;
              });
            }}
            onKeyDown={handleKeyDown}
            onPaste={(event) => {
              const gif = pastedGif(event.clipboardData);
              if (gif) { event.preventDefault(); setGifUrl(gif); return; }
              // Pasting a picture attaches it, the same as the full-screen chat.
              const file = Array.from(event.clipboardData?.items ?? [])
                .find((item) => item.kind === 'file')
                ?.getAsFile();
              if (!file) return;
              event.preventDefault();
              const check = validatePublicChatMedia(file);
              if (!check.ok) { toast.error(check.error); return; }
              setImageFile(file);
            }}
            maxLength={messageLimit}
            className="chat-text-input min-h-[36px] max-h-32 resize-none text-sm bg-transparent border-none text-white placeholder:text-zinc-500 p-0 pr-1 focus-visible:ring-0 focus-visible:ring-offset-0 leading-[1.35]"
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
          <div data-live-chat-toolbar data-sidebar-composer-toolbar className="-mb-1.5 flex flex-wrap items-center gap-1 pt-1">
            {/* Beside the count: on a line of its own it moved the box each
                time somebody started or stopped typing. */}
            <div className="mr-auto flex min-w-0 flex-1 basis-0 items-center gap-2">
              {roomId && <LiveChatOnlineCount count={onlineCount} />}
              {typingText && (
                <p role="status" aria-live="polite" data-public-typing className="min-w-0 truncate text-xs text-zinc-400">{typingText}</p>
              )}
            </div>
            <button
              type="button"
              aria-label={_copy('chat.moreActions', { defaultValue: 'More chat actions' })}
              aria-expanded={composerToolsOpen}
              aria-controls={composerToolsId}
              onClick={() => setComposerToolsOpen(open => !open)}
              className="inline-flex h-8 w-8 items-center justify-center"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={_copy('dm.sendMessage', { defaultValue: 'Send message' })}
              onClick={(event) => {
                if (!newMessage.trim() && !imageFile && !gifUrl) {
                  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    event.currentTarget.animate(
                      [{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }],
                      { duration: 220, easing: 'ease-in-out' },
                    );
                  }
                  toast.info(_copy('chat.typeFirst', { defaultValue: 'Type first' }), { id: 'sidebar-chat-type-first' });
                  return;
                }
                void handleSend();
              }}
              disabled={isSending || uploadingImage}
              className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center disabled:opacity-50"
            >
              {isSending || uploadingImage ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </button>
            <div
              id={composerToolsId}
              data-sidebar-composer-tools
              data-open={composerToolsOpen || undefined}
              className="w-full flex-wrap items-center justify-end gap-1 data-[open=true]:justify-evenly"
            >
              {roomId && (
                <>
                  <ChatTextSizeButton className="[&>span>span]:text-xl" />
                  <button
                    type="button"
                    data-chat-fullscreen
                    aria-label={_copy('copy.c461dbb2bab7', { defaultValue: 'Fullscreen' })}
                    title={_copy('copy.c461dbb2bab7', { defaultValue: 'Fullscreen' })}
                    onClick={expandChat}
                    className="inline-flex h-8 w-8 items-center justify-center"
                  >
                    <Fullscreen className="h-4 w-4" />
                  </button>
                </>
              )}
              <button type="button" disabled={uploadingImage || isSending} aria-label={_copy("copy.21298c62c8e5", { defaultValue: "Attach a file" })} title={_copy("copy.21298c62c8e5", { defaultValue: "Attach a file" })} onClick={() => {
                if (!isAuthenticated) { openLoginModal(); return; }
                imageInputRef.current?.click();
              }} className="inline-flex h-8 w-8 items-center justify-center disabled:opacity-50">
                <Attach className="h-5 w-5" />
              </button>
              {giftsOn && roomId === 'global' && (
                <button
                  type="button"
                  data-group-gift-open
                  aria-label={_copy('groupGift.titleChat', { defaultValue: 'Gift for the chat' })}
                  title={_copy('groupGift.titleChat', { defaultValue: 'Gift for the chat' })}
                  onClick={() => {
                    if (!isAuthenticated) { openLoginModal(); return; }
                    setGiftOpen(true);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center"
                >
                  <GiftIcon className="h-5 w-5" />
                </button>
              )}
              <VoiceRecorder
                onRecordingComplete={handleVoiceRecordingComplete}
                disabled={isSending || uploadingImage}
                triggerLabel={_copy('dm.trayVoice', { defaultValue: 'Voice note' })}
              />
              <EmojiGifPicker
                onEmojiSelect={handleEmojiSelect}
                onGifSelect={handleGifSelect}
                triggerLabel={_copy('chat.emojiAndGifs', { defaultValue: 'Emoji and GIFs' })}
              />
            </div>
          </div>
        </div>
      </div>
      )}
      {giftOpen && walletAddress && (
        <Suspense fallback={null}>
          <GroupGiftSheet communityId="global" walletAddress={walletAddress} onClose={() => setGiftOpen(false)}
            post={(line) => send(line, GROUP_GIFT_MESSAGE_TYPE)} />
        </Suspense>
      )}
      <FullscreenImageViewerLazy
        images={viewingImage ? [viewingImage] : []}
        initialIndex={0}
        isOpen={!!viewingImage}
        onClose={() => setViewingImage(null)}
        downloadable
      />
    </div>
  );
}
