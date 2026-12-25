import { QuotedPostEmbed, RemovedQuoteNotice } from './QuotedPostEmbed';
import { usePostMenuContext } from '@/lib/post-menu';
import { ChatLinesLoading } from '@/components/app/chat/ChatLoading';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Live Card Component
 * ===================
 * Displays live stream content with viewer count and universal styling.
 * 
 * @example
 * ```tsx
 * <LiveCard stream={liveData} />
 * ```
 */

import { useState, useCallback, useRef, lazy, Suspense } from 'react';
import { walledRow } from '@/components/ErrorBoundary';
import { useNavigate } from 'react-router-dom';
import { cdnImage } from '@/lib/media-url';
import MoreVertical from "@/components/ui/cut-icons/morevertical";
import AssistantNavIcon from "@/components/ui/AssistantNavIcon";
import Flag from "@/components/ui/cut-icons/report";
import Ban from "@/components/ui/cut-icons/blocked";
import Info from "@/components/ui/cut-icons/information";

import Bell from "@/components/ui/cut-icons/alerts";
import Bookmark from "@/components/ui/cut-icons/save";

import { useTranslation as useI18n } from 'react-i18next';
import { cn } from '@/lib/utils';
import { CardHeader } from './CardHeader';
import { ActionBar } from './ActionBar';
const LivePostChat = lazy(() =>
  import('./LivePostChat').then((m) => ({ default: m.LivePostChat })),
);
import { LiveEndedMedia } from './LiveEndedMedia';
import { isPrivateLiveShut } from '@/lib/api/dehub/private-live';
import { PrivateLiveChatNote, PrivateLiveCover } from '../live/private/PrivateLiveCover';
// Lazy: only an on-air stream renders it, so the HLS glue stays off the boot path.
const LiveFeedPreview = lazy(() => import('./LiveFeedPreview').then(m => ({ default: m.LiveFeedPreview })));

import { GatedMedia } from './GatedMedia';
import { PostAIChatLazy } from './PostAIChatLazy';
import { ReportModal } from '../modals/ReportModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLiveReaction } from '@/hooks/use-live-reaction';
import { useLivePostEngagement } from '@/hooks/use-live-post-engagement';
import { useOnScreen } from '@/hooks/use-on-screen';
import { useAuth } from '@/contexts/AuthContext';
import { useBookmarkPost } from '@/hooks/use-bookmarks';
import { useBlockAuthor } from '@/hooks/use-block-author';
import { useNotifyWhenLive } from '@/hooks/use-notify-when-live';
import { LiveAudienceProfileContext, usePreviewAudienceProfile } from '../live/live-audience-profile';
import type { LiveStream } from '@/types/feed.types';

import { formatCount } from '@/lib/format-count';
import { publicChatShareTokenId } from '@/lib/live-public-chat-share';
import { getStreamMomentTokenId } from '@/lib/moment-share';
import { canScreenshotPost } from '@/lib/post-shot';
interface LiveCardProps {
  stream: LiveStream;
}

