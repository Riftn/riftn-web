import { PublicAttachment } from '@/components/app/chat/PublicAttachment';
import { ChatLinesLoading } from '@/components/app/chat/ChatLoading';
import { formatMessageTime } from '@/i18n/date-locale';
import { outsideImage } from '@/lib/outside-image';
import { FullscreenImageViewerLazy } from '@/components/app/cards/FullscreenImageViewerLazy';
import { useTranslation as _useCopy } from 'react-i18next';
import { formatCount } from '@/lib/format-count';
import { AppState } from '@/components/app/AppState';
import { InPlaceEditField, editOnClick } from '@/components/app/chat/InPlaceEdit';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Live Post Chat Component
 * ========================
 * Displays a live chat feed below the stream on the single post page.
 * Uses the livechat_messages table with realtime subscriptions.
 */

import { Component, memo, startTransition, useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, useContext, type MutableRefObject, type ReactNode, type RefObject, type UIEvent } from 'react';
import { walledRow } from '@/components/ErrorBoundary';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { NameBadge } from '@/components/app/NameBadge';
import { WhaleArrival, WhaleName } from '@/components/app/WhaleName';
import { Loader2, RotateCcw, Pin, CornerDownRight, ArrowUp } from "lucide-react";
import { MessageMenu, type MessageMenuAction } from '@/components/app/chat/MessageMenu';
import { placeMessageMenu } from '@/components/app/chat/message-menu-position';
import { menuIcons, messageMenuMeta, keepBrowserMenu, useMenuPoint, MessageMoreButton, copyMediaWithToast } from '@/components/app/chat/message-menu-kit';
import { ReactionGlyph, RollingCount, useReactionHost } from '@/components/app/chat/ReactionArrival';
import { copyableMediaUrl } from '@/lib/copy-media';
import { useSaveGifAction } from '@/components/app/chat/SavedGifs';
import { ChatReactorsDrawer } from '@/components/app/chat/ChatReactorsDrawer';
import Eye from "@/components/ui/cut-icons/visibility";
import Languages from "@/components/ui/cut-icons/language";
import Pencil from "@/components/ui/cut-icons/edit";
import Trash2 from "@/components/ui/cut-icons/delete";
import Clock from "@/components/ui/cut-icons/clock";
import Ban from "@/components/ui/cut-icons/blocked";
import ShieldCheck from "@/components/ui/cut-icons/security";

import MessageSquare from "@/components/ui/cut-icons/messages";
import Mic from "@/components/ui/cut-icons/mic";
import X from "@/components/ui/cut-icons/close";

import { ChatLinkTextarea } from '@/components/app/chat/ChatLinkTextarea';
import { PastedGif } from '@/components/app/chat/PastedGif';
import { pastedGif } from '@/lib/pasted-gif';
import { StreamBotCommands } from './StreamBotCommands';
import { UserMentionDropdown } from '@/components/app/mentions';
import { useMention } from '@/hooks/use-mention';
import { useDraft } from '@/hooks/use-draft';
import { LiveClearedLine, newestSpokenLine } from '@/components/app/live/LiveClearedLine';
import { LiveChatFlowContext, LiveClearScreenContext, LiveClearedLineContext, LiveRoomOfflineContext, LiveTabChatContext, LiveWatchPanelContext, ReplayChatOverlayContext, useLiveViewerActions } from '@/components/app/live/live-viewer-actions';
import { PointsIcon } from '@/components/app/live/points/PointsIcon';
import { starterRewardName } from '@/components/app/live/points/useRewardNames';
import { GivePointsSheet, type GiveTarget } from '@/components/app/live/points/GivePointsSheet';
import { useQuery as useGivingQuery } from '@tanstack/react-query';
import { getStreamRewards } from '@/lib/api/dehub/live-rewards';
import { PointsButton } from '@/components/app/live/points/PointsButton';
import { StreamChatRewards } from '@/components/app/live/points/StreamChatRewards';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { renderTextWithLinks } from '@/components/app/TranslatableText';
import { DehubLinkEmbeds, useDehubLinks } from '@/components/app/cards/DehubLinkEmbedsLazy';
import { stripDehubLinkMatches } from '@/lib/dehub-links';
import { InlineEmoji } from '@/components/app/emoji/EmojiText';
import { useTranslation as useTextTranslation } from '@/components/app/TranslatableText';
import { useLiveChatMessages } from '@/hooks/use-livechat';
import { usePublicTyping } from '@/hooks/use-public-typing';
import { typingLine } from '@/lib/community-typing';
import { useStreamAudience } from '@/hooks/use-stream-audience';
import { useLiveAudience } from '@/hooks/use-live-audience';
import { LiveAudienceSheet } from '@/components/app/live/LiveAudienceSheet';
import { isAtEnd, useFollowNewest } from '@/hooks/use-follow-newest';
import { UnreadJumpButton } from '@/components/app/chat/UnreadJump';
import { glideToBottom } from '@/lib/chat-lines-below';
import { useAuth } from '@/contexts/AuthContext';
import { SendStatus } from '@/components/app/chat/SendStatus';
import '@/styles/tip-wall.css';
import '@/styles/live-chat-send.css';
import { flyChatLine, prefersReducedMotion, type FlyFrom } from '@/lib/live-chat-fly';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import { getMediaUrl, getAuthToken, uploadLiveChatVoice, uploadChatImage } from '@/lib/api/dehub';
import { addStreamModerator, banFromStreams, pinLiveChatMessage, timeOutInStream, unpinLiveChatMessage, streamChatRoomId } from '@/lib/api/dehub/livechat';
import { VoiceRecorder } from '@/components/app/chat/VoiceRecorder';
import { VoiceWaveformPlayer } from '@/components/app/chat/VoiceWaveformPlayer';
import { EmojiGifPicker } from '@/components/app/chat/EmojiGifPicker';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { SupabaseLiveChatMessage } from '@/hooks/use-livechat';
import { useStreamChatMoments } from '@/hooks/use-stream-chat-joins';
import type { StreamActivity } from '@/lib/api/dehub/livestream';
import { DhbAmount } from '@/components/app/DhbAmount';
import { useTranslation as useI18n } from 'react-i18next';
import { useSwipeReply } from '@/hooks/use-swipe-reply';
import { useHoldMenu } from '@/hooks/use-hold-menu';
import { useSwipeAway } from '@/hooks/use-swipe-away';
import { LiveChatAwayTab } from '@/components/app/live/LiveChatAwayTab';
import { useHoldDragClear } from '@/hooks/use-hold-drag-clear';
import { ChatHoldSheet, isTouchHold, type ChatHoldAction } from '@/components/app/chat/ChatHoldSheet';
import { QUICK_CHAT_REACTIONS } from '@/components/app/chat/reaction-options';
import Reply from '@/components/ui/cut-icons/reply';
import Copy from '@/components/ui/cut-icons/copy';
import type { ChatCreatorBadge } from '@/lib/live/chat-badges';
import type { BadgeLock } from '@/lib/staking-badges';
import { useFocusChatMessage, chatMessageDomId } from '@/hooks/use-focus-chat-message';
import { canLinkMessage, copyChatMessageLink, copyLinkLabel, useLinkedMessage } from '@/lib/chat-message-link';
import { PUBLIC_CHAT_ACCEPT, validatePublicChatMedia } from '@/lib/public-chat-media';
import { sendPublicChatImage } from '@/lib/public-chat-attachment';
import { Flag, ImagePlus, Link2 } from 'lucide-react';
import { dblClickReact } from '@/lib/dblclick-reply';
import { stripBold } from '@/lib/bold-markup';
import { personName } from '@/lib/person-name';
import { PersonName } from '@/components/app/person/PersonName';
import { usePostActivity } from '@/hooks/use-post-activity';
import { usePostActivityText } from '@/components/app/post-activity/PostActivityLine';

