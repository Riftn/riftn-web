import { PublicAttachment } from '@/components/app/chat/PublicAttachment';
import { formatMessageTime } from '@/i18n/date-locale';
import { outsideImage } from '@/lib/outside-image';
import { useTranslation as _useCopy } from 'react-i18next';
import { InPlaceEditField, editOnClick } from './InPlaceEdit';
import { cn } from '@/lib/utils';
import { useState, useCallback, useRef, memo } from 'react';
import { GroupGiftCard } from './GroupGiftCard';
import { walledRow } from '@/components/ErrorBoundary';
import { toast } from 'sonner';
import Copy from '@/components/ui/cut-icons/copy';
import SearchIcon from '@/components/ui/cut-icons/search';
import { useHoldMenu } from '@/hooks/use-hold-menu';
import { useSwipeReply } from '@/hooks/use-swipe-reply';
import { dblClickReact } from '@/lib/dblclick-reply';
import { useDoubleTap } from '@/hooks/use-double-tap';
import { chatDoubleTapEmoji } from '@/lib/double-tap-reaction';
import { ChatHoldSheet, isTouchHold, type ChatHoldAction } from './ChatHoldSheet';
import { MessageMenu, type MessageMenuAction } from './MessageMenu';
import { PUBLIC_CHAT_BUBBLE_ID, openBubblePicker } from '@/lib/chat-bubble-color';
import { ASSISTANT_CHAT_COLOUR, personChatColour, personColourProps, useMyChatColourPick } from '@/lib/chat-people-colours';
import { copyLinkLabel } from '@/lib/chat-message-link';
import { menuIcons, messageMenuMeta, keepBrowserMenu, useMenuPoint, MessageMoreButton, copyMediaWithToast } from './message-menu-kit';
import { copyableMediaUrl } from '@/lib/copy-media';
import { useSaveGifAction } from './SavedGifs';
import Images from '@/components/ui/cut-icons/images';
import { ShieldBan, Loader2, CornerDownRight, ThumbsDown } from "lucide-react";
import ShieldCheck from "@/components/ui/cut-icons/security";
import Languages from "@/components/ui/cut-icons/language";
import Reply from "@/components/ui/cut-icons/reply";
import Trash2 from "@/components/ui/cut-icons/delete";
import Pencil from "@/components/ui/cut-icons/edit";

import X from "@/components/ui/cut-icons/close";

import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { buildAvatarCdnFallbackUrl, chatPhoto } from '@/lib/media-url';
import { TranslatableText, renderTextWithLinks } from '../TranslatableText';
import { ChatLinkPreviews } from './ChatLinkPreviews';
import { DehubLinkEmbeds, useDehubLinks } from '@/components/app/cards/DehubLinkEmbedsLazy';
import { AssetRefCards, useAssetRefsInText } from '@/components/app/cards/AssetRefCards';
import { useTranslation as useTextTranslation } from '../TranslatableText';
import { useTranslateUp } from '@/hooks/use-translate-up';
import { useImageTranslation } from '@/hooks/use-image-translation';
import { ImageTranslationSheet } from '../cards/ImageTranslationSheet';
import { useStableNavigate } from '@/hooks/use-stable-navigate';
import { useQueryClient } from '@tanstack/react-query';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { localTimeLine, useProfileLocalTime } from '@/hooks/use-profile-local-time';
import { readyProfile } from '@/lib/open-profile';
import type { BadgeLock } from '@/lib/staking-badges';
import { NameBadge } from '@/components/app/NameBadge';
import { ChatPetBadge } from '@/components/app/pet/ChatPetBadge';
import { VoiceWaveformPlayer } from './VoiceWaveformPlayer';
import { QUICK_CHAT_REACTIONS } from './reaction-options';
import { ReactionGlyph, RollingCount, useReactionHost } from './ReactionArrival';
import { ChatReactorsDrawer } from './ChatReactorsDrawer';
import { SendStatus } from './SendStatus';
import { ChatLineActions } from './ChatLineActions';
import { FullscreenImageViewerLazy } from '@/components/app/cards/FullscreenImageViewerLazy';
import { ASSISTANT_PROFILE_PATH, profilePath } from '@/lib/profile-path';
import { ASSISTANT_AVATAR, ASSISTANT_USERNAME } from '@/lib/assistant';
import { stripBold } from '@/lib/bold-markup';
import { formatCount } from '@/lib/format-count';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';