export const LiveCard = walledRow(function LiveCard({ stream }: LiveCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const engagement = useLivePostEngagement(stream, useOnScreen(cardRef));
  // `stream.id` is the stream's own id. Votes, saves and the chat room belong to the post.
  const postId = stream.tokenId ?? stream.id;
  const coverUrl = stream.thumbnail ? cdnImage(stream.thumbnail, { width: 720 }) : undefined;
  const { t: _copy } = _useCopy();
  const [showComments, setShowComments] = useState(false);
  const { t } = useI18n();
  const [showAIChat, setShowAIChat] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const navigate = useNavigate();
  const shareTokenId = publicChatShareTokenId(stream);
  const { previewHandoff, openAudienceProfile } = usePreviewAudienceProfile(
    stream.tokenId ?? stream.id, stream.title, stream.streamer, stream.avatar,
  );
  const { openLoginModal, walletAddress } = useAuth();
  // "Tuned in" on the card is the post's all-time views (`stream.viewers`);
  // who is in the room right now lives on the live page itself.
  const { selfReaction, sendLiveReaction } = useLiveReaction(stream.streamId, !!stream.isLive);
  // Bookmark state for the three-dot menu. The same action is an icon in the
  // ActionBar's left-anchored utility cluster on desktop; both read this one
  // shared query, so they cannot disagree.
  const { isBookmarked, isLoading: isBookmarkLoading, toggleBookmark } = useBookmarkPost(postId);
  const { blockAuthor } = useBlockAuthor();
  const notifyWhenLive = useNotifyWhenLive();
  const isOwnStream = !!walletAddress && stream.creatorId?.toLowerCase() === walletAddress.toLowerCase();
  const handleMuteStreamer = useCallback(() => {
    if (!walletAddress) { openLoginModal(); return; }
    if (!stream.creatorId) return;
    blockAuthor(stream.creatorId, stream.streamer || undefined);
  }, [walletAddress, openLoginModal, stream.creatorId, stream.streamer, blockAuthor]);
  const openPostInfoPage = useCallback(() => {
    navigate(`/app/post/${stream.id}/info`);
  }, [navigate, stream.id]);

  // Navigate to single post page when clicking non-interactive areas
  const handleCardClick = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const isInteractive = target.closest('button, a, input, textarea, [role="button"], [data-no-navigate]');
    if (isInteractive) return;
    // Allow text selection without navigating
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    navigate(`/app/post/${stream.id}`, { state: { fromFeed: true, liveRoom: true } });
  }, [navigate, stream.id]);

  const onPostContextMenu = usePostMenuContext(() => ({
    id: String(stream.tokenId ?? stream.id),
    authorId: stream.creatorId,
    authorName: stream.streamer,
    authorHandle: stream.creatorUsername,
    text: stream.title,
    title: stream.title,
    isLivePost: true,
    onAir: !!stream.isLive,
    visibility: stream.visibility,
    actions: { comments: () => setShowComments(true), report: () => setShowReportModal(true) },
  }));

  return (
    <div 
      ref={cardRef}
      data-live-card-tile
      onClick={handleCardClick}
      onContextMenu={onPostContextMenu}
      className="h-full rounded-xl border border-white/[0.12] bg-white/[0.03] p-3 cursor-pointer isolate"
    >
      {/* Header with AI and menu buttons */}
      <div className="flex items-start justify-between">
        <CardHeader
          username={stream.streamer}
          handle={stream.creatorUsername}
          avatarSeed={stream.avatar}
          contentType="live"
          isLive
          creatorId={stream.creatorId}
          creatorUsername={stream.creatorUsername}
          badgeBalance={stream.creatorBadgeBalance}
        />
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button onClick={(e) => { if (!walletAddress) { e.preventDefault(); e.stopPropagation(); openLoginModal(); } }} aria-label={_copy("copy.2545613b2ba8", { defaultValue: "Post options" })} className="text-zinc-400 hover:text-white transition-colors -mr-0.5">
                <MoreVertical className="w-[23.5px] h-[23.5px]" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-zinc-800 border-zinc-700">
              {/* Bookmark / Post info. Also on the action bar as icons on desktop —
                  the menu carries them at every width so there is one
                  reliable place to look. */}
              <DropdownMenuItem
                onClick={() => { if (!walletAddress) { openLoginModal(); return; } setShowAIChat(true); }}
                className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
              >
                <AssistantNavIcon className="w-4 h-4" /> {t("postOptions.aiOverview", "AI overview")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => toggleBookmark()}
                disabled={isBookmarkLoading}
                className={cn(
                  "hover:bg-zinc-700 cursor-pointer gap-2",
                  isBookmarked ? "text-yellow-500" : "text-white"
                )}
              >
                <Bookmark className={cn("w-4 h-4", isBookmarked && "fill-current")} />
                {isBookmarked ? t("postOptions.removeBookmark", "Remove bookmark") : t("postOptions.bookmark", "Bookmark")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={openPostInfoPage}
                className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
              >
                <Info className="w-4 h-4" /> {t("postInfo.title", "Post info")}
              </DropdownMenuItem>
              {!isOwnStream && (
                <DropdownMenuItem
                  onClick={() => { void notifyWhenLive(stream.creatorId, stream.streamer); }}
                  className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
                >
                  <Bell className="w-4 h-4" /> {t('postOptions.notifyWhenLive')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => setShowReportModal(true)}
                className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
              >
                <Flag className="w-4 h-4" /> {t('postOptions.report')}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleMuteStreamer} className="text-white hover:bg-zinc-700 cursor-pointer gap-2">
                <Ban className="w-4 h-4" /> {t('postOptions.blockCreator')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Thumbnail. Gated exactly like a video post's poster frame: a stream
          sold per view, held behind a token or marked mature stands behind the
          same sheet here, so the paywall is met before the click-through
          rather than after it. */}
      <div data-live-card-frame className="relative aspect-video w-full bg-black rounded-lg overflow-hidden">
        <GatedMedia
          gate={{
            tokenId: stream.tokenId || stream.id,
            creatorAddress: stream.creatorId,
            creatorName: stream.streamer,
            isPPV: stream.isPPV,
            ppvPrice: stream.ppvPrice,
            ppvCurrency: stream.ppvCurrency,
            ppvChainId: stream.ppvChainId,
            isLocked: stream.isLocked,
            lockedPrice: stream.lockedPrice,
            lockedCurrency: stream.lockedCurrency,
            lockedTokenAddress: stream.lockedTokenAddress,
            lockedChainId: stream.lockedChainId,
            subscriberPlans: stream.subscriberPlans,
            contentRating: stream.contentRating,
            canBypass: stream.isOwner || stream.isUnlocked,
          }}
          preview={coverUrl}
          className="rounded-lg"
        >
        {/* Every card has the same frame. A picture that does not fill it sits
            whole in the middle, over a blurred copy of itself. */}
        {coverUrl && (
          <img
            data-live-card-ambient
            src={coverUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="pointer-events-none absolute inset-0 h-full w-full max-w-none scale-125 object-cover blur-2xl brightness-[.55] saturate-150"
          />
        )}
        {isPrivateLiveShut(stream.privateLive) ? (
          <PrivateLiveCover view={stream.privateLive} cover={coverUrl} ended={!stream.isLive} />
        ) : stream.isLive && (stream.playbackUrl || stream.playbackUrls?.length) ? (
          /* On air: the carousel card plays the stream, not a still of it. */
          <Suspense fallback={null}>
            <LiveFeedPreview
              whole
              streamId={stream.streamId}
              streamStatus={stream.liveStatus}
              creatorId={stream.creatorId}
              isOwner={stream.isOwner}
              selfReaction={selfReaction}
              urls={[stream.playbackUrl, ...(stream.playbackUrls || [])]}
              thumbnail={coverUrl}
              fallbackLabel={t('feed.live')}
              live={{ title: stream.title, host: stream.creatorUsername }}
              audienceHandoff={previewHandoff}
            />
          </Suspense>
        ) : stream.isLive && stream.thumbnail ? (
          <img
            /* Live thumbnails come straight off the API as raw CDN paths, so
               they never passed through the media-url builders. 720 covers the
               aspect-video card at 2x. */
            src={cdnImage(stream.thumbnail, { width: 720 })}
            alt=""
            className="relative w-full h-full object-contain rounded-lg"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src =
                'https://images.unsplash.com/photo-1611162616475-46b635cb6868?w=480&h=270&fit=crop';
            }}
          />
        ) : (
          /* Ended live (or a live post missing its cover): show the cover image
             if there is one, otherwise its drawn banner — never an empty box. */
          <LiveEndedMedia
            whole
            thumbnail={stream.thumbnail}
            live={{ id: stream.streamId, title: stream.title, host: stream.creatorUsername }}
            label={stream.replayUrl
              ? (stream.replayTruncated ? _copy("copy.7874ebc95c83", { defaultValue: "Partial replay" }) : _copy("copy.92d23f5381ea", { defaultValue: "Replay" }))
              : undefined}
          />
        )}
        </GatedMedia>
      </div>

      {/* Info & Actions */}
      <div className="pt-3">
        <ActionBar
          liveShare
          visibility={stream.visibility}
          quotePolicy={stream.quotePolicy}
          isOwnPost={isOwnStream}
          onLiveReaction={stream.isLive ? sendLiveReaction : undefined}
          onShareToPublicChat={shareTokenId ? () => navigate('/app/messages?chat=public', { state: { shareLiveTokenId: shareTokenId } }) : undefined}
          postId={postId}
          tokenId={stream.tokenId ? Number(stream.tokenId) || undefined : undefined}
          streamMomentTokenId={getStreamMomentTokenId(stream)}
          canScreenshot={canScreenshotPost(stream)}
          utilityDesktopAnchor
          className="p-0 mb-2"
          onComment={() => setShowComments(prev => !prev)}
          {...engagement}
        />
        <p className="font-semibold text-white text-sm">{_copy("copy.34905eee7328", { defaultValue: "{{value1}} tuned in", value1: stream.viewers })}</p>
        <h3 className="text-white text-sm mt-1 line-clamp-2 min-h-[2lh] break-words">{stream.title}</h3>
        {stream.isQuotePost && (stream.quoteRevoked || !stream.quotedPost
          ? <RemovedQuoteNotice className="mt-2" />
          : <QuotedPostEmbed quotedPost={stream.quotedPost} quoteTokenId={stream.id} className="mt-2" />)}
        <p className="text-zinc-500 text-xs mt-1 truncate min-h-[1lh]">{stream.game}</p>
      </div>

      {/* The stream's chat — the same room the post page and the app join.
          A live post keeps one conversation; the comment button opens it. */}
      {showComments && (
        <div className="mt-3" data-no-navigate onClick={(e) => e.stopPropagation()}>
          <Suspense fallback={<ChatLinesLoading size="live" count={6} />}>
            <LiveAudienceProfileContext.Provider value={openAudienceProfile}>
              {isPrivateLiveShut(stream.privateLive)
                ? <PrivateLiveChatNote hostName={stream.streamer} />
                : <LivePostChat tokenId={postId} streamId={stream.streamId} isOffline={!stream.isLive} />}
            </LiveAudienceProfileContext.Provider>
          </Suspense>
        </div>
      )}

      {/* AI Chat */}
      <PostAIChatLazy
        isOpen={showAIChat}
        onClose={() => setShowAIChat(false)}
        postContext={{
          tokenId: stream.id,
          type: 'live',
          author: stream.streamer,
          title: stream.title,
          caption: `Playing ${stream.game} with ${formatCount(stream.viewers)} viewers`,
          imageUrl: stream.thumbnail
        }}
      />

      {/* Report Modal */}
      <ReportModal
        open={showReportModal}
        onOpenChange={setShowReportModal}
        tokenId={stream.id}
        contentType="video"
      />
    </div>
  );
}, (props) => props.stream, 'LiveCard');