/** Avatar with cascading fallback: primary → CDN → initials */
function LiveChatAvatar({ src, address, name }: { src?: string | null; address?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const [cdnFailed, setCdnFailed] = useState(false);
  const cdnUrl = address ? buildAvatarCdnFallbackUrl(address, src ?? undefined) : undefined;
  const activeSrc = failed ? cdnUrl : (src ?? undefined);
  return (
    <Avatar data-live-chat-avatar className="w-6 h-6 flex-shrink-0 mt-0.5">
      {activeSrc && !cdnFailed && (
        <AvatarImage
          src={activeSrc}
         
          onError={() => failed ? setCdnFailed(true) : setFailed(true)}
        />
      )}
      <AvatarFallback className="bg-zinc-700 text-white text-[10px]">
        {name[0]?.toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

/** Badges earned from this stream's creator: their limited-time badges and the hype train badge. */
function CreatorBadges({ badges }: { badges?: ChatCreatorBadge[] }) {
  if (!badges?.length) return null;
  return (
    <span className="inline-flex shrink-0 items-baseline gap-0.5">
      {badges.map((b) => (
        <span key={b.id} title={b.name} aria-label={b.name} role="img" className="text-[0.9em] leading-none">
          {b.emoji}
        </span>
      ))}
    </span>
  );
}

function LiveMessageBody({ onReply, children }: { onReply?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useSwipeReply(ref, onReply);
  return <div ref={ref} data-swipe-reply={onReply ? '' : undefined} className="flex items-start gap-2">{children}</div>;
}

/** What the hold menu needs to offer Translate / Show original for one line. */
interface TranslateHandle {
  isTranslated: boolean;
  toggle: () => void;
}

/**
 * A text line. No Translate button on it: Translate lives in the line's hold /
 * right-click menu, so the line only says what happened — translating, or
 * translated with the way back.
 */
function TranslatableChatMsg({ content, onHandle, onEditAt }: { content: string; onHandle: (handle: TranslateHandle | null) => void; onEditAt?: (caret: number | null) => void }) {
  const { t } = useI18n();
  const {
    isTranslated,
    translatedText,
    isLoading: isTranslateLoading,
    error: translateError,
    isTooShort,
    inReaderLanguage,
    handleTranslate,
    handleShowOriginal,
  } = useTextTranslation(content, 'chat');

  // A line already in the reader's language offers no Translate.
  const noOffer = isTooShort || (inReaderLanguage && !isTranslated);
  useEffect(() => {
    onHandle(noOffer ? null : { isTranslated, toggle: isTranslated ? handleShowOriginal : handleTranslate });
  }, [onHandle, noOffer, isTranslated, handleTranslate, handleShowOriginal]);
  useEffect(() => () => onHandle(null), [onHandle]);

  // Links to our own things (a community, a request, a page) show as cards
  // under the line, and the text drops the URL the card stands for.
  const { links, displayText } = useDehubLinks(content);
  const shownText = isTranslated ? stripDehubLinkMatches(translatedText, links) : displayText;

  return (
    <div>
      {shownText.trim() && (
        // Your own words edit in place: click into them and type.
        <p
          className={cn("live-message-body text-sm text-zinc-300 break-words whitespace-pre-wrap", onEditAt && !isTranslated && "cursor-text")}
          onClick={onEditAt && !isTranslated ? editOnClick((caret) => onEditAt(shownText === content ? caret : null)) : undefined}
        >
          {renderTextWithLinks(shownText)}
        </p>
      )}
      {links.length > 0 && (
        <div data-live-chat-cards className="max-w-[320px]">
          <DehubLinkEmbeds links={links} compact />
        </div>
      )}
      {!isTooShort && (isTranslateLoading || isTranslated || translateError) && (
        <div className="flex items-center gap-1 mt-0.5">
          {isTranslateLoading ? (
            <Loader2 className="w-2.5 h-2.5 text-zinc-500 animate-spin" />
          ) : isTranslated ? (
            <button type="button" onClick={handleShowOriginal} className="flex min-h-8 items-center gap-1 text-xs text-zinc-300 hover:text-white transition-colors">
              <RotateCcw className="w-3 h-3" />
              {t('common.showOriginal')}
            </button>
          ) : null}
          {translateError && (
            <span className="text-zinc-500 text-[11px]">{translateError}</span>
          )}
        </div>
      )}
    </div>
  );
}

const LIVE_NAME_COLORS = ['#96E6FF', '#FFD3A6', '#9EF4CE', '#E1C5FF', '#FFBBD5', '#FFEB96'];
function liveNameColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return LIVE_NAME_COLORS[hash % LIVE_NAME_COLORS.length];
}

interface LivePostChatProps {
  totalViews?: number;
  /**
   * The post's tokenId — what the stream's chat room is keyed on.
   *
   * It used to be whatever each caller happened to have: the post page passed
   * the tokenId, the broadcaster passed the stream's Mongo ObjectId, and the
   * two never matched. Nobody noticed, because the backend discarded the room
   * id and put every message in the platform's global room — so host and
   * viewers were in the same conversation by accident, along with everyone
   * else on Riftn. Now that rooms are real, both ends have to name the same
   * one, and the tokenId is the only id both callers have.
   */
  tokenId: string;
  /**
   * The stream's Mongo ObjectId — the id every /api/live/{id}/* route takes,
   * NOT the numeric tokenId above. Only used to resolve the audience figure in
   * the header; the chat itself is keyed by tokenId. Omit it and the header
   * simply carries no number.
   */
  streamId?: string;
  isOffline?: boolean;
  /** Whether the current user is the stream host (can pin messages) */
  isHost?: boolean;
  /** The desktop broadcaster owns the menu and its pointer/focus handling. */
  menuInDrawer?: boolean;
  /** The host's own list of viewers, opened from the count instead of the public one. */
  onViewers?: () => void;
  /**
   * Render over the video instead of inside a card.
   *
   * The broadcaster's phone layout is full-bleed — the camera IS the screen —
   * so a bordered slab with its own header sat on the picture like a sticker,
   * and its viewer count repeated the one already in the corner. Overlay mode
   * drops the chrome: no panel, no header, messages ride the shade that
   * darkens the foot of the screen, and the list masks out as it climbs so
   * old lines dissolve into the frame instead of meeting a hard edge.
   */
  overlay?: boolean;
}

/** The timeouts a creator or moderator can hand out from a chat line. */
const TIMEOUTS = [
  { seconds: 60, key: 'timeout1m' },
  { seconds: 600, key: 'timeout10m' },
  { seconds: 3600, key: 'timeout1h' },
] as const;

/** What a line can do. One object for the life of the chat, so it never redraws a line. */
interface LineActs {
  reply: (msg: SupabaseLiveChatMessage) => void;
  react: (msg: SupabaseLiveChatMessage, emoji: string) => void;
  toggleReaction: (msg: SupabaseLiveChatMessage, emoji: string) => void;
  showReactors: (id: string) => void;
  goTo: (id: string) => void;
  give: (target: GiveTarget) => void;
  edit: (msg: SupabaseLiveChatMessage, caret: number | null) => void;
  saveEdit: (msg: SupabaseLiveChatMessage, next: string) => ReturnType<LiveChat['editMessage']>;
  stopEditing: () => void;
  viewImage: (url: string) => void;
  translateHandleFor: (id: string) => (handle: TranslateHandle | null) => void;
  retry: (key: string) => void;
  discard: (key: string) => void;
  openMenu: (msg: SupabaseLiveChatMessage, point: { x: number; y: number }) => void;
}
type LiveChat = ReturnType<typeof useLiveChatMessages>;

interface LiveChatLineProps {
  msg: SupabaseLiveChatMessage;
  moment?: StreamActivity;
  /** How the line arrives (a leading space, then its classes), or nothing. */
  land: string;
  overlay: boolean;
  viewer?: string;
  mine: boolean;
  pinned: boolean;
  editing: boolean;
  editCaret: number | null;
  canReply: boolean;
  /** Some line is held: none of them may swipe. */
  holding: boolean;
  canGive: boolean;
  rows: MutableRefObject<Map<string, HTMLDivElement>>;
  act: LineActs;
}

/**
 * One line of the chat. It redraws only when something about that line
 * changes: every new message used to redraw the whole list, and the scroll
 * under the reader's finger waited for it.
 */
const LiveChatLine = memo(walledRow(function LiveChatLine({ msg, moment, land, overlay, viewer, mine, pinned, editing, editCaret, canReply, holding, canGive, rows, act }: LiveChatLineProps) {
  const { t } = useI18n();
  const _copy = t;
  if (msg.message_type === 'system' && msg.id.startsWith('activity:report:')) {
    return (
      <div data-post-activity="report" className={`flex items-center gap-2 py-1 px-1 rounded-lg${land}`}>
        <span className="w-6 flex justify-center flex-shrink-0"><Flag className="w-3.5 h-3.5 text-zinc-500" strokeWidth={2} aria-hidden /></span>
        <span className="flex-1 min-w-0 text-xs text-zinc-400">{msg.content}</span>
      </div>
    );
  }
  if (msg.message_type === 'system') {
    const who = personName({ displayName: msg.sender_display_name, username: msg.sender_username }, _copy("copy.f541591bfa86", { defaultValue: "A viewer" }));
    const face = msg.sender_avatar_url ? buildAvatarUrl(msg.sender_address, msg.sender_avatar_url) : undefined;
    return (
      <div className={`flex items-start gap-2 py-1 px-1 rounded-lg${land}`}>
        <LiveChatAvatar src={face} address={msg.sender_address || undefined} name={who} />
        <div className="flex-1 min-w-0 text-xs">
          {moment?.type === 'join'
            ? <WhaleArrival address={msg.sender_address} username={msg.sender_username} badgeBalance={moment.badgeBalance} badgeLock={moment.badgeLock} at={msg.created_at} overLive={overlay}><PersonName address={msg.sender_address} person={{ displayName: msg.sender_display_name, username: msg.sender_username }} fallback={who} /></WhaleArrival>
            : moment?.type !== 'follow' && <span className="font-semibold text-white"><PersonName address={msg.sender_address} person={{ displayName: msg.sender_display_name, username: msg.sender_username }} fallback={who} /></span>}
          {moment?.type === 'gift' ? (
            <>
              <span className="text-zinc-400 ml-1.5">
                {t('live.chatSentGift')}
                <DhbAmount amount={moment.giftAmount} currency={moment.giftCurrency} iconClassName="h-3 w-3" className="ml-1" />
              </span>
              {msg.content && (
                <p className="chat-body text-zinc-300 break-words whitespace-pre-wrap mt-0.5"><InlineEmoji value={msg.content} /></p>
              )}
            </>
          ) : moment?.type === 'pointsGift' ? (
            <span className="text-zinc-400 ml-1.5 inline-flex items-center gap-1 align-middle" data-points-gift-line>
              <PointsIcon className="h-3 w-3" />
              {msg.content}
            </span>
          ) : moment?.type === 'reward' ? (
            <>
              <span className="text-zinc-400 ml-1.5 inline-flex items-center gap-1 align-middle">
                <PointsIcon className="h-3 w-3" />
                {t('livePoints.chatRedeemedShort')}
                <span className="font-semibold text-white">{starterRewardName(moment.rewardTitle ?? '', t)}</span>
              </span>
              {moment.message && (
                <p className="chat-body text-zinc-300 break-words whitespace-pre-wrap mt-0.5">{moment.message}</p>
              )}
            </>
          ) : (
            <span className="text-zinc-400 ml-1.5"><InlineEmoji value={msg.content} /></span>
          )}
        </div>
      </div>
    );
  }
  const avatarUrl = msg.sender_avatar_url
    ? buildAvatarUrl(msg.sender_address, msg.sender_avatar_url)
    : undefined;
  const displayName = personName({ displayName: msg.sender_display_name, username: msg.sender_username });
  const reply = canReply && !editing
    ? () => act.reply(msg)
    : undefined;

  return (
    <div
      id={chatMessageDomId(msg.id)}
      ref={(el) => { if (el) rows.current.set(msg.id, el); else rows.current.delete(msg.id); }}
      data-live-msg={msg.id}
      onDoubleClick={(e) => dblClickReact(e, msg.reactions, viewer, canReply && !editing && !mine && !msg.send_state && ((emoji) => act.react(msg, emoji)))}
      data-chat-row
      className={`group py-1.5 px-1 rounded-lg transition-colors duration-700 ${pinned ? 'bg-white/[0.06]' : ''}${land}`}
    >
      <LiveMessageBody onReply={!holding && !msg.send_state && !msg.id.startsWith('temp-') ? reply : undefined}>
        <LiveChatAvatar src={avatarUrl} address={msg.sender_address} name={displayName} />
        <div className="flex-1 min-w-0">
          {msg.reply_to && (
            <button
              type="button"
              onClick={() => act.goTo(msg.reply_to!.id)}
              className="mb-0.5 flex min-w-0 max-w-full items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
            >
              <CornerDownRight className="h-3 w-3 shrink-0" />
              {/* min-w-0: a flex item will not shrink below its text
                  by itself, so a long quoted line pushed the whole
                  list sideways on phones. */}
              <span className="max-w-[45%] shrink-0 truncate font-semibold">{msg.reply_to.sender_name}</span>
              <span className="min-w-0 truncate">{stripBold(msg.reply_to.content)}</span>
            </button>
          )}
          <div className="flex items-baseline gap-1.5">
            <span style={overlay ? { color: liveNameColor(displayName) } : undefined} className="relative inline-flex items-baseline gap-1 shrink min-w-0 pr-3">
              {canGive ? (
                <button
                  type="button"
                  data-give-points-name
                  onClick={() => act.give({ to: msg.sender_username || msg.sender_address, name: displayName })}
                  title={t('livePoints.give.titleTo', { name: displayName })}
                  className="text-[13px] font-semibold text-inherit truncate max-w-[120px] hover:underline"
                >
                  <WhaleName address={msg.sender_address} username={msg.sender_username} badgeBalance={msg.sender_badge_balance} badgeLock={msg.sender_badge_lock} overLive={overlay}><PersonName address={msg.sender_address} person={{ displayName: msg.sender_display_name, username: msg.sender_username }} /></WhaleName>
                </button>
              ) : (
                <span className="text-[13px] font-semibold text-inherit truncate max-w-[120px]">
                  <WhaleName address={msg.sender_address} username={msg.sender_username} badgeBalance={msg.sender_badge_balance} badgeLock={msg.sender_badge_lock} overLive={overlay}><PersonName address={msg.sender_address} person={{ displayName: msg.sender_display_name, username: msg.sender_username }} /></WhaleName>
                </span>
              )}
              <NameBadge address={msg.sender_address} badgeBalance={msg.sender_badge_balance} badgeLock={msg.sender_badge_lock} username={msg.sender_username} />
              <CreatorBadges badges={msg.sender_creator_badges} />
            </span>
            {pinned && <Pin className="w-2.5 h-2.5 text-zinc-300 fill-current shrink-0" />}
          </div>
          {editing ? (
            <InPlaceEditField
              draftKey={`chat:edit:${msg.id}`}
              text={msg.content || ''}
              caret={editCaret}
              onSave={(next) => act.saveEdit(msg, next)}
              onDone={act.stopEditing}
              maxLength={500}
              className="text-sm text-zinc-300 whitespace-pre-wrap"
            />
          ) : (msg.message_type === 'audio' || msg.message_type === 'voice') && (msg.audio_url || msg.image_url) ? (
            <div className="mt-1">
              <VoiceWaveformPlayer src={msg.audio_url || msg.image_url || ''} />
            </div>
          ) : msg.message_type === 'image' && msg.image_url ? (
            <>
            <PublicAttachment url={msg.image_url}><img src={getMediaUrl(msg.image_url)} alt="" className="max-w-full max-h-24 rounded mt-0.5 cursor-zoom-in" onClick={() => act.viewImage(getMediaUrl(msg.image_url) || msg.image_url!)} /></PublicAttachment>
            {msg.content && <span className="block break-words">{msg.content}</span>}
            </>
          ) : msg.message_type === 'gif' && (msg.image_url || msg.content) ? (
            <img src={outsideImage(msg.image_url || msg.content)} alt="GIF" className="max-w-full max-h-44 rounded mt-0.5" />
          ) : (
            <TranslatableChatMsg
              content={msg.content}
              onHandle={act.translateHandleFor(msg.id)}
              onEditAt={mine && !msg.send_state && !msg.id.startsWith('temp-') ? (caret) => act.edit(msg, caret) : undefined}
            />
          )}
          {/* Over the picture the lines carry no clock (TikTok style);
              your own line still shows its sending state. */}
          <span className={cn('text-[11px] text-zinc-400 mt-0.5 items-center gap-1.5', overlay && !msg.client_key ? 'hidden' : 'flex')}>
            {!overlay && formatMessageTime(new Date(msg.created_at))}
            {msg.client_key && (
              <SendStatus
                state={msg.send_state}
                onRetry={() => act.retry(msg.client_key!)}
                onDiscard={() => act.discard(msg.client_key!)}
              />
            )}
          </span>
          <StreamReactionChips
            messageId={msg.id}
            reactions={msg.reactions}
            viewer={viewer}
            onChip={(emoji) => (mine ? act.showReactors(msg.id) : act.toggleReaction(msg, emoji))}
            overVideo={overlay}
          />
        </div>
        {/* One "..." on hover: every action lives in the message menu, as in Public Chat. */}
        {!editing && !(msg.client_key && msg.send_state === 'failed') && (
          <MessageMoreButton
            className="mt-0.5"
            onOpen={(point) => act.openMenu(msg, point)}
          />
        )}
      </LiveMessageBody>
    </div>
  );
}, (props) => props.msg, 'LiveChatLine'));

/** Most browsers keep the reader's place when lines above come or go. Safari does not. */
const browserKeepsPlace = () => typeof CSS !== 'undefined' && !!CSS.supports?.('overflow-anchor', 'auto');

/**
 * The lines themselves. Older ones joining above, or the oldest dropping off,
 * must not move what is being read: measured just before they change and put
 * back before the screen paints.
 *
 * A gap between flex items, not space-y: that rule looks at each line's
 * neighbours, so one line leaving restyled every line after it.
 */
class ChatLines extends Component<{ listRef: RefObject<HTMLElement>; boxRef: RefObject<HTMLDivElement>; children: ReactNode }> {
  getSnapshotBeforeUpdate(before: { children: ReactNode }) {
    const list = this.props.listRef.current;
    const lines = this.props.boxRef.current?.children;
    if (!list || !lines?.length || before.children === this.props.children || browserKeepsPlace()) return null;
    const edge = list.getBoundingClientRect().top;
    let low = 0;
    let high = lines.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (lines[mid].getBoundingClientRect().bottom > edge) high = mid;
      else low = mid + 1;
    }
    return { line: lines[low], top: lines[low].getBoundingClientRect().top };
  }

  componentDidUpdate(_props: unknown, _state: unknown, kept: { line: Element; top: number } | null) {
    const list = this.props.listRef.current;
    if (!list || !kept?.line.isConnected) return;
    const moved = kept.line.getBoundingClientRect().top - kept.top;
    if (Math.abs(moved) >= 1) list.scrollTop += moved;
  }

  render() {
    return <div ref={this.props.boxRef} className="flex flex-col gap-1 py-1">{this.props.children}</div>;
  }
}

/** Lines drawn while the reader is at the newest one (see shownMessages). */
const CHAT_TAIL_LINES = 80;
/** Older lines join this many at a time once the reader scrolls back. */
const CHAT_MORE_LINES = 20;
/** How far past its size the drawn list may run before its oldest lines go, all at once. */
const CHAT_SPARE_LINES = 40;
/** Back at the newest line for this long, the older ones are let go again. */
const CHAT_SETTLED_MS = 2000;

/** What people said waits this long at most for who joined, tipped and liked. */
const MOMENTS_WAIT_MS = 2000;
/** A room this many people came into has more lines than fit over the picture, so the grey ones fill that place too. */
const FULL_ROOM_VIEWS = 10;

export function LivePostChat({ tokenId, streamId: liveStreamId, totalViews, isOffline: offlineProp = false, isHost = false, overlay: overlayProp = false, menuInDrawer = false, onViewers }: LivePostChatProps) {
  // The desktop watch room asks for the flowing overlay through context, since
  // it only holds the chat as an opaque slot.
  const flow = useContext(LiveChatFlowContext);
  const overlay = overlayProp || !!flow;
  const isOffline = useContext(LiveRoomOfflineContext) ?? offlineProp;
  const replayOverlay = useContext(ReplayChatOverlayContext);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const hideMessages = replayOverlay && chatCollapsed;
  // A mention notification names the line that tagged the reader.
  useFocusChatMessage();
  const { t: _copy } = _useCopy();
  // A tapped photo opens full screen, with Download.
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  // Gift, share and the reaction thumb, when a full-bleed viewer is around
  // this chat. They share the composer's row — see live-viewer-actions.
  const viewerActions = useLiveViewerActions();
  const watchPanel = useContext(LiveWatchPanelContext);
  const underTab = useContext(LiveTabChatContext);
  const clearScreen = useContext(LiveClearScreenContext);
  const { t } = useI18n();
  const streamId = tokenId ? streamChatRoomId(tokenId) : '';
  // The card unmounts every time the post scrolls out of the feed, so without
  // this a line typed under a stream is gone the moment you look away.
  // Detach the stored draft on end so the composer also remeasures at its
  // empty height. Keep the saved words if the host resumes the same room.
  const [newMessage, setNewMessage] = useDraft(streamId && !isOffline ? `live:${streamId}` : null);
  const linesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // The box grows with the message (up to 128px, like the other chat boxes)
  // so everything typed stays in view, and it eases to each new height
  // instead of jumping a line at a time. The words stay put while it grows:
  // the box is held at its old height scrolled to the caret, then eased up,
  // so its top edge glides over the lines above.
  const [photo, setPhoto] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [replyTo, setReplyTo] = useState<SupabaseLiveChatMessage | null>(null);
  const boxHeightRef = useRef<number | null>(null);
  const boxFitRef = useRef({ mode: '', length: 0, least: Infinity });
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    // Measuring means collapsing the box, which restyles the whole page several
    // times: a tenth of a second for every letter. Most letters change nothing,
    // so measure only when the words may need another height.
    const fit = boxFitRef.current;
    const mode = `${overlay}:${replyTo?.id ?? ''}`;
    if (fit.mode !== mode) Object.assign(fit, { mode, least: Infinity });
    else {
      const longer = newMessage.length >= fit.length;
      const height = boxHeightRef.current ?? 0;
      fit.length = newMessage.length;
      const full = longer && height >= 128;
      const settled = longer || height <= fit.least;
      if (full || (settled && el.scrollHeight <= el.clientHeight)) return;
    }
    fit.length = newMessage.length;
    const before = el.offsetHeight;
    const keepScroll = el.scrollTop;
    const atEnd = el.selectionStart === el.value.length;
    el.style.transition = 'none';
    el.style.height = 'auto';
    const target = Math.min(el.scrollHeight + (el.offsetHeight - el.clientHeight), 128);
    fit.least = Math.min(fit.least, target);
    if (boxHeightRef.current === null || Math.abs(before - target) < 1) {
      el.style.height = `${target}px`;
      el.scrollTop = atEnd ? el.scrollHeight : keepScroll;
      el.style.transition = '';
      boxHeightRef.current = target;
      return;
    }
    el.style.height = `${before}px`;
    el.scrollTop = atEnd ? el.scrollHeight : keepScroll;
    void el.offsetHeight;
    el.style.transition = '';
    el.style.height = `${target}px`;
    boxHeightRef.current = target;
  }, [newMessage, overlay, replyTo]);
  // While you type, the whole row is the message box: the viewer's buttons
  // slide away and the box widens into their space, then they slide back
  // when the keyboard goes. Focus counts, so the first letter moves nothing.
  // Only focus counts: a saved draft used to keep the buttons folded away
  // after you clicked off the box, with no way to get them back.
  const [boxFocused, setBoxFocused] = useState(false);
  useEffect(() => {
    if (!isOffline) return;
    setBoxFocused(false);
    setReplyTo(null);
    setPhoto(null);
  }, [isOffline]);
  const typing = boxFocused;
  // Clicking anywhere off the row puts the box down, even on a player
  // that keeps focus where it is when pressed.
  const composeRowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!boxFocused) return;
    const onDown = (e: PointerEvent) => {
      const row = composeRowRef.current;
      if (row && e.target instanceof Node && row.contains(e.target)) return;
      textareaRef.current?.blur();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [boxFocused]);
  // The send key stays mounted while it folds away.
  const [keyLeaving, setKeyLeaving] = useState(false);
  useEffect(() => { setPhoto(null); }, [streamId, replyTo?.id]);
  // A pasted GIF, shown above the box until it is sent.
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const showSend = !isOffline && (typing || !!newMessage.trim() || !!photo || !!gifUrl);
  const wasShowingSendRef = useRef(showSend);
  useEffect(() => {
    if (wasShowingSendRef.current && !showSend) {
      setKeyLeaving(true);
      const id = window.setTimeout(() => setKeyLeaving(false), 180);
      wasShowingSendRef.current = showSend;
      return () => window.clearTimeout(id);
    }
    wasShowingSendRef.current = showSend;
    setKeyLeaving(false);
    return undefined;
  }, [showSend]);
  // The viewer's buttons' own width, so folding them eases from exactly there.
  const actionsRef = useRef<HTMLDivElement>(null);
  const [actionsWidth, setActionsWidth] = useState<number | null>(null);
  useEffect(() => {
    const el = actionsRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (el.offsetWidth > 0) setActionsWidth(el.offsetWidth); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [overlay]);
  // Sending: your words fly from the box into their line in the chat.
  const rootRef = useRef<HTMLDivElement>(null);
  const pendingFlightRef = useRef<{ text: string; from: FlyFrom } | null>(null);
  const flownKeysRef = useRef<Set<string>>(new Set());
  const startedFlightsRef = useRef<Set<string>>(new Set());
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const { typingNames, onTypingActivity } = usePublicTyping(offlineProp ? null : streamId, walletAddress);
  const typingText = typingLine(typingNames, t);
  // The words stay while the line closes, so it never blinks empty.
  const lastTypingText = useRef('');
  if (typingText) lastTypingText.current = typingText;

  // Pinned message state — prefer server-side is_pinned, fallback to local
  const [pinnedMessageId, setPinnedMessageId] = useState<string | null>(null);
  const [isPinning, setIsPinning] = useState(false);
  const [contextMenuMsg, setContextMenuMsg] = useState<SupabaseLiveChatMessage | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });
  // Same as a Requests comment: the words become the field, a pause saves.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCaret, setEditCaret] = useState<number | null>(null);
  const stopEditing = useCallback(() => setEditingId(null), []);


  const mention = useMention({
    inputRef: textareaRef,
    onMentionInsert: (_user, newText) => setNewMessage(newText),
  });

  const { messages: chatMessages, isLoading: messagesLoading, send, retrySend, discardSend, editMessage, deleteMessage, addReaction, removeReaction, isModerator, isBanned: bannedHere, mutedUntil, staff, isSuperModerator } = useLiveChatMessages(streamId);
  // The stream's creator and the moderators they appointed act on other people's lines.
  const canModerate = isHost || isModerator;
  // Platform moderators can only be timed out or banned by a super moderator.
  const canModerateSender = (address?: string | null) =>
    canModerate && !!address && (isSuperModerator || !staff.includes(address.toLowerCase()));
  // A stream timeout quiets this viewer here until it runs out, then lets go.
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const left = mutedUntil ? mutedUntil - Date.now() : 0;
    setMuted(left > 0);
    if (left <= 0) return;
    const id = setTimeout(() => setMuted(false), left);
    return () => clearTimeout(id);
  }, [mutedUntil]);
  // Joins and gifts, as the app's chat has always drawn them: a row with the
  // viewer's face and name, then what they did. They used to be a bare grey
  // line with no avatar, and gifts were not in the chat at all.
  const { joins: allMoments, loaded: momentsLoaded } = useStreamChatMoments(liveStreamId, isOffline);
  // They open together: whichever came second pushed the first ones away.
  const [waitedForMoments, setWaitedForMoments] = useState(false);
  const isLoading = messagesLoading || (!momentsLoaded && !waitedForMoments);
  useEffect(() => {
    if (messagesLoading || momentsLoaded) return;
    const timer = setTimeout(() => setWaitedForMoments(true), MOMENTS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [messagesLoading, momentsLoaded]);
  // After the stream, arrivals are noise around what people said: a replay
  // keeps the messages, gifts, follows and the reactions people sent.
  const moments = useMemo(
    () => (isOffline ? allMoments.filter((m) => m.type !== 'join') : allMoments),
    [allMoments, isOffline],
  );
  // On a replay the post's own activity joins the room's lines: likes from
  // people whose likes are public, reposts, and nameless reports.
  const postActivity = usePostActivity(tokenId, isOffline);
  const activityText = usePostActivityText();
  // Built once per change of the lines, not on every render: typing a single
  // letter used to re-sort the whole room.
  const momentById = useMemo(() => new Map(moments.map((m) => [`system:${m.id}`, m])), [moments]);
  // The arrivals and gifts are lines of their own, made once each: a message
  // landing, or one more like, must not make them all look new.
  const momentRows = useMemo(() => {
    const made = new WeakMap<StreamActivity, SupabaseLiveChatMessage>();
    return (moment: StreamActivity) => {
      let row = made.get(moment);
      if (!row) made.set(moment, (row = {
        id: `system:${moment.id}`, room_id: streamId, sender_address: moment.address || '',
        sender_username: moment.username || null, sender_display_name: moment.displayName || null,
        sender_avatar_url: moment.avatarUrl || null,
        content: moment.type === 'follow'
          ? t('liveOverlay.newFollower', { name: personName({ username: moment.username }, _copy("copy.f541591bfa86", { defaultValue: "A viewer" })) })
          : moment.type === 'reaction'
          ? t('live.chatReaction', { defaultValue: 'sent {{taps}}x {{emoji}}', taps: moment.taps, emoji: moment.reactionEmoji })
          : moment.type === 'gift'
          ? (moment.message || '')
          : moment.type === 'giftSub'
            ? t('liveHype.chat.giftedSubs', { count: moment.giftCount ?? 1 })
            : moment.type === 'reward'
              ? t('livePoints.chatRedeemed', { title: starterRewardName(moment.rewardTitle || '', t) }) + (moment.message ? `: ${moment.message}` : '')
            : moment.type === 'pointsGift'
              ? t('livePoints.give.chatLine', { amount: formatCount(moment.pointsAmount ?? 0), name: moment.recipientName || '' })
            : t('live.chatJoined'),
        message_type: 'system', image_url: null, is_pinned: false, created_at: moment.timestamp,
      }));
      return row;
    };
  }, [streamId, t, _copy]);
  const activityRows = useMemo(() => postActivity.map((line): SupabaseLiveChatMessage => ({
    id: `activity:${line.id}`, room_id: streamId, sender_address: line.address || '',
    sender_username: line.username || null, sender_display_name: line.displayName || null,
    sender_avatar_url: line.avatarImageUrl || null,
    content: activityText(line),
    message_type: 'system', image_url: null, is_pinned: false, created_at: line.at,
  })), [postActivity, activityText, streamId]);
  const messages: SupabaseLiveChatMessage[] = useMemo(
    () => [...chatMessages, ...moments.map(momentRows), ...activityRows]
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)),
    [chatMessages, moments, momentRows, activityRows],
  );
  // While the reader sits at the newest line only the tail is drawn. Scrolling
  // back brings the rest in a few at a time, well before they are reached:
  // drawing hundreds at once froze the list mid-scroll.
  // A mention link (?chatMessage=) may point above the tail.
  const [drawnLines, setDrawnLines] = useState(() => new URLSearchParams(window.location.search).has('chatMessage') ? Infinity : CHAT_TAIL_LINES);
  const [readingBack, setReadingBack] = useState(false);
  // The oldest drawn line stays the first for a while: letting one go with
  // every line that lands made the browser restyle all the others each time.
  const firstLineRef = useRef<string | null>(null);
  const shownMessages = useMemo(() => {
    const first = messages.findIndex((m) => m.id === firstLineRef.current);
    const drawn = first < 0 ? 0 : messages.length - first;
    const start = drawn >= Math.min(drawnLines, messages.length) && drawn <= drawnLines + CHAT_SPARE_LINES
      ? first
      : Math.max(0, messages.length - drawnLines);
    firstLineRef.current = messages[start]?.id ?? null;
    return start ? messages.slice(start) : messages;
  }, [messages, drawnLines]);
  const tailOnly = shownMessages.length < messages.length;
  useEffect(() => {
    if (!readingBack || !tailOnly) return;
    const id = window.setTimeout(() => startTransition(() => setDrawnLines((lines) => lines + CHAT_MORE_LINES)), 60);
    return () => window.clearTimeout(id);
  }, [readingBack, tailOnly, drawnLines]);
  // Phone viewer: the chat swiped off the picture. A tab on the edge counts what is said meanwhile.
  const [chatAway, setChatAway] = useState(false);
  const putAway = useCallback(() => setChatAway(true), []);
  const bringBack = useCallback(() => {
    const el = messagesContainerRef.current;
    if (el) el.style.transform = '';
    setChatAway(false);
  }, []);
  // Screen cleared: the newest line alone stays, drawn on the picture.
  const clearedSlot = useContext(LiveClearedLineContext);
  const clearedLine = clearedSlot && !hideMessages ? newestSpokenLine(shownMessages) : null;
  const clearedName = clearedLine ? personName({ displayName: clearedLine.sender_display_name, username: clearedLine.sender_username }) : '';
  const emptyRoom = !overlay && !isLoading && messages.length === 0;
  // The stream's real audience, shared with the host's broadcast console. This
  // slot used to hold `useLiveChatPresence`, which ignores the room it is given
  // and returns the number of people connected to the ONE global platform chat
  // — so a stream with nobody watching read "3" here beside a truthful "0" on
  // the host's own overlay. Null when the caller has no stream ObjectId to
  // resolve, and then nothing is drawn: no number beats a wrong one.
  const watching = useStreamAudience(liveStreamId, !isOffline);
  // Channel points giving: when the creator has it on, a viewer's name in the
  // chat is a button that opens the give sheet with that person filled in.
  const givingInfo = useGivingQuery({
    queryKey: ['live-rewards', liveStreamId],
    queryFn: () => getStreamRewards(liveStreamId!),
    enabled: !!liveStreamId && !isOffline && isAuthenticated,
    staleTime: 60_000,
  });
  const giving = givingInfo.data?.live && givingInfo.data.giving?.enabled ? givingInfo.data.giving : null;
  const givingCreator = givingInfo.data?.creator?.toLowerCase() || '';
  const [giveTarget, setGiveTarget] = useState<GiveTarget | null>(null);
  const canGiveTo = (address?: string | null) => {
    const a = (address || '').toLowerCase();
    return !!giving && !isHost && !!a && a !== (walletAddress || '').toLowerCase() && a !== givingCreator;
  };
  const canPickEmoji = isAuthenticated && !isOffline && !bannedHere && !muted;
  const showInlinePoints = (overlay || underTab) && !isHost && !isOffline && isAuthenticated && !!liveStreamId && !showSend;
  // Lines already in the chat when it loaded sit still; anything after glides
  // in, and your own line or gift lands with its text softly glowing (no ring).
  const settledIdsRef = useRef<Set<string> | null>(null);
  if (settledIdsRef.current === null && !isLoading) settledIdsRef.current = new Set(messages.map((m) => m.id));
  const landClass = (msg: SupabaseLiveChatMessage) => {
    // Your line that is flying in from the box lands by the flight, not this.
    const key = msg.client_key;
    if (key && flownKeysRef.current.has(key)) return '';
    const flight = pendingFlightRef.current;
    if (key && flight && msg.send_state === 'sending' && isMine(msg) && (msg.content || '').trim() === flight.text) {
      flownKeysRef.current.add(key);
      return '';
    }
    const settled = settledIdsRef.current;
    if (!settled || settled.has(msg.id)) return '';
    return isMine(msg) ? ' dh-chat-land dh-sent-text-glow' : ' dh-chat-land';
  };
  // A line of yours marked to fly (landClass) takes off once it is drawn.
  useLayoutEffect(() => {
    const host = rootRef.current;
    const flight = pendingFlightRef.current;
    if (!host || !flight) return;
    const msg = chatMessages.find((m) => m.client_key && flownKeysRef.current.has(m.client_key) && !startedFlightsRef.current.has(m.client_key));
    if (!msg?.client_key) return;
    const row = messageRefs.current.get(msg.id);
    if (!row) return;
    startedFlightsRef.current.add(msg.client_key);
    pendingFlightRef.current = null;
    const words = row.querySelector(':scope > div > .flex-1 > .flex.items-baseline')?.nextElementSibling as HTMLElement | null;
    flyChatLine({ row, host, list: messagesContainerRef.current, from: flight.from, words, styleFrom: messagesContainerRef.current });
  }, [chatMessages]);
  // Tapping the count opens Who's here, the same sheet the phone live page
  // and the app open from their "N here" pill. Fetched only while open.
  const [audienceOpen, setAudienceOpen] = useState(false);
  const { data: audience } = useLiveAudience(liveStreamId, {
    open: audienceOpen,
    enabled: audienceOpen,
  });

  // Sync pinned message from server data
  useEffect(() => {
    const serverPinned = messages.find(m => m.is_pinned);
    if (serverPinned) setPinnedMessageId(serverPinned.id);
  }, [messages]);

  const pinnedMessage = messages.find(m => m.id === pinnedMessageId) ?? null;

  // Auto-scroll on new messages, except while a line is held: the busy room
  // kept scrolling the held line out from under the finger.
  const heldRef = useRef(false);
  const lastAutoScrollRef = useRef(0);
  const followingRef = useFollowNewest(messagesContainerRef);
  // Watched by its newest line, not only by how many there are: a busy chat
  // sits at its cap, where every new line drops an old one and the total
  // stands still, and the list stopped moving as if it had frozen.
  const newest = messages[messages.length - 1];
  const newestKey = newest ? `${messages.length}:${newest.client_key ?? newest.id}` : null;
  useEffect(() => {
    if (heldRef.current) return;
    // Someone reading back stays where they are, unless they just sent a line.
    const mine = !!newest && !!walletAddress && newest.sender_address?.toLowerCase() === walletAddress.toLowerCase();
    if (mine) followingRef.current = true;
    else if (!followingRef.current) return;
    // Lines arriving back to back jump to the end: a smooth scroll restarted
    // on every line kept the page repainting non-stop.
    const now = performance.now();
    const rapid = now - lastAutoScrollRef.current < 700;
    lastAutoScrollRef.current = now;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        // Only the message list moves. scrollIntoView also scrolls every
        // box around the chat, clipped ones included: in the Shorts viewer
        // that slid the whole player up by most of a screen, and on the
        // live page it dragged the page down to the chat.
        const list = messagesContainerRef.current;
        // A finger may have landed on the list since: it is the reader's now.
        if (!list || heldRef.current || !followingRef.current) return;
        // More than a screen away (the room just loaded) goes straight there.
        const far = list.scrollHeight - list.scrollTop - list.clientHeight > list.clientHeight;
        list.scrollTo({ top: list.scrollHeight, behavior: rapid || far ? 'auto' : 'smooth' });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestKey]);
  // Link cards, photos and translations make a line taller after it is drawn.
  // Someone at the newest line stays on it.
  const hasLines = messages.length > 0 && !isLoading;
  // The room's first lines are drawn at the newest one, not scrolled to it.
  useLayoutEffect(() => {
    const list = messagesContainerRef.current;
    if (hasLines && list && followingRef.current && !heldRef.current) list.scrollTop = list.scrollHeight;
  }, [hasLines, followingRef]);
  useEffect(() => {
    const box = linesRef.current;
    if (!hasLines || !box || typeof ResizeObserver === 'undefined') return;
    let timer: number | undefined;
    const stay = () => {
      const list = messagesContainerRef.current;
      if (!list || heldRef.current || !followingRef.current) return;
      list.scrollTop = list.scrollHeight;
    };
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      // A line that just landed is still gliding in; settle after it.
      const gliding = 500 - (performance.now() - lastAutoScrollRef.current);
      if (gliding > 0) timer = window.setTimeout(stay, gliding);
      else stay();
    });
    ro.observe(box);
    // The room itself can change height (the keyboard, a second live).
    if (messagesContainerRef.current) ro.observe(messagesContainerRef.current);
    return () => { ro.disconnect(); window.clearTimeout(timer); };
  }, [hasLines, followingRef]);
  const settledTimerRef = useRef<number | undefined>(undefined);
  // Lines that came and went before the reader scrolled back have landed
  // already: they join the list still, not gliding in a second time.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const settleLines = useCallback(() => {
    messagesRef.current.forEach((m) => settledIdsRef.current?.add(m.id));
  }, []);
  useEffect(() => () => window.clearTimeout(settledTimerRef.current), []);
  const onListScroll = useCallback((e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    window.clearTimeout(settledTimerRef.current);
    if (!isAtEnd(el)) {
      // The list gliding down to a new line by itself is not reading back.
      if (!followingRef.current) { settleLines(); setReadingBack(true); }
      return;
    }
    settledTimerRef.current = window.setTimeout(() => {
      if (!isAtEnd(el) || heldRef.current) return;
      setReadingBack(false);
      setDrawnLines(CHAT_TAIL_LINES);
    }, CHAT_SETTLED_MS);
  }, [followingRef, settleLines]);

  const toNewest = useCallback(() => {
    const list = messagesContainerRef.current;
    if (!list) return;
    followingRef.current = true;
    setReadingBack(false);
    glideToBottom(list);
  }, [followingRef]);

  // The broadcaster's modal makes everything outside it inert. Keep the
  // desktop menus inside that layer, outside the scrolling chat and preview.
  const menuContainer = menuInDrawer ? rootRef.current?.closest<HTMLElement>('[data-vaul-drawer]') ?? undefined : undefined;
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [contextMenuPlace, setContextMenuPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = contextMenuRef.current;
    if (!contextMenuMsg || !el) { setContextMenuPlace(null); return; }
    setContextMenuPlace(placeMessageMenu(contextMenuPos, el.offsetWidth, el.offsetHeight, menuContainer));
  }, [contextMenuMsg, contextMenuPos, menuContainer]);

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenuMsg) return;
    const close = () => setContextMenuMsg(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [contextMenuMsg]);

  const scrollToMessage = useCallback((messageId: string, retried = false) => {
    const el = messageRefs.current.get(messageId);
    const list = messagesContainerRef.current;
    if (!el && list && !retried) {
      // An older line than the drawn tail: draw them all, then go to it.
      settleLines();
      setDrawnLines(Infinity);
      requestAnimationFrame(() => requestAnimationFrame(() => scrollToMessageRef.current(messageId, true)));
      return;
    }
    if (el && list) {
      // Centre the line inside the list without moving anything around it.
      const offset = el.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollTo({ top: list.scrollTop + offset - (list.clientHeight - el.offsetHeight) / 2, behavior: 'smooth' });
      el.classList.add('bg-white/10');
      setTimeout(() => el.classList.remove('bg-white/10'), 1200);
    }
  }, [settleLines]);
  const scrollToMessageRef = useRef(scrollToMessage);
  scrollToMessageRef.current = scrollToMessage;

  // A copied message link to this stream's chat: light the line up. The chat
  // holds the newest 200 lines, so an older one says it is too far back.
  useLinkedMessage(
    tokenId ? `stream:${tokenId}` : null,
    !isLoading,
    (id) => {
      const there = chatMessages.some((m) => m.id === id);
      if (there) setDrawnLines(Infinity);
      return there;
    },
    (id) => messageRefs.current.get(id) ?? null,
  );

  const handlePinMessage = useCallback(async (msg: SupabaseLiveChatMessage) => {
    setContextMenuMsg(null);
    setIsPinning(true);
    try {
      await pinLiveChatMessage(streamId, msg.id);
      setPinnedMessageId(msg.id);
    } catch {
      toast.error(_copy("copy.675c5fe95089", { defaultValue: "Couldn't pin message" }));
    } finally {
      setIsPinning(false);
    }
  }, [streamId, _copy]);

  const handleUnpinMessage = useCallback(async () => {
    if (!pinnedMessageId) return;
    setIsPinning(true);
    try {
      await unpinLiveChatMessage(streamId, pinnedMessageId);
      setPinnedMessageId(null);
    } catch {
      toast.error(_copy("copy.3b69de078742", { defaultValue: "Couldn't unpin message" }));
    } finally {
      setIsPinning(false);
    }
  }, [streamId, pinnedMessageId, _copy]);

  /** Your own line, whoever is hosting — the test the edit and delete controls hang off. */
  const isMine = useCallback(
    (msg: SupabaseLiveChatMessage) =>
      !!walletAddress && msg.sender_address?.toLowerCase() === walletAddress.toLowerCase(),
    [walletAddress]
  );

  const startEditing = useCallback((msg: SupabaseLiveChatMessage, caret: number | null = null) => {
    setContextMenuMsg(null);
    setEditCaret(caret);
    setEditingId(msg.id);
  }, []);

  const handleDeleteMessage = useCallback((msg: SupabaseLiveChatMessage) => {
    setContextMenuMsg(null);
    void deleteMessage(msg.id);
  }, [deleteMessage]);

  const moderate = useCallback(async (msg: SupabaseLiveChatMessage, act: () => Promise<unknown>, done: string) => {
    setContextMenuMsg(null);
    try {
      await act();
      toast.success(done);
    } catch {
      toast.error(t('liveChatModeration.failed'));
    }
  }, [t]);

  // Each text line's Translate / Show original, for its menu.
  const translateHandles = useRef(new Map<string, TranslateHandle>());
  const translateHandleFor = useMemo(() => {
    const cache = new Map<string, (handle: TranslateHandle | null) => void>();
    return (id: string) => {
      let fn = cache.get(id);
      if (!fn) {
        fn = (handle) => { if (handle) translateHandles.current.set(id, handle); else translateHandles.current.delete(id); };
        cache.set(id, fn);
      }
      return fn;
    };
  }, []);

  // Hold a line on a phone, or right-click it on desktop. Opens for anyone
  // when the line can be translated, for the host (pinning, moderation) and
  // for whoever wrote it (edit, delete). Otherwise the browser keeps its own.
  // On a phone a hold opens the hold sheet for ANY line, so anyone can react
  // and reply: it used to open only for the host, your own lines or a line in
  // another language, so for everyone else holding did nothing at all.
  const [held, setHeld] = useState<{ msg: SupabaseLiveChatMessage; el: HTMLElement } | null>(null);
  heldRef.current = !!held;
  // Right-click (or the "..." on hover) on a computer.
  const menuPoint = useMenuPoint();
  const saveGifAction = useSaveGifAction();
  const [menuMsg, setMenuMsg] = useState<SupabaseLiveChatMessage | null>(null);
  useEffect(() => { setReplyTo(null); }, [streamId]);
  const deferHold = useHoldDragClear(messagesContainerRef, overlay && !isHost && !chatAway ? clearScreen : null);
  useSwipeAway(messagesContainerRef, overlay && !isHost && clearScreen && !chatAway ? putAway : null);
  const messageHold = useHoldMenu((point, target) => {
    const row = target.closest<HTMLElement>('[data-live-msg]');
    const id = row?.getAttribute('data-live-msg');
    const msg = id ? messages.find((m) => m.id === id) : undefined;
    if (!msg || msg.message_type === 'system') return false;
    if (isTouchHold()) {
      if (editingId === msg.id || !row) return false;
      const open = () => setHeld({ msg, el: row });
      if (!deferHold(open)) open();
      return;
    }
    // A computer: the same message menu as Public Chat. Links and selected
    // text keep the browser's own menu.
    if (msg.client_key && msg.send_state === 'failed') return false;
    if (row && keepBrowserMenu(target, row)) return false;
    setContextMenuMsg(null);
    setMenuMsg(msg);
    menuPoint.openAt(point);
  });

  const handleVoiceRecordingComplete = useCallback(async (blob: Blob, _duration: number) => {
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    const toastId = 'livechat-voice-upload';
    toast.loading(_copy("copy.97a0afff525e", { defaultValue: "Uploading voice note…" }), { id: toastId });
    try {
      const { url, duration } = await uploadLiveChatVoice(blob);
      await send('', 'audio', undefined, undefined, url, duration);
      toast.success(_copy("copy.690c816e9745", { defaultValue: "Voice note sent" }), { id: toastId });
    } catch (err: any) {
      console.error('[LiveChat] Voice upload failed:', err);
      toast.error(err?.message || _copy("copy.615d555f779c", { defaultValue: "Couldn't send voice note" }), { id: toastId });
    }
  }, [isAuthenticated, openLoginModal, send, _copy]);

  const handleGifSelect = async (gifUrl: string) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    const replyToId = replyTo?.id;
    setReplyTo(null);
    try {
      await send('', 'gif', gifUrl, replyToId);
    } catch {
      toast.error(_copy('copy.f59dcbd274a8', { defaultValue: "Couldn't send GIF" }));
    }
  };

  const handleSend = async () => {
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    if (!canPickEmoji || uploading) return;
    if (gifUrl) {
      // A GIF has no caption: whatever is typed stays in the box.
      setGifUrl(null);
      await handleGifSelect(gifUrl);
      return;
    }
    if (photo && replyTo) {
      setUploading(true);
      try {
        await sendPublicChatImage(photo, newMessage.trim(), replyTo.id, uploadChatImage, send);
        setPhoto(current => current === photo ? null : current);
        setReplyTo(current => current?.id === replyTo.id ? null : current);
        setNewMessage(current => current === newMessage ? '' : current);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not send image');
      } finally {
        setUploading(false);
      }
      return;
    }
    // Empty the box the moment the line goes into the chat. Waiting for the
    // server's echo left the sent words sitting in the box for as long as the
    // round trip took, which reads as a send that did nothing.
    const sent = newMessage;
    const answering = replyTo;
    const box = textareaRef.current;
    if (box && sent.trim() && !prefersReducedMotion()) {
      const r = box.getBoundingClientRect();
      const cs = getComputedStyle(box);
      pendingFlightRef.current = {
        text: sent.trim(),
        from: { x: r.left + parseFloat(cs.paddingLeft || '0'), y: Math.max(r.top, r.top + parseFloat(cs.paddingTop || '0') - box.scrollTop) },
      };
    }
    setNewMessage('');
    onTypingActivity(false);
    setReplyTo(null);
    try {
      await send(sent.trim(), 'text', undefined, answering?.id);
    } catch {
      // The line stays in the chat marked "Not sent" with Retry on it, and the
      // send has already said why — nothing goes back in the box.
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
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Your own line whose "who reacted" list is open.
  const [reactorsFor, setReactorsFor] = useState<string | null>(null);
  const canReply = isAuthenticated && !isOffline && !bannedHere && !muted;
  const heldMsg = held?.msg;
  const heldTranslate = heldMsg ? translateHandles.current.get(heldMsg.id) : undefined;
  const holdActions: ChatHoldAction[] = [];
  if (heldMsg) {
    if (canReply) holdActions.push({
      key: 'reply', prime: true, icon: <Reply />, label: _copy('copy.c253f451bdd5', { defaultValue: 'Reply' }),
      // Inside the tap, so the phone raises the keyboard.
      onSelect: () => { setReplyTo(heldMsg); textareaRef.current?.focus(); },
    });
    if (heldMsg.content?.trim() && (!heldMsg.message_type || heldMsg.message_type === 'text')) holdActions.push({
      key: 'copy', icon: <Copy />, label: _copy('chatHold.copy', { defaultValue: 'Copy' }),
      onSelect: () => {
        void navigator.clipboard?.writeText(heldMsg.content).then(
          () => toast.success(_copy('chatHold.copied', { defaultValue: 'Copied' })),
          () => undefined,
        );
      },
    });
    if (canLinkMessage(heldMsg.id)) holdActions.push({
      key: 'copy-link', icon: <Link2 />, label: copyLinkLabel(),
      onSelect: () => copyChatMessageLink({ kind: 'stream', tokenId }, heldMsg.id),
    });
    if (heldTranslate) holdActions.push(heldTranslate.isTranslated
      ? { key: 'original', icon: <RotateCcw />, label: _copy('chatHold.showOriginal', { defaultValue: 'Original' }), onSelect: () => heldTranslate.toggle() }
      : { key: 'translate', icon: <Languages />, label: _copy('chatHold.translate', { defaultValue: 'Translate' }), onSelect: () => heldTranslate.toggle() });
    if (isMine(heldMsg) && (!heldMsg.message_type || heldMsg.message_type === 'text')) holdActions.push({
      key: 'edit', icon: <Pencil />, label: _copy('copy.464c4ffd019e', { defaultValue: 'Edit' }), onSelect: () => startEditing(heldMsg),
    });
    if (isHost) holdActions.push({
      key: 'pin', icon: <Pin />,
      label: heldMsg.id === pinnedMessageId ? _copy('copy.ee3c71613054', { defaultValue: 'Unpin' }) : _copy('chatHold.pin', { defaultValue: 'Pin' }),
      onSelect: () => { if (heldMsg.id === pinnedMessageId) void handleUnpinMessage(); else void handlePinMessage(heldMsg); },
    });
    if (canModerateSender(heldMsg.sender_address) && !isMine(heldMsg)) holdActions.push({
      key: 'moderate', icon: <ShieldCheck />, label: t('liveChatModeration.title', 'Moderate'),
      // The full list (timeouts, ban, make moderator) is the existing menu,
      // opened where the line is once the sheet has gone.
      onSelect: () => {
        const box = held!.el.getBoundingClientRect();
        window.setTimeout(() => {
          setContextMenuPos({ x: Math.max(8, Math.min(box.left + 16, window.innerWidth - 220)), y: Math.max(8, Math.min(box.top, window.innerHeight - 320)) });
          setContextMenuMsg(heldMsg);
        }, 0);
      },
    });
    if (isMine(heldMsg) || canModerate) holdActions.push({
      key: 'delete', destructive: true, secondary: true, icon: <Trash2 />, label: _copy('copy.e2d0a54968ea', { defaultValue: 'Delete' }), onSelect: () => handleDeleteMessage(heldMsg),
    });
  }
  const viewer = walletAddress?.toLowerCase();
  const reactedBy = (msg: SupabaseLiveChatMessage) => viewer
    ? Object.entries(msg.reactions ?? {})
        .filter(([, addrs]) => addrs?.some((a) => a.toLowerCase() === viewer))
        .map(([emoji]) => emoji)
    : [];
  const toggleReaction = (msg: SupabaseLiveChatMessage, emoji: string) => {
    if (!isAuthenticated) return;
    if (reactedBy(msg).includes(emoji)) removeReaction(msg.id, emoji);
    else addReaction(msg.id, emoji);
  };

  // The lines keep one object of actions; each call reads what is current.
  const latestActs = useRef<LineActs>(null as unknown as LineActs);
  latestActs.current = {
    reply: (msg) => { setReplyTo(msg); textareaRef.current?.focus(); },
    react: (msg, emoji) => addReaction(msg.id, emoji),
    toggleReaction,
    showReactors: setReactorsFor,
    goTo: scrollToMessage,
    give: setGiveTarget,
    edit: startEditing,
    saveEdit: (msg, next) => editMessage(msg.id, next),
    stopEditing,
    viewImage: setViewingImage,
    translateHandleFor,
    retry: retrySend,
    discard: discardSend,
    openMenu: (msg, point) => { setContextMenuMsg(null); setMenuMsg(msg); menuPoint.openAt(point); },
  };
  const lineActs = useMemo<LineActs>(() => ({
    reply: (...a) => latestActs.current.reply(...a),
    react: (...a) => latestActs.current.react(...a),
    toggleReaction: (...a) => latestActs.current.toggleReaction(...a),
    showReactors: (...a) => latestActs.current.showReactors(...a),
    goTo: (...a) => latestActs.current.goTo(...a),
    give: (...a) => latestActs.current.give(...a),
    edit: (...a) => latestActs.current.edit(...a),
    saveEdit: (...a) => latestActs.current.saveEdit(...a),
    stopEditing,
    viewImage: (...a) => latestActs.current.viewImage(...a),
    translateHandleFor,
    retry: (...a) => latestActs.current.retry(...a),
    discard: (...a) => latestActs.current.discard(...a),
    openMenu: (...a) => latestActs.current.openMenu(...a),
  }), [stopEditing, translateHandleFor]);

  // The right-click menu: quick reactions, who reacted, then the actions,
  // in the same order as Public Chat's.
  const menuActions: MessageMenuAction[] = [];
  if (menuMsg) {
    const textLine = !menuMsg.message_type || menuMsg.message_type === 'text';
    const mineLine = isMine(menuMsg);
    const menuTranslate = translateHandles.current.get(menuMsg.id);
    if (canReply) menuActions.push({ key: 'reply', icon: menuIcons.reply, label: _copy('copy.c253f451bdd5', { defaultValue: 'Reply' }), hint: 'R', onSelect: () => { setReplyTo(menuMsg); textareaRef.current?.focus(); } });
    if (mineLine && textLine && !menuMsg.send_state) menuActions.push({ key: 'edit', icon: menuIcons.edit, label: _copy('copy.464c4ffd019e', { defaultValue: 'Edit' }), hint: 'E', onSelect: () => startEditing(menuMsg) });
    if (isHost) menuActions.push({
      key: 'pin', hint: 'P',
      icon: menuMsg.id === pinnedMessageId ? menuIcons.unpin : menuIcons.pin,
      label: menuMsg.id === pinnedMessageId ? _copy('copy.ee3c71613054', { defaultValue: 'Unpin' }) : _copy('chatHold.pin', { defaultValue: 'Pin' }),
      onSelect: () => { if (menuMsg.id === pinnedMessageId) void handleUnpinMessage(); else void handlePinMessage(menuMsg); },
    });
    if (textLine && menuMsg.content?.trim()) menuActions.push({
      key: 'copy', icon: menuIcons.copy, label: _copy('msgMenu.copyText', { defaultValue: 'Copy text' }), hint: 'C',
      onSelect: () => { void navigator.clipboard?.writeText(menuMsg.content).then(() => toast.success(_copy('chatHold.copied', { defaultValue: 'Copied' })), () => undefined); },
    });
    if (canLinkMessage(menuMsg.id)) menuActions.push({ key: 'copy-link', icon: menuIcons.link, label: copyLinkLabel(), hint: 'L', onSelect: () => copyChatMessageLink({ kind: 'stream', tokenId }, menuMsg.id) });
    const menuMedia = menuMsg.message_type === 'image' && menuMsg.image_url ? copyableMediaUrl(getMediaUrl(menuMsg.image_url) || menuMsg.image_url)
      : menuMsg.message_type === 'gif' && (menuMsg.image_url || menuMsg.content) ? copyableMediaUrl(outsideImage(menuMsg.image_url || menuMsg.content)) : null;
    const saveGif = saveGifAction(menuMsg.message_type === 'gif' ? copyableMediaUrl(menuMsg.image_url || menuMsg.content) : null);
    if (saveGif) menuActions.push(saveGif);
    if (menuMedia) menuActions.push({ key: 'copy-media', icon: menuIcons.copyMedia, label: _copy('msgMenu.copyMedia', { defaultValue: 'Copy media' }), onSelect: () => copyMediaWithToast(menuMedia, menuMsg.message_type === 'gif' ? 'gif' : 'image', _copy) });
    if (menuTranslate) menuActions.push(menuTranslate.isTranslated
      ? { key: 'original', icon: menuIcons.translate, label: _copy('chatHold.showOriginal', { defaultValue: 'Original' }), onSelect: () => menuTranslate.toggle() }
      : { key: 'translate', icon: menuIcons.translate, label: _copy('chatHold.translate', { defaultValue: 'Translate' }), hint: 'T', onSelect: () => menuTranslate.toggle() });
    if (canModerateSender(menuMsg.sender_address) && !mineLine) menuActions.push({
      key: 'moderate', icon: menuIcons.ban, label: t('liveChatModeration.title', 'Moderate'),
      // Timeouts, ban and make moderator: the moderation list, where the menu was.
      onSelect: () => {
        const at = menuPoint.point;
        const msg = menuMsg;
        window.setTimeout(() => {
          setContextMenuPos(at ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 });
          setContextMenuMsg(msg);
        }, 0);
      },
    });
    if (mineLine || canModerate) menuActions.push({ key: 'delete', divided: true, destructive: true, icon: menuIcons.delete, label: _copy('copy.e2d0a54968ea', { defaultValue: 'Delete' }), onSelect: () => handleDeleteMessage(menuMsg) });
  }
  const lineMenu = menuPoint.mounted && menuMsg ? (
    <MessageMenu
      point={menuPoint.point}
      container={menuContainer}
      onClose={menuPoint.close}
      quickReactions={isAuthenticated ? QUICK_CHAT_REACTIONS : null}
      mine={reactedBy(menuMsg)}
      onReact={(emoji) => toggleReaction(menuMsg, emoji)}
      actions={menuActions}
      reactors={menuMsg.reactions ? { reactions: menuMsg.reactions, remoteMessageId: menuMsg.id } : null}
      meta={messageMenuMeta(menuMsg.created_at, menuMsg.is_edited)}
    />
  ) : null;

  return (
    <div
      ref={rootRef}
      data-live-overlay={overlay ? '' : undefined}
      className={cn(
        watchPanel
          ? 'absolute inset-0 flex min-h-0 flex-col'
          : overlay
            ? 'relative flex min-h-0 flex-1 flex-col justify-end'
            : 'relative mt-3 border-t border-white/[0.08] pt-3'
      )}
    >
      {clearedSlot && clearedLine && createPortal(
        <LiveClearedLine key={clearedLine.id} message={clearedLine} name={clearedName} nameColor={liveNameColor(clearedName)} />,
        clearedSlot,
      )}
      {/* Header — the overlay has none. The host already has the room's
          numbers over the picture, and a title bar is the panel this layout
          is trying not to be. */}
      <div className={cn('flex items-center justify-between', (overlay || underTab) && 'hidden',
        watchPanel ? 'mb-2 shrink-0 flex-wrap gap-2 border-b border-white/[0.08] pb-2.5 pt-1' : 'mb-3')}>
        <div className="flex min-w-0 items-center gap-2">
          <MessageSquare className="w-4 h-4 shrink-0 text-zinc-400" aria-hidden="true" />
          <h3 data-stream-chat-title className="min-w-0 truncate text-[17px] font-bold leading-6 text-white">{t('live.streamChat', { defaultValue: 'Stream chat' })}</h3>
          {isOffline && !watchPanel && (
            <span className="text-xs text-zinc-400">{_copy("copy.a1794783aab7", { defaultValue: "Offline" })}</span>
          )}
        </div>
        {/* The audience, not the platform. A bare people-icon-plus-number is
            exactly what the old global count looked like, so this one says
            what it is counting. */}
        <div className={cn("flex items-center gap-2", watchPanel && "ms-auto flex-wrap justify-end empty:hidden")}>
        {!isHost && !isOffline && <PointsButton streamId={liveStreamId} variant="chip" />}
        {watchPanel && !isOffline && typeof totalViews === 'number' && Number.isFinite(totalViews) && (
          <span className="ml-auto text-xs font-medium tabular-nums">
            {formatCount(totalViews)} views
          </span>
        )}
        {watching !== null && (
          <button
            type="button"
            onClick={onViewers ?? (() => setAudienceOpen(true))}
            aria-label={t('liveAudience.whosHere', "Who's here")}
            data-filter-chip
            className="inline-flex shrink-0 items-center gap-1.5 pl-2.5 pr-2 py-[5px] rounded-lg text-xs font-medium bg-gradient-to-br from-white/20 via-white/10 to-white/5 backdrop-blur-xl border border-white/30 text-white shadow-[0_2px_8px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:border-white/50"
            title={_copy("copy.7c5784e7b79a", { defaultValue: "People watching this stream right now" })}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="tabular-nums">{formatCount(watching)}</span>
          </button>
        )}
        </div>
        {watching !== null && (
          <LiveAudienceSheet open={audienceOpen} onOpenChange={setAudienceOpen} audience={audience} />
        )}
      </div>

      {/* Pinned message banner (Telegram style) */}
      {!hideMessages && !chatAway && pinnedMessage && (
        <div
          data-keep-dark={overlay ? '' : undefined}
          className={cn(
            'w-full flex items-center gap-2 mb-2 pr-1 transition-colors group',
            overlay
              ? 'rounded-xl bg-black/40 backdrop-blur-md hover:bg-black/50'
              : 'rounded-lg bg-white/[0.06] hover:bg-white/10'
          )}
        >
          <button type="button" onClick={() => scrollToMessage(pinnedMessage.id)} className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-3 text-left">
          <Pin className="w-3.5 h-3.5 shrink-0 fill-current text-zinc-300" />
          <span className="block min-w-0 flex-1">
            <span className="mb-0.5 block text-[11px] font-medium leading-none text-zinc-300">{_copy("copy.2aa60e3c77ee", { defaultValue: "Pinned message" })}</span>
            <span className="block truncate text-xs text-white">
              {pinnedMessage.content || (pinnedMessage.message_type === 'voice' ? _copy("copy.68981d194d79", { defaultValue: "Voice message" }) : _copy("copy.2bc85f36b3e4", { defaultValue: "Media" }))}
            </span>
          </span>
          </button>
          {isHost && (
            <button
              type="button"
              onClick={() => { void handleUnpinMessage(); }}
              disabled={isPinning}
              aria-label={_copy("copy.ee3c71613054", { defaultValue: "Unpin" })}
              className="flex h-9 w-9 shrink-0 items-center justify-center text-zinc-400 transition-colors hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Messages */}
      <div className={cn('relative flex min-h-0 flex-col', (overlay || watchPanel) && 'flex-1', overlay && 'justify-end', hideMessages && 'hidden')}>
      <div
        ref={messagesContainerRef}
        // Scrolling the messages is not a swipe to the next short.
        data-shorts-scrollable
        data-swipe-away={overlay && !isHost ? '' : undefined}
        aria-hidden={chatAway || undefined}
        // Over the picture the lines stay white with their shadow in every
        // theme; System Light turned them dark ink on the video.
        data-keep-dark={overlay ? '' : undefined}
        {...messageHold}
        onScroll={onListScroll}
        className={cn(
          hideMessages && 'hidden',
          chatAway && 'pointer-events-none',
          // Never sideways: one wide line (a quote, a link, a word with no
          // spaces) used to make the whole list scroll left and right.
          'chat-text-zone overflow-y-auto overflow-x-hidden [overflow-wrap:anywhere] overscroll-contain scrollbar-hide',
          // The streamer reads the room, so their chat climbs higher; a
          // viewer is here for the picture.
          overlay && (isHost ? 'max-h-[60vh]' : 'max-h-[42vh]'),
          overlay
            // The mask lives on the scroller, so the dissolve stays pinned to
            // the top edge while messages travel under it. -webkit- kept for
            // the iOS Safari this layout exists for.
            // Flowing (TikTok style): lines rise over the foot of the video
            // and fade out at the very top. No boxes behind the lines.
            ? 'min-h-0 flex-1 mb-2 pr-1 [text-shadow:0_1px_3px_rgb(0_0_0/0.85)] [mask-image:linear-gradient(to_bottom,transparent,#000_15%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent,#000_15%)]'
            : watchPanel ? 'min-h-0 flex-1'
              // Under a card in a feed: at either end of the chat a swipe moves the feed again.
              : 'h-64 mb-3 [@media(hover:none)]:overscroll-auto'
        )}
      >
        {!tailOnly && !isLoading && !(emptyRoom && isOffline) && <p className="py-1.5 px-1 text-xs text-zinc-300">{_copy("copy.4ff3e008d45e", { defaultValue: "Live started" })}</p>}
        {isLoading ? (
          <div className="flex flex-col gap-1 py-1"><ChatLinesLoading size="live" count={overlay && !(Number(totalViews) >= FULL_ROOM_VIEWS) ? 5 : 12} /></div>
        ) : emptyRoom ? (
          <AppState
            icon="messages"
            size="drawer"
            title={isOffline
              ? t('live.chatEmptyReplay', { defaultValue: 'No one chatted in this stream' })
              : _copy('copy.f42e0f66017d', { defaultValue: 'No messages yet' })}
            className={isOffline ? 'h-full' : 'h-[calc(100%-2.5rem)]'}
          />
        ) : (
          <ChatLines listRef={messagesContainerRef} boxRef={linesRef}>
            {shownMessages.map((msg) => (
              <LiveChatLine
                key={msg.client_key ?? msg.id}
                msg={msg}
                moment={msg.message_type === 'system' ? momentById.get(msg.id) : undefined}
                land={landClass(msg)}
                overlay={overlay}
                viewer={viewer}
                mine={isMine(msg)}
                pinned={msg.id === pinnedMessageId}
                editing={editingId === msg.id}
                editCaret={editingId === msg.id ? editCaret : null}
                canReply={canReply}
                holding={!!held}
                canGive={canGiveTo(msg.sender_address)}
                rows={messageRefs}
                act={lineActs}
              />
            ))}
          </ChatLines>
        )}
      </div>
      {/* Beside the last line while you read back: one tap returns to the newest. */}
      <div data-keep-dark="" className={cn('absolute right-1 z-10', overlay ? 'bottom-3' : watchPanel ? 'bottom-2' : 'bottom-5')}>
        <UnreadJumpButton show={readingBack && !held && !chatAway} up={false} count={0} onClick={toNewest} />
      </div>
      {chatAway && <LiveChatAwayTab messages={messages} isMine={isMine} onOpen={bringBack} />}
      </div>

      {replayOverlay && (
        <button
          type="button"
          aria-expanded={!chatCollapsed}
          data-keep-dark=""
          className="mb-1 flex min-h-11 shrink-0 items-center gap-2 self-start rounded-lg bg-black/70 px-3 text-sm font-medium text-white"
          onClick={() => setChatCollapsed(collapsed => !collapsed)}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          {chatCollapsed ? t('stages.showChat', 'Show chat') : t('stages.hideChat', 'Hide chat')}
        </button>
      )}

      {/* Over the desktop picture the rewards strip would crowd out the lines;
          it stays in the full chat panel. */}
      {!!liveStreamId && !isOffline && !flow && <StreamChatRewards streamId={liveStreamId} overlay={overlay} />}

      {lineMenu}

      {/* Moderate: timeouts, ban and make moderator, opened from the message
          menu or the hold sheet. Portal outside the chat's clipped area. */}
      {contextMenuMsg && canModerateSender(contextMenuMsg.sender_address) && !isMine(contextMenuMsg) && contextMenuMsg.message_type !== 'system' && contextMenuMsg.sender_address && createPortal(
        <div
          ref={contextMenuRef}
          data-glass-menu
          data-vaul-no-drag={menuContainer ? true : undefined}
          className={cn(
            "z-50 bg-zinc-800 border border-white/10 rounded-xl shadow-2xl py-1 min-w-[140px]",
            menuContainer ? "absolute max-h-[calc(100%_-_20px)] overflow-y-auto" : "fixed",
          )}
          style={{ top: contextMenuPlace?.top ?? contextMenuPos.y, left: contextMenuPlace?.left ?? contextMenuPos.x, visibility: contextMenuPlace ? undefined : 'hidden' }}
          onClick={(e) => e.stopPropagation()}
        >
          <>
              {TIMEOUTS.map(({ seconds, key }) => (
                <button
                  key={key}
                  onClick={() => moderate(contextMenuMsg, () => timeOutInStream(tokenId, contextMenuMsg.sender_address, seconds), t('liveChatModeration.timedOut'))}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-white hover:bg-white/10 transition-colors"
                >
                  <Clock className="w-3.5 h-3.5" />{t(`liveChatModeration.${key}`)}
                </button>
              ))}
              <button
                onClick={() => moderate(contextMenuMsg, () => banFromStreams(tokenId, contextMenuMsg.sender_address), t('liveChatModeration.banned'))}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-400 hover:bg-white/10 transition-colors"
              >
                <Ban className="w-3.5 h-3.5" />{t('liveChatModeration.ban')}
              </button>
              {isHost && (
                <button
                  onClick={() => moderate(contextMenuMsg, () => addStreamModerator(contextMenuMsg.sender_address), t('liveChatModeration.madeModerator'))}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-white hover:bg-white/10 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />{t('liveChatModeration.makeModerator')}
                </button>
              )}
          </>
        </div>,
        menuContainer ?? document.body,
      )}

      {reactorsFor && (
        <ChatReactorsDrawer
          messageId={reactorsFor}
          reactions={chatMessages.find((m) => m.id === reactorsFor)?.reactions}
          onClose={() => setReactorsFor(null)}
        />
      )}

      <ChatHoldSheet
        open={!!held}
        onOpenChange={(open) => { if (!open) setHeld(null); }}
        preview={{ sender: heldMsg ? personName({ displayName: heldMsg.sender_display_name, username: heldMsg.sender_username }) : undefined, text: heldMsg?.message_type && heldMsg.message_type !== 'text' ? heldMsg.message_type : heldMsg?.content }}
        quickReactions={isAuthenticated ? QUICK_CHAT_REACTIONS.slice(0, 6) : null}
        mine={heldMsg ? reactedBy(heldMsg) : []}
        onReact={(emoji) => { if (heldMsg) toggleReaction(heldMsg, emoji); }}
        actions={holdActions}
        scrollActions
        reactors={heldMsg?.reactions ? { reactions: heldMsg.reactions, remoteMessageId: heldMsg.id } : null}
        meta={heldMsg ? messageMenuMeta(heldMsg.created_at, heldMsg.is_edited) ?? undefined : undefined}
      />

      {/* Input */}
      {/* Nothing to type into once the stream is over: no dead box under a replay. */}
      <div className={cn(overlay ? '' : 'pt-2', isOffline && !overlay && 'hidden')}>
        {!isOffline && (
          <StreamBotCommands
            tokenId={tokenId}
            overlay={overlay}
            disabled={bannedHere || muted}
            onSend={(command) => {
              if (!isAuthenticated) {
                openLoginModal();
                return;
              }
              send(command, 'text').catch(() => {});
            }}
          />
        )}
        {/* One row at the foot of the screen. Tapping the box turns the whole
            row into it: the viewer's buttons fold into the box's end, where
            the send key comes up, and fold back out when the keyboard goes
            with nothing left to send. A reply sits inside the box, on top of
            what you type. Nothing is ever on this row that the viewer is not
            about to use. */}
        {!isOffline && (
          <div className={cn('grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none', typingText ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
            <p role="status" aria-live="polite" data-live-typing data-keep-dark={overlay ? '' : undefined} className={cn('min-h-0 truncate overflow-hidden px-3 text-xs leading-5', overlay ? 'text-white/85 [text-shadow:0_1px_2px_rgb(0_0_0/0.7)]' : 'text-zinc-400')}>{typingText ?? lastTypingText.current}</p>
          </div>
        )}
        {gifUrl && !isOffline && <PastedGif url={gifUrl} onRemove={() => setGifUrl(null)} />}
        <div ref={composeRowRef} className="flex items-end gap-2">
        <div className="relative flex-1 min-w-0" data-live-composer={overlay ? '' : undefined}>

          {!isOffline && replyTo && (
            <div
              data-keep-dark={overlay ? '' : undefined}
              data-live-reply-quote
              className={cn('live-reply-quote absolute left-3 top-2 z-[1] flex items-center gap-1.5 border-l-2 pl-2 text-[11px] leading-tight', overlay ? 'right-12 border-white' : 'right-12 border-current')}
            >
              {canPickEmoji && (photo ? (
                <button type="button" className="inline-flex max-w-[45%] items-center gap-1 underline" disabled={uploading}
                  onClick={() => setPhoto(null)} aria-label="Remove attachment"><span className="truncate">{photo.name}</span><X className="h-3.5 w-3.5 shrink-0" aria-hidden /></button>
              ) : (
                <label className="relative inline-flex shrink-0 cursor-pointer items-center p-1">
                  <ImagePlus className="h-4 w-4" />
                  <input type="file" aria-label="Attach image to reply" className="absolute inset-0 w-full cursor-pointer opacity-0"
                    accept={PUBLIC_CHAT_ACCEPT} onChange={event => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      const check = validatePublicChatMedia(file);
                      if (check.ok) setPhoto(file);
                      else toast.error(check.error);
                    }} />
                </label>
              ))}
              <div className="min-w-0 flex-1 truncate">
                <span className={cn('font-semibold', overlay ? 'text-white' : 'text-foreground')}>
                  {t('features.replyingTo', { defaultValue: 'Replying to {{name}}', name: personName({ displayName: replyTo.sender_display_name, username: replyTo.sender_username }) })}
                </span>
                <span className={cn('ml-1.5', overlay ? 'text-white/70' : 'text-muted-foreground')}>{(!replyTo.message_type || replyTo.message_type === 'text') && replyTo.content ? replyTo.content : _copy('copy.d357175cfe89', { defaultValue: 'Media' })}</span>
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => setReplyTo(null)}
                aria-label={_copy('copy.19766ed6ccb2', { defaultValue: 'Cancel' })}
                className={cn('shrink-0 p-0.5', overlay ? 'text-white/70 hover:text-white' : 'text-muted-foreground hover:text-foreground')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <ChatLinkTextarea
            ref={textareaRef}
            value={newMessage}
            onChange={(e) => {
              const cursorPos = e.target.selectionStart;
              const val = e.target.value;
              setNewMessage(val);
              onTypingActivity(!!val.trim());
              mention.handleInput(val, cursorPos ?? undefined);
            }}
            onKeyDown={handleKeyDown}
            onPaste={(e) => {
              const gif = canPickEmoji ? pastedGif(e.clipboardData) : null;
              if (gif) { e.preventDefault(); setGifUrl(gif); }
            }}
            onPointerDown={(e) => {
              // Signed out, the box used to sit there disabled and a click
              // did nothing. Now the click opens sign-in instead.
              if (isOffline || isAuthenticated) return;
              e.preventDefault();
              openLoginModal();
            }}
            onFocus={() => setBoxFocused(true)}
            onBlur={() => setBoxFocused(false)}
            readOnly={!isAuthenticated}
            placeholder={isOffline ? _copy("copy.a5813ef6159a", { defaultValue: "Stream ended" }) : !isAuthenticated ? _copy("copy.048ff525a56b", { defaultValue: "Sign in to chat" }) : bannedHere ? t('liveChatModeration.youAreBanned') : muted ? t('liveChatModeration.youAreTimedOut') : replyTo ? t('stories.replyTo', { defaultValue: 'Reply to {{name}}', name: personName({ displayName: replyTo.sender_display_name, username: replyTo.sender_username }) }) : t('stories.saySomething', 'Say something…')}
            disabled={isOffline || bannedHere || muted}
            data-live-chat-box
            className={cn(
              'live-chat-box chat-text-input max-h-32 resize-none text-white text-sm scrollbar-hide placeholder:whitespace-nowrap placeholder:overflow-hidden placeholder:text-ellipsis',
              canPickEmoji
                ? (showInlinePoints ? 'pr-28' : !overlay ? 'pr-[7.5rem]' : showSend ? 'pr-24' : 'pr-14')
                : (showInlinePoints ? 'pr-20' : showSend || !overlay ? 'pr-14' : 'pr-4'),
              !isOffline && replyTo && '!pt-9',
              overlay
                // One bottom row over the picture: a 44-tall box with 12 corners beside
                // 44 round dark buttons (see live-audience.css), same fill and hairline.
                // The broadcaster's is solid: blurring the live picture under it
                // redrew the words on every frame.
                ? cn(isHost ? 'bg-[rgb(15_15_18/0.92)]' : 'bg-[rgb(15_15_18/0.7)] backdrop-blur-md', 'min-h-[44px] rounded-xl border-white/[0.12] py-[11px] pl-3 placeholder:text-white/80')
                : 'min-h-[46px] rounded-xl border-white/10 bg-white/5 py-3 placeholder:text-zinc-500'
            )}
            rows={1}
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
          <div className="absolute bottom-[7px] right-2 flex items-center gap-1">
            {/* GIFs from the chat panel, beside the smiley and the mic. Over
                the picture (phone) the row is already full. */}
            {canPickEmoji && !overlay && !photo && (
              <EmojiGifPicker
                startTab="gif"
                triggerText={t('emojiPicker.tabGif', { defaultValue: 'GIF' })}
                triggerLabel={t('emojiPicker.tabGif', { defaultValue: 'GIF' })}
                triggerClassName="w-auto px-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700"
                onEmojiSelect={(emoji) => {
                  setNewMessage((draft) => draft + emoji);
                  mention.handleClose();
                }}
                onGifSelect={handleGifSelect}
              />
            )}
            {canPickEmoji && (
              <div data-live-emoji data-keep-dark={overlay ? '' : undefined} className="contents">
                <EmojiGifPicker
                  triggerLabel={t('emojiPicker.tabEmoji', { defaultValue: 'Emoji' })}
                  triggerClassName={overlay ? 'shrink-0 hover:bg-white/10' : 'shrink-0 text-zinc-400'}
                  onGifSelect={handleGifSelect}
                  onEmojiSelect={(emoji) => {
                    setNewMessage((draft) => draft + emoji);
                    mention.handleClose();
                  }}
                />
              </div>
            )}
            {/* No voice notes over a broadcast. The row is the stream's and
                it is already three buttons and a message box wide; holding
                a mic down to talk over someone else talking is not what
                anyone is doing here. The panel keeps it, until you start
                typing: then it folds into the send key. */}
            {!overlay && !showSend && (
              <div className="live-fold-in">
                <VoiceRecorder
                  onRecordingComplete={handleVoiceRecordingComplete}
                  disabled={isOffline || !isAuthenticated || bannedHere || muted}
                />
              </div>
            )}
            {/* Channel points, at the end of the empty box: the viewer's
                balance with this creator, and the rewards behind it. */}
            {showInlinePoints && <PointsButton streamId={liveStreamId} variant="inline" />}
            {(showSend || keyLeaving) && (
              <button
                type="button"
                onPointerDown={(e) => e.preventDefault()}
                onClick={handleSend}
                disabled={uploading || (!newMessage.trim() && !photo && !gifUrl) || !canPickEmoji}
                aria-label={t('tip.send', { defaultValue: 'Send' })}
                data-keep-dark={overlay ? '' : undefined}
                data-state={newMessage.trim() || gifUrl ? 'on' : 'off'}
                data-enter=""
                data-leaving={showSend ? undefined : ''}
                className="live-send-key"
              >
                <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>
        {(overlay || underTab) && viewerActions ? (
          // No padding of its own: the row is `items-end` and the buttons are
          // the box's height, so anything here lifts them off its baseline.
          // While typing they fold into the box (width to 0, sliding into
          // its end) and are out of reach until they unfold.
          <div
            className="live-row-actions shrink-0"
            data-folded={typing ? '' : undefined}
            aria-hidden={typing || undefined}
            {...(typing ? { inert: '' } : {})}
            style={{ maxWidth: typing ? 0 : (actionsWidth ?? undefined) }}
          >
            <div ref={actionsRef}>{viewerActions}</div>
          </div>
        ) : null}
        </div>
      </div>
      <FullscreenImageViewerLazy
        images={viewingImage ? [viewingImage] : []}
        initialIndex={0}
        isOpen={!!viewingImage}
        onClose={() => setViewingImage(null)}
        downloadable
      />
      {giving && liveStreamId && (
        <GivePointsSheet
          open={!!giveTarget}
          onOpenChange={(open) => { if (!open) setGiveTarget(null); }}
          streamId={liveStreamId}
          dailyCap={giving.dailyCap}
          target={giveTarget}
        />
      )}
    </div>
  );
}

/**
 * A line's reactions, played in as they land (Fly, Pop or Burst from
 * Settings), the same moving emoji and rolling count as Public Chat.
 */
function StreamReactionChips({ messageId, reactions, viewer, onChip, overVideo }: {
  messageId: string;
  /** Drawn over the picture: chips keep their dark glass and white count in every theme. */
  overVideo?: boolean;
  reactions?: Record<string, string[]>;
  viewer?: string;
  onChip: (emoji: string) => void;
}) {
  useReactionHost(messageId);
  const entries = Object.entries(reactions ?? {}).filter(([, a]) => a?.length);
  if (!entries.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {entries.map(([emoji, addrs]) => {
        const mine = !!viewer && addrs.some((a) => a.toLowerCase() === viewer);
        return (
          <button
            key={emoji}
            type="button"
            data-chat-reaction-chip
            data-keep-dark={overVideo ? '' : undefined}
            onClick={() => onChip(emoji)}
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] leading-none text-white',
              // bg-black/20: light tone keeps the count dark (bg-black/30 up is read as a photo overlay there and forced white).
              mine ? 'bg-white/20 ring-1 ring-white/50' : 'bg-black/20 ring-1 ring-white/10',
            )}
          >
            <ReactionGlyph messageId={messageId} emoji={emoji} addresses={addrs} me={viewer} className="h-3.5 m-0" />
            {addrs.length > 1 && <RollingCount value={addrs.length} className="tabular-nums" />}
          </button>
        );
      })}
    </div>
  );
}