/** Avatar with cascading fallback: primary → CDN → initials */
function ChatAvatar({ src, address, name, className }: { src?: string; address?: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const [cdnFailed, setCdnFailed] = useState(false);
  const cdnUrl = address ? buildAvatarCdnFallbackUrl(address, src) : undefined;
  const activeSrc = failed ? cdnUrl : src;
  return (
    <Avatar className={className}>
      {activeSrc && !cdnFailed && (
        <AvatarImage
          src={activeSrc}
          onError={() => failed ? setCdnFailed(true) : setFailed(true)}
        />
      )}
      <AvatarFallback className="bg-zinc-700 text-white text-xs font-medium">
        {name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

/** Reaction data: emoji → list of addresses who reacted */
export interface ReactionData {
  [emoji: string]: string[];
}

export interface ReplyToData {
  id: string;
  content: string;
  senderName: string;
}

export interface Message {
  id: string;
  userId: string;
  userName: string;
  userHandle?: string;
  userAvatar?: string;
  badgeBalance?: number | null;
  /** Grandfathered tier, when the payload carries one. */
  badgeLock?: BadgeLock | null;
  /** The Public Chat colour they picked, when the payload carries one. */
  chatColor?: string | null;
  content: string;
  timestamp: Date;
  type: 'text' | 'image' | 'gif' | 'audio' | 'gift';
  /** The shared gift this line carries. */
  giftId?: string | null;
  imageUrl?: string;
  audioUrl?: string;
  audioDuration?: number;
  reactions?: ReactionData;
  replyTo?: ReplyToData;
  /** Rewritten after it was posted — labelled so nobody is quoted on words they replaced. */
  isEdited?: boolean;
  /** A moderator pinned it for the room. */
  isPinned?: boolean;
  /** Local only: the id your own line was first drawn under (kept as the React key). */
  clientKey?: string;
  /** Local only: your line is still going out, or failed to. */
  sendState?: 'sending' | 'failed';
  /** Public Chat: how many people downvoted it, and whether you did. */
  downvotes?: number;
  downvoted?: boolean;
  /** Public Chat: Tokens the line has been tipped. */
  tips?: number;
  /** Public Chat: a moderator moved this line's topic to this debate. */
  movedToDebate?: { id: string; title: string };
}

interface ChatMessageProps {
  message: Message;
  showActions?: boolean;
  moderators?: string[];
  currentUserAddress?: string;
  onBan?: (userId: string, userName: string) => void;
  onUnban?: (userId: string, userName: string) => void;
  onDelete?: (messageId: string) => void;
  /** Save a rewritten body. Only offered on your own text messages. */
  onEdit?: (messageId: string, content: string) => void | Promise<void | boolean>;
  onReact?: (messageId: string, emoji: string) => void;
  onRemoveReaction?: (messageId: string, emoji: string) => void;
  onReply?: (message: Message) => void;
  onReplyPress?: (messageId: string) => void;
  /** Resend / drop one of your own lines that failed, by its client key. */
  onRetrySend?: (clientKey: string) => void;
  onDiscardSend?: (clientKey: string) => void;
  /** Open the room's search on everything this line's sender has said. */
  onSeeMessages?: (message: Message) => void;
  /** "Copy link": a riftn.com link that opens this chat on this line. */
  onCopyLink?: (message: Message) => void;
  /** Public Chat: send this line to someone's DM as a quote card. */
  onForward?: (message: Message) => void;
  /** Start picking several lines, this one first. */
  onSelect?: (message: Message) => void;
  replying?: boolean;
  /** Moderators: pin or unpin this line for the room. */
  onTogglePin?: (message: Message) => void;
  /** Public Chat moderators: start a debate from this line. */
  onMoveToDebate?: (message: Message) => void;
  isPinned?: boolean;
  /** Public Chat: downvote this line, or take the downvote back. Never offered on your own line. */
  onDownvote?: (messageId: string) => void;
  /** Downvotes that hide a line (more than five). */
  downvotesToHide?: number;
  /** Show Reply, Tip, Translate and More under the line. */
  lineActions?: boolean;
  /** Public Chat: tip whoever wrote this line. Never offered on your own line. */
  onTip?: (message: Message) => void;
  /** Signed out: Reply opens the sign-in sheet. */
  onSignIn?: () => void;
  /** A line from @assistant: its own picture, name and AI chip. Everything else works as on any line. */
  assistant?: boolean;
}

/**
 * Public Chat's downvote count: a small thumbs-down by the time, shown only
 * once someone has downvoted the line. Downvoting itself lives in the
 * right-click / hold menu, so untouched lines stay clean.
 */
export function DownvoteControl({
  count,
  active,
  toHide,
}: {
  count: number;
  mine?: boolean;
  active: boolean;
  /** Unused: downvoting happens from the message menu. */
  onToggle?: () => void;
  toHide: number;
}) {
  const { t: _copy } = _useCopy();
  if (count <= 0) return null;
  const tip = _copy('publicChat.downvoteTip', {
    defaultValue: '{{count}} downvotes hide a message and mute its author for 7 days',
    count: toHide,
  });
  const body = (
    <>
      <ThumbsDown className={cn('w-3 h-3', active && 'fill-current')} aria-hidden />
      <span className="text-[10px] tabular-nums leading-none">{formatCount(count)}</span>
    </>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span data-chat-downvote data-downvote-count={count} data-active={active || undefined} className={cn('inline-flex items-center gap-0.5', active ? 'text-red-400' : 'text-zinc-500')}>{body}</span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** Inline moderator badge shown next to the username */
function ModeratorBadge({ address, moderators }: { address: string; moderators?: string[] }) {
  const { t: _copy } = _useCopy();
  const isMod = moderators?.some(
    (mod) => mod.toLowerCase() === address.toLowerCase()
  );
  if (!isMod) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Same quiet grey chip as the app's live chat (see index.css
            [data-chat-mod-badge]); one look for every theme. */}
        <span data-chat-mod-badge className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold leading-none">
          {_copy("copy.a4d1abed0b2b", { defaultValue: "MOD" })}</span>
      </TooltipTrigger>
      <TooltipContent>{_copy("copy.6748ec8b7668", { defaultValue: "Moderator" })}</TooltipContent>
    </Tooltip>
  );
}

/** Reaction pills displayed below a message */
function ReactionBar({
  reactions,
  currentUserAddress,
  onReact,
  onRemoveReaction,
  messageId,
  ownLine,
}: {
  reactions: ReactionData;
  currentUserAddress?: string;
  onReact?: (messageId: string, emoji: string) => void;
  onRemoveReaction?: (messageId: string, emoji: string) => void;
  messageId: string;
  /** Your own line: a reaction opens the list of who left it. */
  ownLine?: boolean;
}) {
  useReactionHost(messageId);
  const [showWho, setShowWho] = useState(false);
  const entries = Object.entries(reactions).filter(([, addrs]) => addrs.length > 0);
  if (entries.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {entries.map(([emoji, addresses]) => {
        const myReaction = currentUserAddress
          ? addresses.some((a) => a.toLowerCase() === currentUserAddress.toLowerCase())
          : false;
        return (
          <button
            key={emoji}
            data-chat-reaction-chip
            data-reaction-emoji={emoji}
            onClick={() => {
              if (ownLine) {
                setShowWho(true);
              } else if (myReaction) {
                onRemoveReaction?.(messageId, emoji);
              } else {
                onReact?.(messageId, emoji);
              }
            }}
            className={`group/reaction inline-flex items-center gap-1 text-xs px-1 py-0.5 transition-colors ${
              myReaction
                ? 'text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ReactionGlyph messageId={messageId} emoji={emoji} addresses={addresses} me={currentUserAddress} className="h-4 m-0" />
            {myReaction && !ownLine ? (
              <>
                <RollingCount value={addresses.length} className="text-[11px] group-hover/reaction:hidden" />
                <X className="w-3 h-3 hidden group-hover/reaction:block text-white" />
              </>
            ) : (
              <RollingCount value={addresses.length} className="text-[11px]" />
            )}
          </button>
        );
      })}
      {showWho && <ChatReactorsDrawer messageId={messageId} reactions={reactions} onClose={() => setShowWho(false)} />}
    </div>
  );
}

// memo: the public-chat list re-renders on every incoming message / composer
// keystroke in the parent — without this every visible message re-renders too.
export const ChatMessage = memo(walledRow(function ChatMessage({
  message,
  showActions,
  moderators,
  currentUserAddress,
  onBan,
  onUnban,
  onDelete,
  onEdit,
  onReact,
  onRemoveReaction,
  onReply,
  onReplyPress,
  onRetrySend,
  onDiscardSend,
  onSeeMessages,
  onCopyLink,
  onForward,
  onSelect,
  replying,
  onTogglePin,
  onMoveToDebate,
  isPinned = false,
  onDownvote,
  downvotesToHide = 6,
  lineActions = false,
  onTip,
  onSignIn,
  assistant = false,
}: ChatMessageProps) {
  // Your own line carries a small ring while it is going out; when it lands
  // the ring stops in its fixed box, so the line never shifts.
  const sendMark = message.clientKey ? (
    <SendStatus
      state={message.sendState}
      className="text-zinc-500"
      onRetry={onRetrySend && (() => onRetrySend(message.clientKey!))}
      onDiscard={onDiscardSend && (() => onDiscardSend(message.clientKey!))}
    />
  ) : null;
  const { t: _copy } = _useCopy();
  const navigate = useStableNavigate();
  const queryClient = useQueryClient();
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [photoTranslationOpen, setPhotoTranslationOpen] = useState(false);
  const { isLoading: isPhotoTranslating, error: photoTranslateError, result: photoTranslation, translateImage, clearResult: clearPhotoTranslation } = useImageTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [editCaret, setEditCaret] = useState<number | null>(null);

  const isMine = !!currentUserAddress && message.userId.toLowerCase() === currentUserAddress.toLowerCase();
  // Only the words are editable. A caption swap under an image or a voice note
  // changes what people think they are looking at, so those are delete-only.
  const myColour = useMyChatColourPick();
  const canEdit = isMine && !!onEdit && message.type === 'text';
  const canDelete = isMine && !!onDelete;

  const startEditing = useCallback((caret: number | null = null) => {
    setEditCaret(caret);
    setIsEditing(true);
  }, []);
  const saveEdit = useCallback((next: string) => onEdit?.(message.id, next), [message.id, onEdit]);
  const stopEditing = useCallback(() => setIsEditing(false), []);
  const {
    isTranslated,
    translatedText,
    isLoading: isTranslateLoading,
    error: translateError,
    isTooShort,
    inReaderLanguage,
    handleTranslate,
    handleTranslateSilently,
    handleShowOriginal,
  } = useTextTranslation(message.content, 'chat');
  // A line already in the reader's language offers no Translate.
  const canTranslate = (message.type === 'text' || message.type === 'image') && !!message.content?.trim() && !isTooShort
    && (isTranslated || !inReaderLanguage);
  // Translate also translates every message above this one that still needs it.
  const translateUp = useTranslateUp(
    'room',
    String(message.id),
    message.timestamp,
    !isTranslated && !isTranslateLoading && !isTooShort && !inReaderLanguage && !!message.content?.trim(),
    handleTranslate,
    handleTranslateSilently,
  );

  // Community chat used to card up community links and nothing else — a store
  // item or an event dropped into a channel arrived as a bare URL.
  const { links: chatDehubLinks, displayText: chatLinkFreeText } = useDehubLinks(
    isTranslated ? translatedText : message.content,
  );
  const { refs: chatAssetRefs, displayText: chatDisplayText } = useAssetRefsInText(chatLinkFreeText);


  const formatDate = (date: Date) => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${dd}/${mm}/${yy}`;
  };

  const senderName = assistant ? _copy('copy.a39a7ffad4a3', { defaultValue: 'assistant' }) : message.userName;
  const handleProfileClick = () => {
    if (assistant) {
      navigate(ASSISTANT_PROFILE_PATH);
      return;
    }
    if (message.userHandle) {
      readyProfile(queryClient, { address: message.userId, username: message.userHandle, displayName: message.userName, avatarUrl: message.userAvatar }, currentUserAddress || undefined);
      navigate(profilePath(message.userHandle));
    }
  };

  const handleQuickReact = useCallback((emoji: string) => {
    // Toggle: if already reacted with this emoji, remove it
    const myReactions = message.reactions?.[emoji] || [];
    const alreadyReacted = currentUserAddress && myReactions.some(
      (a) => a.toLowerCase() === currentUserAddress.toLowerCase()
    );
    if (alreadyReacted) {
      onRemoveReaction?.(message.id, emoji);
    } else {
      onReact?.(message.id, emoji);
    }
  }, [message.id, message.reactions, currentUserAddress, onReact, onRemoveReaction]);

  // Phones: double tap someone else's line for the reaction picked in
  // Settings > Appearance (the heart by default). A mouse double-click sends
  // the same one; hold still opens the full picker.
  const canDoubleTap = !!onReact && !isMine && !!currentUserAddress && !isEditing && !message.sendState;
  const doubleTap = useDoubleTap(canDoubleTap ? () => {
    const emoji = chatDoubleTapEmoji();
    const mine = (message.reactions?.[emoji] || []).some((a) => a.toLowerCase() === (currentUserAddress ?? '').toLowerCase());
    if (!mine) onReact?.(message.id, emoji);
  } : undefined);

  const isClickable = assistant || !!message.userHandle;

  // Hold the line on a phone: a sheet with reactions and actions. Safari never
  // shows the hover buttons on a tap and a long press there only selected the
  // text, so on an iPhone there was no way to reply or react at all.
  const rowRef = useRef<HTMLDivElement>(null);
  useSwipeReply(rowRef, onReply ? () => onReply(message) : undefined);
  const [holdOpen, setHoldOpen] = useState(false);
  // Right-click with a mouse: the menu opens where the pointer is.
  const menuPoint = useMenuPoint();
  const saveGifAction = useSaveGifAction();
  const authorLookup = !assistant && (holdOpen || menuPoint.mounted) ? message.userId : undefined;
  const { data: author } = useDeHubProfile({ userId: authorLookup, address: currentUserAddress || undefined, enabled: !!authorLookup });
  const authorLocalTime = useProfileLocalTime(author?.customs?.publicTimeZone);
  const localTimeLabel = localTimeLine(_copy as never, authorLocalTime, author?.customs?.publicTimeZone) || undefined;
  const canHold = !message.sendState;
  // Holding (or right-clicking) a reaction under any line opens who left it.
  const [whoFor, setWhoFor] = useState<string | null>(null);
  const hold = useHoldMenu((point, target) => {
    if (isEditing) return false;
    const chip = target.closest?.('[data-reaction-emoji]');
    if (chip && !message.sendState) {
      setWhoFor(chip.getAttribute('data-reaction-emoji') || '');
      return;
    }
    if (isTouchHold()) { setHoldOpen(true); return; }
    if (keepBrowserMenu(target, rowRef.current)) return false;
    menuPoint.openAt(point);
  }, canHold);

  const holdActions: ChatHoldAction[] = [];
  if (onReply) holdActions.push({ key: 'reply', prime: true, icon: <Reply />, label: _copy('copy.c253f451bdd5', { defaultValue: 'Reply' }), onSelect: () => onReply(message) });
  if (message.content?.trim()) holdActions.push({
    key: 'copy', icon: <Copy />, label: _copy('chatHold.copy', { defaultValue: 'Copy' }),
    onSelect: () => {
      void navigator.clipboard?.writeText(message.content).then(
        () => toast.success(_copy('chatHold.copied', { defaultValue: 'Copied' })),
        () => undefined,
      );
    },
  });
  // A photo or GIF can be copied as itself, not just its caption.
  const mediaUrl = (message.type === 'image' || message.type === 'gif') ? copyableMediaUrl(message.imageUrl) : null;
  const saveGif = saveGifAction(message.type === 'gif' ? mediaUrl : null);
  const copyMediaNow = mediaUrl ? () => copyMediaWithToast(mediaUrl, message.type === 'gif' ? 'gif' : 'image', _copy) : null;
  // Reads the words in a photo and translates them, the same as on posts.
  const photoUrl = message.type === 'image' ? mediaUrl : null;
  const translatePhoto = photoUrl ? () => {
    setPhotoTranslationOpen(true);
    void translateImage(photoUrl);
  } : null;
  if (onCopyLink) holdActions.push({ key: 'copy-link', icon: menuIcons.link, label: copyLinkLabel(), onSelect: () => onCopyLink(message) });
  if (onForward) holdActions.push({ key: 'forward', icon: menuIcons.forward, label: _copy('messages.forward', { defaultValue: 'Forward' }), onSelect: () => onForward(message) });
  if (onSelect) holdActions.push({ key: 'select', icon: menuIcons.select, label: _copy('msgSelect.select', { defaultValue: 'Select' }), onSelect: () => onSelect(message) });
  if (onSeeMessages) holdActions.push({ key: 'their-messages', icon: <SearchIcon />, label: _copy('chatSearch.theirMessages', { defaultValue: 'Their messages' }), onSelect: () => onSeeMessages(message) });
  if (canTranslate) holdActions.push(
    isTranslated
      ? { key: 'original', icon: <Languages />, label: _copy('chatHold.showOriginal', { defaultValue: 'Original' }), onSelect: handleShowOriginal }
      : { key: 'translate', icon: <Languages />, label: _copy('chatHold.translate', { defaultValue: 'Translate' }), onSelect: translateUp },
  );
  if (translatePhoto) holdActions.push({ key: 'translate-image', icon: menuIcons.translate, label: _copy('postOptions.translateImage', { defaultValue: 'Translate Image' }), onSelect: translatePhoto });
  if (saveGif) holdActions.push(saveGif);
  if (copyMediaNow) holdActions.push({ key: 'copy-media', icon: <Images />, label: _copy('chatHold.copyMedia', { defaultValue: 'Copy media' }), onSelect: copyMediaNow });
  if (canEdit) holdActions.push({ key: 'edit', icon: <Pencil />, label: _copy('copy.464c4ffd019e', { defaultValue: 'Edit' }), onSelect: () => startEditing() });
  if (isMine) holdActions.push({ key: 'bubble-color', icon: menuIcons.bubble, label: _copy('chatBubble.title', { defaultValue: 'Bubble colour' }), onSelect: () => openBubblePicker(PUBLIC_CHAT_BUBBLE_ID) });
  if ((canDelete || showActions) && onDelete) holdActions.push({ key: 'delete', destructive: true, secondary: true, icon: <Trash2 />, label: _copy('copy.e2d0a54968ea', { defaultValue: 'Delete' }), onSelect: () => onDelete(message.id) });
  if (showActions && !isMine && onBan) holdActions.push({ key: 'ban', destructive: true, secondary: true, icon: <ShieldBan />, label: _copy('chatHold.ban', { defaultValue: 'Ban' }), onSelect: () => onBan(message.userId, message.userName) });
  if (showActions && !isMine && onUnban) holdActions.push({ key: 'unban', secondary: true, icon: <ShieldCheck />, label: _copy('chatHold.unban', { defaultValue: 'Unban' }), onSelect: () => onUnban(message.userId, message.userName) });
  const mineReactions = currentUserAddress
    ? Object.entries(message.reactions ?? {})
        .filter(([, addrs]) => addrs?.some((a) => a.toLowerCase() === currentUserAddress.toLowerCase()))
        .map(([emoji]) => emoji)
    : [];

  // The same actions as the phone sheet, in Telegram's order, for the
  // right-click menu on a computer.
  const copyText = () => {
    void navigator.clipboard?.writeText(message.content).then(
      () => toast.success(_copy('chatHold.copied', { defaultValue: 'Copied' })),
      () => undefined,
    );
  };
  const menuActions: MessageMenuAction[] = [];
  if (onReply) menuActions.push({ key: 'reply', icon: menuIcons.reply, label: _copy('copy.c253f451bdd5', { defaultValue: 'Reply' }), onSelect: () => onReply(message), hint: 'R' });
  if (canEdit) menuActions.push({ key: 'edit', icon: menuIcons.edit, label: _copy('copy.464c4ffd019e', { defaultValue: 'Edit' }), onSelect: () => requestAnimationFrame(() => startEditing()), hint: 'E' });
  if (showActions && onTogglePin) menuActions.push({ key: 'pin', icon: isPinned ? menuIcons.unpin : menuIcons.pin, label: isPinned ? _copy('copy.ee3c71613054', { defaultValue: 'Unpin' }) : _copy('chatHold.pin', { defaultValue: 'Pin' }), onSelect: () => onTogglePin(message), hint: 'P' });
  if (onMoveToDebate) menuActions.push({ key: 'move-to-debate', icon: menuIcons.debate, label: _copy('publicChat.moveToDebate', { defaultValue: 'Move to debate' }), onSelect: () => onMoveToDebate(message) });
  if (message.content?.trim()) menuActions.push({ key: 'copy', icon: menuIcons.copy, label: _copy('msgMenu.copyText', { defaultValue: 'Copy text' }), onSelect: copyText, hint: 'C' });
  if (onCopyLink) menuActions.push({ key: 'copy-link', icon: menuIcons.link, label: copyLinkLabel(), onSelect: () => onCopyLink(message), hint: 'L' });
  if (onForward) menuActions.push({ key: 'forward', icon: menuIcons.forward, label: _copy('messages.forward', { defaultValue: 'Forward' }), onSelect: () => onForward(message), hint: 'F' });
  if (onSelect) menuActions.push({ key: 'select', icon: menuIcons.select, label: _copy('msgSelect.select', { defaultValue: 'Select' }), onSelect: () => onSelect(message), hint: 'S' });
  if (saveGif) menuActions.push(saveGif);
  if (copyMediaNow) menuActions.push({ key: 'copy-media', icon: menuIcons.copyMedia, label: _copy('msgMenu.copyMedia', { defaultValue: 'Copy media' }), onSelect: copyMediaNow });
  if (canTranslate) menuActions.push(
    isTranslated
      ? { key: 'original', icon: menuIcons.translate, label: _copy('chatHold.showOriginal', { defaultValue: 'Original' }), onSelect: handleShowOriginal }
      : { key: 'translate', icon: menuIcons.translate, label: _copy('chatHold.translate', { defaultValue: 'Translate' }), onSelect: translateUp, hint: 'T' },
  );
  if (translatePhoto) menuActions.push({ key: 'translate-image', icon: menuIcons.translate, label: _copy('postOptions.translateImage', { defaultValue: 'Translate Image' }), onSelect: translatePhoto });
  if (onSeeMessages) menuActions.push({ key: 'their-messages', icon: menuIcons.search, label: _copy('chatSearch.theirMessages', { defaultValue: 'Their messages' }), onSelect: () => onSeeMessages(message) });
  if (isMine) menuActions.push({ key: 'bubble-color', icon: menuIcons.bubble, label: _copy('chatBubble.title', { defaultValue: 'Bubble colour' }), onSelect: () => openBubblePicker(PUBLIC_CHAT_BUBBLE_ID) });
  if ((canDelete || showActions) && onDelete) menuActions.push({ key: 'delete', divided: true, destructive: true, icon: menuIcons.delete, label: _copy('copy.e2d0a54968ea', { defaultValue: 'Delete' }), onSelect: () => onDelete(message.id) });
  if (showActions && !isMine && onBan) menuActions.push({ key: 'ban', divided: !((canDelete || showActions) && onDelete), destructive: true, icon: menuIcons.ban, label: _copy('chatHold.ban', { defaultValue: 'Ban' }), onSelect: () => onBan(message.userId, message.userName) });
  if (showActions && !isMine && onUnban) menuActions.push({ key: 'unban', icon: menuIcons.unban, label: _copy('chatHold.unban', { defaultValue: 'Unban' }), onSelect: () => onUnban(message.userId, message.userName) });
  if (showActions && onTogglePin) holdActions.push({
    key: 'pin', icon: isPinned ? menuIcons.unpin : menuIcons.pin,
    label: isPinned ? _copy('copy.ee3c71613054', { defaultValue: 'Unpin' }) : _copy('chatHold.pin', { defaultValue: 'Pin' }),
    onSelect: () => onTogglePin(message),
  });
  if (onMoveToDebate) holdActions.push({
    key: 'move-to-debate', icon: menuIcons.debate,
    label: _copy('publicChat.moveToDebate', { defaultValue: 'Move to debate' }),
    onSelect: () => onMoveToDebate(message),
  });
  const canDownvote = !isMine && !!onDownvote && !message.sendState;
  const downvoteLabel = message.downvoted
    ? _copy('publicChat.removeDownvote', { defaultValue: 'Remove downvote' })
    : _copy('publicChat.downvote', { defaultValue: 'Downvote' });
  if (canDownvote) {
    menuActions.push({ key: 'downvote', divided: true, icon: menuIcons.downvote, label: downvoteLabel, onSelect: () => onDownvote!(message.id) });
    holdActions.push({ key: 'downvote', secondary: true, icon: menuIcons.downvote, label: downvoteLabel, onSelect: () => onDownvote!(message.id) });
  }
  const downvoteControl = (onDownvote || isMine) ? (
    <DownvoteControl
      count={message.downvotes ?? 0}
      mine={isMine}
      active={!!message.downvoted}
      onToggle={canDownvote ? () => onDownvote!(message.id) : undefined}
      toHide={downvotesToHide}
    />
  ) : null;
  const quickReply = onReply ? () => onReply(message) : onSignIn;
  const actionRow = lineActions && canHold && !isEditing ? (
    <ChatLineActions
      messageId={message.id}
      onReply={quickReply}
      onTip={onTip && !isMine ? () => onTip(message) : undefined}
      tips={message.tips}
      onTranslate={canTranslate ? (isTranslated ? handleShowOriginal : translateUp) : undefined}
      translated={isTranslated}
      onMore={(button) => {
        if (isTouchHold()) { setHoldOpen(true); return; }
        const r = button.getBoundingClientRect();
        menuPoint.openAt({ x: Math.round(r.left), y: Math.round(r.bottom + 4) });
      }}
    />
  ) : null;
  const reactors = message.reactions ? { reactions: message.reactions, remoteMessageId: message.id } : null;

  // The sheet sits beside the row, not in it: its taps would otherwise bubble
  // through React into the row's hold handlers.
  const holdSheet = (
    <ChatHoldSheet
      open={holdOpen}
      onOpenChange={setHoldOpen}
      preview={{ sender: senderName, text: message.type === 'text' ? chatDisplayText : message.type === 'gift' ? message.content : message.type }}
      quickReactions={onReact ? QUICK_CHAT_REACTIONS.slice(0, 6) : null}
      mine={mineReactions}
      onReact={handleQuickReact}
      actions={holdActions}
      scrollActions
      reactors={reactors}
      meta={localTimeLabel}
    />
  );
  const menu = menuPoint.mounted ? (
    <MessageMenu
      point={menuPoint.point}
      onClose={menuPoint.close}
      quickReactions={onReact ? QUICK_CHAT_REACTIONS : null}
      mine={mineReactions}
      onReact={handleQuickReact}
      actions={menuActions}
      reactors={reactors}
      meta={[messageMenuMeta(message.timestamp, message.isEdited), localTimeLabel].filter(Boolean).join(' · ')}
    />
  ) : null;

  return (
    <>
    {holdSheet}
    {menu}
    {whoFor !== null && (
      <ChatReactorsDrawer
        messageId={message.id}
        reactions={message.reactions}
        initialEmoji={whoFor || null}
        onClose={() => setWhoFor(null)}
      />
    )}
    <div
      ref={rowRef}
      onDoubleClick={(e) => dblClickReact(e, message.reactions, currentUserAddress, canDoubleTap && ((emoji) => onReact?.(message.id, emoji)))}
      data-msg-menu-open={menuPoint.point ? '' : undefined}
      id={`chat-msg-${message.id}`}
      data-chat-row
      {...personColourProps(assistant ? ASSISTANT_CHAT_COLOUR : personChatColour(message.userId, message.chatColor, isMine ? { pick: myColour } : null))}
      data-chat-own={isMine || undefined}
      data-chat-replying={replying || undefined}
      // Your own lines sit on a soft filled card, as in group chats, so they
      // stand out from everyone else's. Same text position as other rows.
      className={`flex gap-3 py-2 transition-colors group ${isMine ? 'mx-1.5 my-0.5 rounded-2xl px-2.5' : 'px-4 hover:bg-zinc-800/30'}`}
      {...hold}
    >
      <button
        onClick={handleProfileClick}
        disabled={!isClickable}
        className={`flex-shrink-0 ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
      >
        <ChatAvatar
          src={assistant ? ASSISTANT_AVATAR : message.userAvatar}
          address={assistant ? undefined : message.userId}
          name={senderName}
          className="w-8 h-8"
        />
      </button>
      
      <div data-chat-bubble className="flex-1 min-w-0" {...doubleTap} style={canDoubleTap ? { touchAction: 'manipulation' } : undefined}>
        {/* Reply indicator */}
        {message.replyTo && (
          <button
            type="button"
            onClick={() => {
              const id = message.replyTo!.id;
              if (onReplyPress) {
                onReplyPress(id);
                return;
              }
              const el = document.getElementById(`chat-msg-${id}`);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('ring-1', 'ring-white/40');
                setTimeout(() => el.classList.remove('ring-1', 'ring-white/40'), 2000);
              }
            }}
            className="flex items-center gap-1.5 text-[11px] text-zinc-500 hover:text-zinc-300 mb-0.5 transition-colors"
          >
            <CornerDownRight className="w-3 h-3" />
            <span className="font-medium">{message.replyTo.senderName}</span>
            <span className="truncate max-w-[200px]">{stripBold(message.replyTo.content)}</span>
          </button>
        )}

        <div className="flex items-baseline gap-2">
          <span className="relative inline-flex items-baseline gap-1 shrink min-w-0 pr-3">
            <button
              onClick={handleProfileClick}
              disabled={!isClickable}
              data-chat-name
              className={`font-semibold text-white text-sm truncate ${isClickable ? 'hover:underline cursor-pointer' : 'cursor-default'}`}
            >
              {senderName}
            </button>
            {assistant ? (
              <NameBadge username={ASSISTANT_USERNAME} />
            ) : (
              <>
                <NameBadge address={message.userId} badgeBalance={message.badgeBalance} badgeLock={message.badgeLock} username={message.userHandle} />
                <ChatPetBadge address={message.userId} fit />
              </>
            )}
          </span>
          {assistant && (
            <span className="text-[11px] px-1.5 py-px rounded bg-white/10 text-zinc-300 border border-white/15">
              {_copy('copy.11fb682be0a0', { defaultValue: 'AI' })}
            </span>
          )}
          <ModeratorBadge address={message.userId} moderators={moderators} />

          {/* Everything lives in the message menu (right-click, or this "..." for keyboard). */}
          {canHold && !isEditing && !lineActions && (
            <MessageMoreButton className="ml-auto self-center" onOpen={menuPoint.openAt} />
          )}
        </div>
        
        {message.type === 'text' && isEditing && (
          <InPlaceEditField
            keepOpenOnTouchBlur
            draftKey={`chat:edit:${message.id}`}
            text={message.content}
            caret={editCaret}
            onSave={saveEdit}
            onDone={stopEditing}
            maxLength={500}
            className="text-zinc-300 text-sm whitespace-pre-wrap"
          />
        )}

        {message.type === 'text' && !isEditing && (
            <div>
              {chatDisplayText && (
                <p
                  className={cn("text-zinc-300 text-sm break-words whitespace-pre-wrap", canEdit && !isTranslated && "cursor-text")}
                  onClick={canEdit && !isTranslated ? editOnClick((caret) => startEditing(chatDisplayText === message.content ? caret : null)) : undefined}
                >
                  {renderTextWithLinks(chatDisplayText)}
                </p>
              )}
              <DehubLinkEmbeds links={chatDehubLinks} />
              <AssetRefCards refs={chatAssetRefs} />
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-zinc-500 text-[11px] whitespace-nowrap">{formatDate(message.timestamp)} {formatMessageTime(message.timestamp)}{message.isEdited ? ` · ${_copy('msgMenu.edited', { defaultValue: 'edited' })}` : ''}</span>
                {sendMark}
                {downvoteControl}
                {actionRow}
                {isTranslateLoading && <Loader2 className="w-2.5 h-2.5 text-zinc-500 animate-spin" />}
                {translateError && (
                  <span className="text-zinc-500 text-[11px]">{translateError}</span>
                )}
              </div>
            </div>
        )}
        
        {message.type === 'image' && message.imageUrl && (
          <div className="mt-1">
            <PublicAttachment url={message.imageUrl}>
            <img
              src={chatPhoto(message.imageUrl)}
              alt={_copy("copy.f9c984552075", { defaultValue: "Shared image" })}
              className="max-w-xs max-h-64 rounded-lg object-cover cursor-zoom-in"
              onClick={() => setViewingImage(chatPhoto(message.imageUrl!))}
            />
            </PublicAttachment>
            <FullscreenImageViewerLazy
              images={viewingImage ? [viewingImage] : []}
              initialIndex={0}
              isOpen={!!viewingImage}
              onClose={() => setViewingImage(null)}
              downloadable
            />
            {photoTranslationOpen && (
              <ImageTranslationSheet
                isOpen
                onClose={() => { setPhotoTranslationOpen(false); clearPhotoTranslation(); }}
                isLoading={isPhotoTranslating}
                error={photoTranslateError}
                result={photoTranslation}
              />
            )}
            {message.content && (
              <p className="text-zinc-300 text-sm mt-1 whitespace-pre-wrap">
                {renderTextWithLinks(isTranslated ? translatedText : message.content)}
              </p>
            )}
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-zinc-500 text-[11px] whitespace-nowrap">{formatDate(message.timestamp)} {formatMessageTime(message.timestamp)}{message.isEdited ? ` · ${_copy('msgMenu.edited', { defaultValue: 'edited' })}` : ''}</span>
                {sendMark}
                {downvoteControl}
                {actionRow}
              {isTranslateLoading && <Loader2 className="w-2.5 h-2.5 text-zinc-500 animate-spin" />}
            </div>
          </div>
        )}
        
        {message.type === 'gif' && message.imageUrl && (
          <div className="mt-1">
            <img 
              src={outsideImage(message.imageUrl)} 
              alt="GIF" 
              className="max-w-xs max-h-48 rounded-lg"
            />
            {(downvoteControl || actionRow) && <div className="flex items-center gap-1.5 mt-0.5">{downvoteControl}{actionRow}</div>}
          </div>
        )}

        {message.type === 'audio' && message.audioUrl && (
          <div className="mt-1 flex flex-col gap-1">
            <VoiceWaveformPlayer src={message.audioUrl} />
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-zinc-500 text-[11px] whitespace-nowrap">{formatDate(message.timestamp)} {formatMessageTime(message.timestamp)}{message.isEdited ? ` · ${_copy('msgMenu.edited', { defaultValue: 'edited' })}` : ''}</span>
                {sendMark}
                {downvoteControl}
                {actionRow}
            </div>
          </div>
        )}

        {message.type === 'gift' && (
          <div>
            {message.giftId
              ? <GroupGiftCard id={message.giftId} communityId="global" walletAddress={currentUserAddress} canTake={!!currentUserAddress} />
              : <p className="break-words text-sm text-zinc-300">{message.content}</p>}
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="whitespace-nowrap text-[11px] text-zinc-400">{formatDate(message.timestamp)} {formatMessageTime(message.timestamp)}</span>
              {sendMark}
              {downvoteControl}
              {actionRow}
            </div>
          </div>
        )}

        {/* Link preview cards for URLs in message */}
        {message.type === 'text' && message.content && (
          <ChatLinkPreviews content={message.content} />
        )}

        {message.movedToDebate && (
          <button
            type="button"
            data-kit-chip
            data-kit-worded
            data-size="sm"
            className="mt-1 max-w-full"
            onClick={() => navigate(`/debates?debate=${encodeURIComponent(message.movedToDebate!.id)}`)}
          >
            <ThemedIcon icon="debates" alt="" className="h-4 w-4 shrink-0 object-contain" />
            <span className="shrink-0">{_copy('publicChat.movedToDebate', { defaultValue: 'Moved to debate' })}</span>
            {message.movedToDebate.title && <span className="min-w-0 truncate font-normal opacity-80">{message.movedToDebate.title}</span>}
          </button>
        )}

        {/* Reactions display */}
        <ReactionBar
          reactions={message.reactions ?? {}}
          currentUserAddress={currentUserAddress}
          onReact={onReact}
          onRemoveReaction={onRemoveReaction}
          ownLine={isMine}
          messageId={message.id}
        />
      </div>
    </div>
    </>
  );
}, (props) => props.message, 'ChatMessage'));
