import { QualityRows } from '../video/QualityRows';
import { isReel, reelPlayerStyle, useImmersiveViewer } from '@/lib/immersive-viewer';
import { initialOf } from '@/lib/person-name';
import { PostShopButton } from '@/components/app/cards/PostShopButton';
import { canQuotePost, openQuoteComposer } from '@/features/post/lib/quote-composer';
import { canShareToMoment } from '@/lib/moment-share';
import { canScreenshotPost, openPostShot } from '@/lib/post-shot';
import { useTranslation as _useCopy } from 'react-i18next';
import { cdnImageSource } from "@/lib/media-url";
import { useVideoDownload } from "@/hooks/use-video-download";
import { useMatureGate } from "./MatureContentGate";
/**
 * Shorts Viewer Component
 * =======================
 * Full-screen shorts viewer with TikTok-style vertical carousel.
 * Renders 3 videos (prev/current/next) for smooth transitions.
 * Uses Framer Motion for smooth translateY animations.
 */

import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, useId, lazy, Suspense } from 'react';
import { useGlideOpen } from '@/lib/glide-height';
import { isClamped, onFontsSettled } from './FeedCaptionExpander';
import {
  claimMediaSession,
  releaseMediaSession,
  setMediaSessionPlaying,
} from '@/lib/media-session';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { openPostInfo } from '@/lib/preload-post-page';
import { ChevronUp, ChevronDown, UserCheck, Loader2, Globe, RotateCcw, Code } from "lucide-react";
import Music2 from "@/components/ui/cut-icons/music";
import Camera from '@/components/ui/cut-icons/camera';
import NextIcon from "@/components/ui/cut-icons/next";
import PowerIcon from "@/components/ui/cut-icons/superpowers";
import WorldIcon from "@/components/ui/cut-icons/world";
import Minimize from "@/components/ui/cut-icons/exit-fullscreen";
import Volume2 from "@/components/ui/cut-icons/volume";
import ArrowLeft from "@/components/ui/cut-icons/back";
import VolumeX from "@/components/ui/cut-icons/mute";
import Maximize from "@/components/ui/cut-icons/fullscreen";
import MoreHorizontal from "@/components/ui/cut-icons/more";
import PictureInPicture2 from "@/components/ui/cut-icons/picture-in-picture";
import { PHONE_VIEWER_CONTROL, VIEWER_CONTROL } from '@/lib/viewer-chrome';
import { installFirstTap } from '@/lib/first-tap';
import ReelFilter from '@/components/ui/cut-icons/filter';
import { useAppTheme } from '@/contexts/ThemeContext';
import { GlassBackground } from '@/components/app/GlassBackground';
import Eye from "@/components/ui/cut-icons/visibility";
import Info from "@/components/ui/cut-icons/information";
import Pencil from "@/components/ui/cut-icons/edit";
import Flag from "@/components/ui/cut-icons/report";
import Ban from "@/components/ui/cut-icons/blocked";
import UserPlus from "@/components/ui/cut-icons/add-account";
import Trash2 from "@/components/ui/cut-icons/delete";
import EyeOff from "@/components/ui/cut-icons/hidden";

import Download from "@/components/ui/cut-icons/download";
import { CastMenuItem } from './CastMenuItem';
import { visibleVideo } from '@/lib/castToTv';
import X from "@/components/ui/cut-icons/close";
import Play from "@/components/ui/cut-icons/play";
import Pause from "@/components/ui/cut-icons/pause";
import MessageSquare from "@/components/ui/cut-icons/messages";
import Bookmark from "@/components/ui/cut-icons/save";
import PostShareIcon from "@/components/ui/cut-icons/postshare";
import Send from "@/components/ui/cut-icons/send";
import Gem from "@/components/ui/cut-icons/diamond";
import Gift from "@/components/ui/cut-icons/gifts";
import { Zap } from "lucide-react";
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useSuperpowers } from '@/hooks/use-superpowers';

import { motion, AnimatePresence, PanInfo, type HTMLMotionProps, type MotionValue, useMotionValue, useTransform, animate } from 'framer-motion';
import { useTranslation as useContentTranslation, splitTranslatedTitleAndBody } from '../TranslatableText';
import { useTranslation as useI18n } from 'react-i18next';
import { formatPostAge, parsePostTimestamp } from '@/i18n/post-timestamp';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { BadgedName } from '@/components/app/BadgedName';
import { useShortsPagination } from '@/hooks/use-shorts-pagination';
import { useIsMobile } from '@/hooks/use-mobile';
import { useVisualViewportBox } from '@/hooks/use-keyboard-open';
import { useTypingTall } from '@/hooks/use-typing-tall';
import { useCommentsPullDismiss } from '@/hooks/use-comments-pull-dismiss';
import { useVideoViewTracking } from '@/hooks/use-view-tracking';
import { useBlockAuthor } from '@/hooks/use-block-author';
import { useAuth } from '@/contexts/AuthContext';
import { useEngagementWeight } from '@/hooks/use-engagement-weight';
import { useBookmarkPost } from '@/hooks/use-bookmarks';
import { usePostSaveCount } from '@/hooks/use-post-save-count';
import { voteOnPost, reactToPost, isFollowing as checkIsFollowing, updateTokenVisibility, type TokenVisibility } from '@/lib/api/dehub';
import {
  applyReactionDelta,
  isPositiveReaction,
  reactionForThumbTap,
  reactionMeta,
  reconcileReactionCounts,
  resolveThumbReaction,
  resolveThumbCount,
  type PostReaction,
  type ReactionCounts,
} from '@/lib/reactions';
import { ReactionEmoji } from './ReactionEmoji';
import { useHeartTap } from '@/lib/post-heart';
import { ThumbIcon } from './ThumbIcon';
import { LIKED_HEART_CLASS } from '@/lib/liked-heart';
import { useReactionTray } from '@/hooks/use-reaction-tray';
import { resolveMyReaction } from '@/lib/engagement';
import { ReactionPicker } from './ReactionPicker';
import { ReactionInfoDrawer } from './ReactionInfoDrawer';
import { PostUtilityMenuItems } from './PostUtilityMenuItems';
import { RemixMenuItems } from './LazyRemixMenuItems';
import { DuetCredit } from './DuetCredit';
import { ReactionOfChip, ReactionsLink } from '../remix/LazyReactionChips';
import { StitchAttribution } from './StitchAttribution';
import { useFollowOverrides, toggleFollowFor } from '@/hooks/use-follow';
import { toast } from 'sonner';
import { isPostReposted, markReposted, unmarkReposted } from '@/lib/repost-cache';
import { isDesktopPointer } from '@/lib/desktop-pointer';
import { CommentsLoading } from './CommentsLoading';
import { lazySheet } from '@/lib/lazy-sheet';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { TipModalLazy as TipModal } from '../modals/TipModalLazy';
import { ReportModal } from '../modals/ReportModal';
import { DeletePostModal } from '../modals/DeletePostModal';
import { ModeratorDeleteRow } from '@/components/app/post-menu/ModeratorDeleteRow';
import { biggerGift, usePostTipCount, usePostTopGift } from '@/hooks/use-post-tip-count';
import { usePostGift } from '@/lib/post-gift';
import { TipGemIcon } from './TipGemIcon';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import Quote from "@/components/ui/cut-icons/quote";
import Link from "@/components/ui/cut-icons/link";

import Repeat2 from "@/components/ui/cut-icons/repost";
import Captions from "@/components/ui/cut-icons/captions";
import { copyPostEmbedCode } from '@/lib/post-embed-code';
import { trackShare } from '@/lib/analytics';
import { useStoriesStore } from '@/store/storiesStore';
import { MomentAdd } from '@/components/app/stories/moment-icons';

import { cn } from '@/lib/utils';
import type { ShortVideo } from '@/types/feed.types';
import { useQueryClient } from '@tanstack/react-query';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { asViewerSlide, isVideoSlide, matureSlideForReveal } from '@/lib/short-video';
import { useOpenedShorts } from '@/hooks/use-opened-shorts';
import { VideoSlide } from './VideoSlide';
import { useShortsWhole } from '@/lib/shorts-whole-pref';
import { tagVideoTime } from '@/lib/video-time-tag';
import { RailBars } from './PhotoBars';
import { postTileMenuProps } from '@/lib/post-menu';
import { shortMenuTarget } from '@/lib/post-menu-targets';
import { LiveSwipeSlide } from './LiveSwipeSlide';
import { PostSwipeSlide } from './PostSwipeSlide';
import { pauseMediaIn, resumeMedia } from '@/lib/pause-media-in';
import { useVideoFullscreen } from '@/hooks/use-video-fullscreen';
import { useInAppVideoMini } from '@/hooks/use-in-app-video-mini';
import '@/styles/shorts-mini.css';
import { setVoteCache, getVoteCache } from '@/lib/vote-cache';
import { getVideoPreferences, getPlaybackRateFor, setPlaybackRate as vpSetPlaybackRate, nextPlaybackRate, formatRate, useMediaMuted, useMediaLooping, setIsLooping as vpSetIsLooping, useMediaVolume, setVolume as vpSetVolume } from '@/lib/video-preferences';
import { VideoVolumeControl } from '@/components/app/video/VideoVolumeControl';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import { createWheelPager } from '@/lib/wheel-pager';
import { swallowReleaseClick } from '@/lib/swallow-release-click';
import { swipeStep } from '@/lib/swipe-step';
import { commitsDismiss } from '@/lib/video-hold-gestures';
import { isAnyOverlayOpen, useAnyOverlayOpen, useBackCloses } from '@/lib/overlay-open';
import { watchShortsEngagement, type ShortsEngagement } from '@/lib/shorts-engaged';
import { usePostLinkCopyCount, useLinkCopyFloor, useTrackPostLinkCopy } from '@/hooks/use-link-copy-count';
import { viewerShareUrl, postSharePath } from '@/lib/share-url';
import {
  DOUBLE_TAP_LIKE_EVENT,
  OPEN_REACTIONS_EVENT,
  emitTapReactionCast,
  type DoubleTapLikeEventDetail,
  type OpenReactionsEventDetail,
} from '@/lib/tap-reactions';
import { profilePath } from '@/lib/profile-path';
import { BoldText } from '@/lib/bold-markup';

interface ShortsViewerProps {
  dedicatedShorts?: boolean;
  onBrowse?: () => void;
  onFeedMenu?: () => void;
  /** Scroller Home: pulling down on the first slide loads a fresh set. */
  onPullRefresh?: () => void;
  /** The slide now on screen, for a list that must hold still around it. */
  onCurrent?: (id: ShortVideo['id']) => void;
  menuOpen?: boolean;
  feedOptions?: import('react').ReactNode;
  scrollerHeader?: import('react').ReactNode;
  shorts: ShortVideo[];
  initialIndex: number;
  onClose: () => void;
  /** Callback to load more shorts when reaching near the end */
  onLoadMore?: () => void;
  /** Whether there are more shorts to load */
  hasMore?: boolean;
  /** Whether currently loading more shorts */
  isLoadingMore?: boolean;
  /** Reuse the tapped feed player, including its decoded frame and buffer. */
  reuseInitialVideo?: boolean;
}

/** Format count for display (e.g., 1500 -> 1.5K) */
function formatCount(count?: number | string): string {
  if (typeof count === 'string') return count;
  const value = count ?? 0;
  if (value >= 1000000) return `${(value / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return value.toString();
}

/** Expandable post description with Show more / Show less */
function ExpandableDescription({ text }: { text: string }) {
  const { t: _copy } = _useCopy();
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const glideOpen = useGlideOpen(boxRef, setExpanded);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [text]);

  useEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => setClamped(isClamped(el));
    if (typeof ResizeObserver === 'undefined') { measure(); return; }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const stopFonts = onFontsSettled(measure);
    return () => { ro.disconnect(); stopFonts(); };
  }, [text, expanded]);

  return (
    // Spacing above belongs to ShortCaption, which may be drawing a title
    // immediately over this.
    <div className="flex-shrink-0">
      <div ref={boxRef} data-shorts-scrollable={expanded || undefined} className={cn(expanded && "max-h-[7.5rem] overflow-y-auto") }>
        <p
          ref={ref}
          className={cn("text-white/80 text-xs lg:text-sm", !expanded && "line-clamp-2")}
        >
          <BoldText text={text} />
        </p>
      </div>
      {(clamped || expanded) && (
        <button
          onClick={() => glideOpen(!expanded)}
          className="text-white/50 hover:text-white text-[11px] mt-0.5 transition-colors"
        >
          {expanded ? _copy("copy.94ea9b1d33a0", { defaultValue: "Show less" }) : _copy("copy.f5c9bd131486", { defaultValue: "Show more" })}
        </button>
      )}
    </div>
  );
}

/**
 * A short's caption — its title, its body, and the way back to the original
 * once they have been translated.
 *
 * Two things this fixes. Shorts showed the description only, so a post whose
 * author filled in both a title and a description lost the title — and since
 * the composer writes the caption into the *title* and leaves the description
 * empty, the feed and the reel were reading different halves of the same post.
 * And nothing here ever translated: the feed auto-translates every card, then
 * opening one of those posts full-screen handed the reader back the original.
 *
 * Title and body go out as ONE request and come back split, the way the feed
 * cards do it — one translation per post rather than two. See
 * splitTranslatedTitleAndBody for what happens when the blank line separating
 * them does not survive the round trip.
 *
 * The translation lives here, not in the viewer, because the viewer is a single
 * component for the whole reel: a hook up there would still be holding the
 * previous short's translated text at the moment you swiped, and print it under
 * the next video. Callers key this on the post id so each short starts clean.
 */
function ShortCaption({
  short,
  variant,
  expanded,
  onToggleExpanded,
}: {
  short: ShortVideo;
  /** 'stacked' clamps the body behind its own Show more; 'tap' opens on tap. */
  variant: 'stacked' | 'tap';
  /** 'tap' only — the open state lives in the viewer, which holds the chrome open while it is. */
  expanded?: boolean;
  onToggleExpanded?: (open: boolean) => void;
}) {
  const { t: _copy } = _useCopy();
  const { t } = useI18n();

  // "Untitled" is the uploader's placeholder, not a heading anybody wrote.
  const rawTitle = (short.title || '').trim();
  const title = rawTitle.toLowerCase() === 'untitled' ? '' : rawTitle;
  // A description that only repeats the title earns neither a second line nor
  // half of a translation request.
  const rawBody = (short.description || '').trim();
  const body = rawBody && rawBody !== title ? rawBody : '';

  const {
    isTranslated,
    translatedText,
    isLoading,
    handleShowOriginal,
  } = useContentTranslation([title, body].filter(Boolean).join('\n\n'));

  let shownTitle: string | undefined = title || undefined;
  let shownBody: string | undefined = body || undefined;
  if (isTranslated && translatedText) {
    [shownTitle, shownBody] = splitTranslatedTitleAndBody(translatedText, title || undefined, body || undefined);
  }

  // "more" only when the clamped lines are actually hiding text, measured on
  // screen rather than guessed from the character count.
  const textBoxRef = useRef<HTMLDivElement>(null);
  const glideOpen = useGlideOpen(textBoxRef, open => onToggleExpanded?.(open));
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    const box = textBoxRef.current;
    if (!box || expanded) return;
    const lines = Array.from(box.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
    const measure = () => setClamped(lines.some(isClamped));
    if (typeof ResizeObserver === 'undefined') { measure(); return; }
    const ro = new ResizeObserver(measure);
    lines.forEach(line => ro.observe(line));
    const stopFonts = onFontsSettled(measure);
    return () => { ro.disconnect(); stopFonts(); };
  }, [expanded, shownTitle, shownBody, variant]);

  const reactionChips = (
    <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
      <ReactionOfChip tokenId={short.id} />
      <ReactionsLink tokenId={short.id} />
    </div>
  );
  if (!shownTitle && !shownBody) return reactionChips;

  // Auto-translate is on by default, so the control this surface needs is the
  // way back — not a button asking for something that already happened. Taking
  // it holds the original until you swipe off this short and return.
  const control = isLoading ? (
    <span className="mt-1 flex items-center gap-1 text-[rgba(255,255,255,0.6)] text-[11px]">
      <Loader2 className="w-3 h-3 animate-spin" />
      {t('common.translating')}
    </span>
  ) : isTranslated ? (
    <button
      onClick={handleShowOriginal}
      className="mt-1 flex items-center gap-1 text-[rgba(255,255,255,0.6)] hover:text-white text-[11px] transition-colors"
    >
      <RotateCcw className="w-3 h-3" />
      {t('common.showOriginal')}
    </button>
  ) : null;

  if (variant === 'tap') {
    return (
      <div>
        <button
          onClick={() => glideOpen(!expanded)}
          className="text-left w-full"
        >
          {/* Collapsed height comes from the line clamps below, not a fixed
              max-height. The 2.5rem this used to carry was two lines of body
              and nothing else; with a title above it, the first line of the
              caption sat half outside the box. */}
          <div
            ref={textBoxRef}
            data-shorts-scrollable={expanded || undefined}
            style={expanded ? { touchAction: 'pan-y' } : undefined}
            className={`overflow-y-auto scrollbar-hide ${
              expanded ? 'max-h-[55svh]' : ''
            }`}
          >
            {shownTitle && (
              <p className={`text-white text-sm font-semibold leading-relaxed [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)] ${
                expanded ? 'whitespace-pre-wrap' : 'line-clamp-1'
              }`}>
                <BoldText text={shownTitle} />
              </p>
            )}
            {shownBody && (
              <p className={`text-white text-sm leading-relaxed [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)] ${
                expanded ? 'whitespace-pre-wrap' : 'line-clamp-2'
              }`}>
                <BoldText text={shownBody} />
              </p>
            )}
          </div>
          {(expanded || clamped) && (
            <span className="text-white/60 text-xs mt-1">
              {expanded ? _copy("copy.4fdd3b6201a2", { defaultValue: "less" }) : _copy("copy.187897ce0afc", { defaultValue: "more" })}
            </span>
          )}
        </button>
        {control}
        {reactionChips}
      </div>
    );
  }

  return (
    <div className="mt-2 lg:mt-3 flex-shrink-0">
      {shownTitle && (
        <p className="text-white text-sm lg:text-base font-medium leading-snug mb-1">
          <BoldText text={shownTitle} />
        </p>
      )}
      {shownBody && <ExpandableDescription text={shownBody} />}
      {control}
      {reactionChips}
    </div>
  );
}

// Smooth tween transition - eliminates spring overshoot for buttery landing
const SMOOTH_TRANSITION = {
  type: 'tween',
  duration: 0.35,
  ease: [0.25, 0.1, 0.25, 1], // CSS ease-out equivalent
} as const;

// Desktop paging: a critically damped spring, so a swipe lands without
// running past the short and coming back. The page and the drag offset share
// it, so their sum moves as one spring.
const PAGE_SPRING = { type: 'spring', stiffness: 400, damping: 40, mass: 1 } as const;

/** One page of the viewer, placed by the shared page position. */
function PagerSlide({ page, index, style, ...rest }: { page: MotionValue<number>; index: number } & HTMLMotionProps<'div'>) {
  const y = useTransform(page, (at) => `${(index - at) * 100}%`);
  return <motion.div {...rest} style={{ ...style, y }} />;
}

/**
 * Phone release: the slide leaves at the finger's speed and eases to rest.
 *
 * The fixed tween starts at 40% of its average speed, so a quick flick
 * visibly braked on release and then glided in. Here the curve's opening
 * slope is set from the release velocity and the distance still to travel,
 * the way a native pager carries a flick into its snap. Same length as
 * SMOOTH_TRANSITION, so the paging lock keeps its timing.
 */
export function releaseTransition(velocity: number, remaining: number) {
  const duration = SMOOTH_TRANSITION.duration;
  if (!(remaining > 1) || !Number.isFinite(velocity) || velocity <= 0) return SMOOTH_TRANSITION;
  // Opening slope relative to the average speed: 1 = linear start.
  const slope = Math.min(4, Math.max(0.4, (velocity * duration) / remaining));
  return { type: 'tween', duration, ease: [0.25, Math.min(1, 0.25 * slope), 0.3, 1] } as const;
}
// A half push that springs back: bouncier, it is the "not far enough" answer.
const SNAP_BACK_SPRING = { type: 'spring', stiffness: 520, damping: 28, mass: 1 } as const;

// Tap-to-restore band used while the mobile chrome is hidden: the lower part of
// the frame where the overlays live, stopping short of VideoSlide's bottom 15%
// seek strip so a restore tap never scrubs the timeline.
const RESTORE_ZONE_TOP = 0.61; // 30% -> 24% of the frame: 20% smaller.
const RESTORE_ZONE_BOTTOM = 0.85;

/** How long a pause tap waits for a second tap (a like) before it pauses. */
const PAUSE_TAP_DELAY_MS = 250;
// The play/pause target: the middle third of the frame on both axes. A tap
// outside it hides or shows the buttons instead.
const PAUSE_ZONE_START = 1 / 3;
const PAUSE_ZONE_END = 2 / 3;

// How long a short plays untouched before the chrome clears itself. The
// swipe-down is a deliberate act almost nobody discovers, so a short played
// straight through kept its caption, avatar and action row over the frame for
// its whole run. Long enough to read who posted it, short enough that the
// video is unobstructed for most of its length.
const AUTO_HIDE_MS = 3000;

/** How far in from the left edge a swipe-back may start (the shell uses 28). */
const EDGE_SWIPE_ZONE_PX = 44;
/** Sideways travel before an edge drag counts as a swipe back. */
const EDGE_SWIPE_CLAIM_PX = 12;
/** The settle after letting go of a drag-to-leave that did not commit. */
const DISMISS_SPRING = { type: 'spring', stiffness: 420, damping: 38, mass: 0.8 } as const;
const DISMISS_OUT = { duration: 0.2, ease: 'easeOut' } as const;

// The same idea on desktop, where there is a pointer to key off: the chrome
// clears once the mouse has been still for this long, and the moment it leaves
// the frame entirely. Shorter than the mobile timer because a mouse move brings
// it straight back, so clearing early costs nothing.
const DESKTOP_AUTO_HIDE_MS = 2000;

/** Drag travel before the short it is heading for starts playing (silently). */
const PEEK_START_PX = 8;

/**
 * The pair of controls in the video's top-right corner, as one class string.
 *
 * They read as a single two-button control, and they used to be built in two
 * different components from hand-copied classes, which drifted: fullscreen
 * carried a `saturate-[180%]` mute never had, so the two sat side by side in
 * visibly different shades. Both are built from this now — position and the
 * hidden state are all either is allowed to add.
 */
// Same lazy chunk the feed card uses: fetched on the tap that opens it.
// The comments and the send-to-a-chat sheet are half of the Shorts code, and
// the first video waited for both. They follow once it is up.
const CommentsSection = lazyWithRetry(() => import('./CommentsSection').then((m) => ({ default: m.CommentsSection })));
const ShareToDmModal = lazySheet(() => import('@/components/app/modals/ShareToDmModal').then((m) => ({ default: m.ShareToDmModal })));
const COMMENTS_AFTER_MS = 1200;
/** On phones the same shape stands there while the sheet slides in. */
const CommentsArriving = CommentsLoading;
const BoostModal = lazy(() =>
  import('../modals/BoostModal').then((m) => ({ default: m.BoostModal }))
);

/** Desktop corner tools over the video: plain icons with a soft shadow, no box. */
/** White on any picture, snow included: a thin dark edge plus a soft shade (`--viewer-icon-edge`). */
const VIEWER_ICON = 'w-10 h-10 flex items-center justify-center text-white/90 hover:text-white [filter:var(--viewer-icon-edge)]';
const CORNER_CONTROL =
  `absolute top-3 z-10 ${VIEWER_ICON} transition-[opacity,color] duration-300`;

/** Sound button: a round glass transport control, white glyph. Same size and place as before. */
const ROUND_GLASS = 'rounded-full border-white/20 bg-black/30 bg-none backdrop-blur-[24px] backdrop-saturate-[180%]';

const SHARE_ROW =
  'flex items-center gap-3 px-4 py-3 text-white [@media(hover:hover)]:hover:bg-white/10 rounded-xl transition-colors text-left';

/**
 * Follow answers outlive one viewer, "not following" included: reopening the
 * reel or swiping back to a creator does not ask again, so the follow button
 * no longer blinks a loading box on every slide. A follow or unfollow made
 * since is in the follow overrides, which win over this.
 */
const followAnswers = new Map<string, boolean>();

export function ShortsViewer({ dedicatedShorts, onBrowse, scrollerHeader, onFeedMenu, onPullRefresh, onCurrent, feedOptions, menuOpen: filtersOpen, shorts: entries, initialIndex, onClose, onLoadMore, hasMore, isLoadingMore, reuseInitialVideo = false }: ShortsViewerProps) {
  const kidsMode = useKidsModeLock();
  // Kept by post, not by row: a feed that refetches hands over new rows, and
  // the post being watched must not go back under its cover.
  const { opened, opening, open: openEntry, showMature } = useOpenedShorts(kidsMode);
  const shorts = useMemo(() => entries.map(entry => {
    const shown = kidsMode ? undefined : opened.get(entry.id);
    if (shown && shown !== true) return shown;
    if (!kidsMode && (shown || showMature)) return matureSlideForReveal(asViewerSlide(entry)) ?? asViewerSlide(entry);
    return asViewerSlide(entry);
  }), [entries, kidsMode, opened, showMature]);
  const { t: _copy } = _useCopy();
  const { t, i18n } = useI18n();
  const { theme } = useAppTheme();
  const mediaIcons = theme === 'scroller' || theme === 'immersive';
  const Power = mediaIcons ? PowerIcon : Zap;
  const PublicIcon = mediaIcons ? WorldIcon : Globe;
  const instanceId = useId();
  useEffect(() => {
    const paused = Array.from(document.querySelectorAll<HTMLElement>('[data-cached-page]'))
      .flatMap((page) => pauseMediaIn(page));
    return () => resumeMedia(paused);
  }, []);
  const [selection, setSelection] = useState(() => ({ id: shorts[initialIndex]?.id, index: initialIndex }));
  // The remembered place first: a list holding the same post twice must not
  // send the viewer back to its first copy.
  const selectedIndex = shorts[selection.index]?.id === selection.id
    ? selection.index : shorts.findIndex(short => short.id === selection.id);
  const currentIndex = selectedIndex >= 0 ? selectedIndex : Math.min(selection.index, Math.max(0, shorts.length - 1));
  const [slideRatio, setSlideRatio] = useState<{ id: string | number; ratio: number } | null>(null);
  const selected = shorts[currentIndex];
  const pageFrom = useRef({ index: currentIndex, from: currentIndex });
  if (pageFrom.current.index !== currentIndex) pageFrom.current = { index: currentIndex, from: pageFrom.current.index };
  const aspect = slideRatio && selected?.id === slideRatio.id ? slideRatio.ratio : selected?.storedAspect;
  const [showWhole] = useShortsWhole();
  const immersiveReel = !scrollerHeader && isReel(theme, !!dedicatedShorts || !!selected?.isShort, aspect);
  const cssPlayerHeight = immersiveReel || (theme === 'immersive' && !scrollerHeader);
  const prefMuted = useMediaMuted();
  // The browser refused sound on a short (iPhone, fast swiping), so it plays
  // silent until the viewer taps the speaker. Not saved as their choice.
  const [autoMuted, setAutoMuted] = useState(false);
  const isMuted = prefMuted || autoMuted;
  const handleAutoMuted = useCallback(() => setAutoMuted(true), []);
  const toggleMute = useCallback(() => {
    if (autoMuted && !prefMuted) {
      setAutoMuted(false);
      // Inside the tap, so the browser lets the sound start.
      document.querySelectorAll<HTMLVideoElement>('video.shorts-inline-video').forEach((v) => {
        if (!v.paused) v.muted = false;
      });
      return;
    }
    videoPlaybackManager.globalMuted = getVideoPreferences().mediaMuted !== true;
  }, [autoMuted, prefMuted]);
  // The speaker's slider: the same saved level as feed and post videos.
  // Down to nothing is muted; up off the bottom is sound again.
  const shortsVolume = useMediaVolume();
  const [volumeOpen, setVolumeOpen] = useState(false);
  const setShortsVolume = useCallback((level: number) => {
    vpSetVolume(level);
    if (level === 0) {
      if (!prefMuted) videoPlaybackManager.globalMuted = true;
      return;
    }
    if (autoMuted) {
      setAutoMuted(false);
      document.querySelectorAll<HTMLVideoElement>('video.shorts-inline-video').forEach((v) => {
        if (!v.paused) v.muted = false;
      });
    }
    if (prefMuted) videoPlaybackManager.globalMuted = false;
  }, [autoMuted, prefMuted]);
  const speakerSilent = isMuted || shortsVolume === 0;
  /** A level dragged down to nothing comes back up, or unmuting would stay silent. */
  const handleSpeakerClick = useCallback(() => {
    if (shortsVolume === 0) setShortsVolume(0.8);
    else toggleMute();
  }, [shortsVolume, setShortsVolume, toggleMute]);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const transitioningRef = useRef(false);
  useEffect(() => {
    if (!isTransitioning) return;
    const timer = setTimeout(() => {
      transitioningRef.current = false;
      pageTransitionRef.current = SMOOTH_TRANSITION;
      setIsTransitioning(false);
    }, SMOOTH_TRANSITION.duration * 1000);
    return () => clearTimeout(timer);
    // A swipe that lands during a page change starts its own full slide.
  }, [isTransitioning, currentIndex]);
  const [showPlayIndicator, setShowPlayIndicator] = useState<'play' | 'pause' | null>(null);
  const [showComments, setShowComments] = useState(false);
  // The desktop Scroller panel stays open while you page, loading each post's thread.
  const keepCommentsRef = useRef(false);
  const commentsPullDismiss = useCommentsPullDismiss(() => setShowComments(false));
  // The phone split mounts the comment list only once its slide has landed.
  // Mounting it on the opening frame blocked the main thread for the first
  // ~200ms of a 350ms slide, so the sheet and the player both skipped straight
  // to the middle of the motion — the judder on open.
  const [commentsLanded, setCommentsLanded] = useState(false);
  useEffect(() => {
    if (!showComments) setCommentsLanded(false);
  }, [showComments]);
  const [commentsInitialTab, setCommentsInitialTab] = useState<'replies' | 'quotes' | 'reposts' | 'search' | undefined>(undefined);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  // The Share button's own panel; the options drawer is the ⋯ menu.
  const [sharePanelOpen, setSharePanelOpen] = useState(false);
  const menuOpen = shareSheetOpen || !!filtersOpen || sharePanelOpen;
  useEffect(() => {
    const later = setTimeout(() => { void CommentsSection.preload().catch(() => {}); }, isDesktopPointer() ? 0 : COMMENTS_AFTER_MS);
    return () => clearTimeout(later);
  }, []);
  useEffect(() => { if (menuOpen) void ShareToDmModal.preload().catch(() => {}); }, [menuOpen]);
  const closeOptions = () => {
    if (filtersOpen) onClose();
    setShareSheetOpen(false);
  };
  // Loop off (the default): a short that ends moves on to the next one.
  const isLooping = useMediaLooping();
  const [captionSlot, setCaptionSlot] = useState<HTMLDivElement | null>(null);
  const [shareToDmOpen, setShareToDmOpen] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showBoostModal, setShowBoostModal] = useState(false);
  const [visibility, setVisibility] = useState<TokenVisibility>('public');
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [overlaysHidden, setOverlaysHidden] = useState(false);
  // The same clear, reached by playing untouched for AUTO_HIDE_MS. Separate
  // from overlaysHidden: a swipe is deliberate, so it survives a tap and never
  // re-arms itself, and neither is true of this one.
  const [autoHidden, setAutoHidden] = useState(false);
  const [isTimelineSeeking, setIsTimelineSeeking] = useState(false);
  // A scrub is attention: it brings rested chrome back with it.
  const beginTimelineSeek = useCallback(() => { setIsTimelineSeeking(true); setAutoHidden(false); }, []);
  const endTimelineSeek = useCallback(() => setIsTimelineSeeking(false), []);
  const [playbackRate, setPlaybackRate] = useState(() => getVideoPreferences().playbackRate);
  
  // Gesture tracking for overlay hide/show
  const overlaySwipeStartY = useRef<number | null>(null);
  const overlaySwipeStartX = useRef<number | null>(null);
  // What the last video tap did, so the second tap of a double tap (a like)
  // can put it back: a pause, or the chrome state from before the toggle.
  const lastVideoTap = useRef<{ kind: 'pause' } | { kind: 'chrome'; overlaysHidden: boolean; autoHidden: boolean } | null>(null);

  // Which short sits in the frame, fractional while one page gives way to the
  // next. Every slide and the overlay read it, so they cannot drift apart.
  const page = useMotionValue(currentIndex);
  // The list changed around the short being watched: same short, new place.
  const placed = useRef({ id: selected?.id, index: currentIndex });
  if (placed.current.index !== currentIndex && placed.current.id === selected?.id) {
    const shift = currentIndex - placed.current.index;
    page.jump(page.get() + shift);
  }
  placed.current = { id: selected?.id, index: currentIndex };

  // Drag state for visual feedback
  // Finger movement stays on the compositor, without rerendering every sheet,
  // caption and player at touch frequency.
  const dragOffset = useMotionValue(0);
  // Where the slides were when the finger caught them: a drag that starts
  // while the last one is still settling carries on from there.
  const dragBase = useRef(0);
  const dragMoved = useRef(false);
  const setDragOffset = useCallback((value: number) => {
    // A finger that has not pulled the page yet leaves the settle running.
    if (!value && !dragMoved.current) return;
    dragMoved.current = true;
    // The settle would keep writing its own positions under the finger.
    dragOffset.stop();
    dragOffset.set(dragBase.current + value);
  }, [dragOffset]);
  // The curve the next phone page change and drag return share (see
  // releaseTransition). Their sum is the slide's position, so both must
  // run the same curve; anything that is not a flick uses the plain tween.
  const pageTransitionRef = useRef<ReturnType<typeof releaseTransition>>(SMOOTH_TRANSITION);
  const resetDragOffset = useCallback(() => {
    animate(dragOffset, 0, pageTransitionRef.current);
  }, [dragOffset]);
  
  // Voting state - synced with API
  const [isLiked, setIsLiked] = useState(false);
  const [isDisliked, setIsDisliked] = useState(false);
  const [localLikeCount, setLocalLikeCount] = useState(0);
  const [localDislikeCount, setLocalDislikeCount] = useState(0);
  // Heart requests per short, sent one at a time in tap order. A tap never
  // waits for the last one to save: it shows at once and its request queues.
  const voteQueuesRef = useRef(new Map<string, { chain: Promise<void>; pending: number; failures: number }>());
  const [justVoted, setJustVoted] = useState<'like' | 'dislike' | null>(null);
  useEffect(() => {
    if (!justVoted) return;
    const timer = setTimeout(() => setJustVoted(null), 400);
    return () => clearTimeout(timer);
  }, [justVoted]);
  const [myReaction, setMyReaction] = useState<PostReaction | null>(null);
  const [localReactionCounts, setLocalReactionCounts] = useState<ReactionCounts>({});
  // The two reaction trays are declared further down, past the vote handlers
  // that have to put them away. These are how those handlers reach them.
  const closeTrays = useRef<() => void>(() => {});
  const openLikeTray = useRef<() => void>(() => {});
  const [reactionInfoOpen, setReactionInfoOpen] = useState(false);

  // Follow state — shared cross-surface overrides win over the local session set
  const [followedCreators, setFollowedCreators] = useState<Set<string>>(new Set());
  const [followCheckingCreators, setFollowCheckingCreators] = useState<Set<string>>(new Set());
  const followOverrides = useFollowOverrides();
  const isCreatorFollowed = useCallback((addr?: string | null) =>
    !!addr && (followOverrides.get(addr.toLowerCase()) ?? followedCreators.has(addr)),
  [followOverrides, followedCreators]);
  
  const containerRef = useRef<HTMLDivElement>(null);
  // Back, like, share, mute... answer the first tap even straight after a
  // flick, when the browser drops that tap's click. See lib/first-tap.
  useEffect(() => {
    const root = containerRef.current;
    return root ? installFirstTap(root) : undefined;
  }, []);
  // Turns the trackpad's continuous wheel stream into a drag that follows the
  // fingers and pages one short per swipe — see `createWheelPager`. Lazily
  // built into a ref rather than a memo: it carries the live gesture, and a
  // memo React is free to discard would drop it mid-swipe.
  const wheelPagerRef = useRef<ReturnType<typeof createWheelPager>>();
  if (!wheelPagerRef.current) wheelPagerRef.current = createWheelPager();
  // The slide the pointer was last hit-tested onto — kept mounted, see
  // visibleIndices.
  const [pointerPinnedIndex, setPointerPinnedIndex] = useState<number | null>(null);
  const isMobile = useIsMobile();
  const wideStage = !isMobile && !dedicatedShorts && !scrollerHeader && !immersiveReel && (aspect ?? 0) > 1.2;
  const [buttonPosition, setButtonPosition] = useState<'side' | 'bottom' | null>(() => {
    try {
      const saved = localStorage.getItem('shorts-button-position');
      return saved === 'side' || saved === 'bottom' ? saved : null;
    } catch { return null; }
  });
  // Immersive opens with the buttons on the side, so it keeps a choice of its own.
  const [reelSide, setReelSide] = useState(() => {
    try { return localStorage.getItem('shorts-button-position-immersive') !== 'bottom'; } catch { return true; }
  });
  const preferSide = immersiveReel ? reelSide : buttonPosition ? buttonPosition === 'side' : theme === 'scroller';
  const toggleLayout = () => {
    const next = preferSide ? 'bottom' : 'side';
    if (immersiveReel) {
      setReelSide(!reelSide);
      try { localStorage.setItem('shorts-button-position-immersive', next); } catch { /* Session only */ }
      return;
    }
    setButtonPosition(next);
    try { localStorage.setItem('shorts-button-position', next); } catch { /* Session only */ }
  };
  const [railFits, setRailFits] = useState(() => typeof window !== 'undefined' && window.innerHeight >= 560);
  useEffect(() => {
    const resize = () => setRailFits(window.innerHeight >= 560);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const side = preferSide && (immersiveReel || railFits);
  // A phone stays a phone when it is turned sideways, where it is wider than
  // the phone layout's breakpoint.
  const [isTouchPhone] = useState(() => typeof window !== 'undefined'
    && window.matchMedia('(pointer: coarse)').matches
    && Math.min(window.screen.width, window.screen.height) < 768);
  // Around a video that does not fill a phone screen: the plain backdrop on
  // System and Minimal, a mirrored floor on Osaka and Glass, and light from
  // the picture on the other immersive themes.
  const phoneStage = !(isMobile || isTouchPhone) ? undefined
    : theme === 'scroller' || theme === 'system' || theme === 'minimal' || theme === 'light' ? 'clean' as const
    : theme === 'osaka' || theme === 'glass' ? 'floor' as const
    : 'glow' as const;
  // The page under the viewer keeps its place, as under the feed's sheet.
  const commentsViewport = useVisualViewportBox(isMobile && showComments, { keepPageScroll: true });
  // Typing takes the room above the keys, the same as the feed's sheet.
  const { tall: commentsTall } = useTypingTall(isMobile && showComments);

  /**
   * Immersive fullscreen (desktop).
   *
   * The element that goes fullscreen is the VIDEO CONTAINER, not the <video>
   * and not a slide: everything the viewer needs — mute, the action bar, the
   * creator block, the seek strip — is inside that container, and only what
   * lives inside the fullscreened element paints in the top layer. Fullscreening
   * anything smaller returns a bare video with every control stranded on the
   * hidden page below.
   *
   * The hook is handed NO video on purpose. Given one it prefers
   * `video.webkitEnterFullscreen()`, the single path that cannot carry chrome
   * (iOS fullscreens the media element itself, controls and all replaced by the
   * system player). Fullscreen here is desktop-only, so the container path is
   * the only one that should ever run.
   */
  const fullscreenTargetRef = useRef<HTMLDivElement>(null);
  // The same node, as state: the active slide portals its progress bar in here
  // (see `progressLayer` on VideoSlide), and a portal target has to be
  // something a render can react to. The callback is memoised because an inline
  // one changes identity every render, and React would then detach and re-attach
  // the ref — setting this back to null and round-tripping forever.
  const [videoContainer, setVideoContainer] = useState<HTMLDivElement | null>(null);
  // The scrubber's slot in the phone stack, as state for the same reason.
  const [seekSlot, setSeekSlot] = useState<HTMLDivElement | null>(null);
  const [timeSlot, setTimeSlot] = useState<HTMLDivElement | null>(null);
  const attachVideoContainer = useCallback((node: HTMLDivElement | null) => {
    fullscreenTargetRef.current = node;
    setVideoContainer(node);
  }, []);
  // The phone caption/creator/actions stack's height, published as
  // --shorts-info-h on the viewer so the active slide's subtitles sit just
  // above it instead of at a fixed share of the screen.
  const infoStackWatch = useRef<{ observer: ResizeObserver; host: HTMLElement } | null>(null);
  const measureInfoStack = useCallback((node: HTMLDivElement | null) => {
    const previous = infoStackWatch.current;
    if (previous) {
      previous.observer.disconnect();
      previous.host.style.removeProperty('--shorts-info-h');
      infoStackWatch.current = null;
    }
    if (!node || typeof ResizeObserver === 'undefined') return;
    const host = node.closest<HTMLElement>('[data-shorts-viewer]');
    if (!host) return;
    const observer = new ResizeObserver(() => {
      const height = node.offsetHeight;
      if (height > 0) host.style.setProperty('--shorts-info-h', `${height}px`);
      else host.style.removeProperty('--shorts-info-h');
    });
    observer.observe(node);
    infoStackWatch.current = { observer, host };
  }, []);
  // The player clips its slides, but a clipped box can still be scrolled by
  // code: a chat scrolling to its newest line, or focus moving into the slide
  // parked below. Scrolled, it showed the next short, paused, while the one
  // playing sat out of sight. It never scrolls, so put it straight back.
  useEffect(() => {
    if (!videoContainer) return;
    const pin = () => {
      if (videoContainer.scrollTop) videoContainer.scrollTop = 0;
      if (videoContainer.scrollLeft) videoContainer.scrollLeft = 0;
    };
    pin();
    videoContainer.addEventListener('scroll', pin, { passive: true });
    return () => videoContainer.removeEventListener('scroll', pin);
  }, [videoContainer]);
  const noVideoRef = useRef<HTMLVideoElement>(null);
  const { isFullscreen, toggleFullscreen } = useVideoFullscreen(noVideoRef, fullscreenTargetRef, {
    // Unlike a slide, this container has no transformed ancestor — the
    // carousel's translateY is a *descendant* of it — so the simulated
    // fallback's `fixed inset-0` resolves against the viewport and lands
    // correctly. WebViews that fake the Fullscreen API get immersive mode too
    // rather than a dead button.
    allowSimulated: true,
  });
  const mini = useInAppVideoMini(containerRef, currentIndex, !(theme === 'immersive' && dedicatedShorts) && !scrollerHeader && !isFullscreen && !showComments, isMobile);

  /**
   * Phones: a wide video and the way the phone is held.
   *
   * Turning the phone sideways plays a wide video full screen, and turning it
   * back upright leaves again. Going full screen from the button turns the
   * picture sideways where the browser can (Android), so nobody has to unlock
   * rotation first. A tall video is left alone: sideways it would only shrink.
   */
  const fullscreenStateRef = useRef({ isFullscreen, toggleFullscreen, currentIndex });
  fullscreenStateRef.current = { isFullscreen, toggleFullscreen, currentIndex };
  const turnedIntoFullscreenRef = useRef(false);
  const currentVideoIsWide = useCallback(() => {
    const player = containerRef.current?.querySelector<HTMLVideoElement>(
      `[data-shorts-slide="${fullscreenStateRef.current.currentIndex}"] [data-shorts-picture] video`,
    );
    return !!player && player.videoWidth > player.videoHeight * 1.1;
  }, []);
  useEffect(() => {
    if (!isTouchPhone) return;
    const sideways = window.matchMedia('(orientation: landscape)');
    const onTurn = () => {
      const state = fullscreenStateRef.current;
      if (sideways.matches) {
        if (!state.isFullscreen && currentVideoIsWide()) {
          turnedIntoFullscreenRef.current = true;
          state.toggleFullscreen();
        }
      } else if (turnedIntoFullscreenRef.current) {
        turnedIntoFullscreenRef.current = false;
        if (state.isFullscreen) state.toggleFullscreen();
      }
    };
    sideways.addEventListener('change', onTurn);
    return () => sideways.removeEventListener('change', onTurn);
  }, [isTouchPhone, currentVideoIsWide]);
  useEffect(() => {
    if (!isTouchPhone) return;
    const orientation = window.screen?.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    if (!isFullscreen) {
      turnedIntoFullscreenRef.current = false;
      return;
    }
    // Only real fullscreen can hold the screen sideways; it is refused
    // everywhere else, and the picture then simply follows the phone.
    if (!document.fullscreenElement || !currentVideoIsWide()) return;
    void orientation?.lock?.('landscape').catch(() => {});
    return () => {
      try { orientation?.unlock?.(); } catch { /* Not locked. */ }
    };
  }, [isFullscreen, isTouchPhone, currentVideoIsWide]);
  // The whole viewer follows a drag-to-leave on phones: right from the left
  // edge, or down on the first short. The page underneath shows as it goes.
  const leaveX = useMotionValue(0);
  const leaveY = useMotionValue(0);
  const viewerY = useTransform([mini.y, leaveY], ([a, b]: number[]) => a + b);
  const leaveScale = useTransform([leaveX, leaveY], ([x, y]: number[]) =>
    1 - 0.08 * Math.min(1, Math.max(x / Math.max(1, window.innerWidth), y / Math.max(1, window.innerHeight))));
  const viewerScale = useTransform([mini.scale, leaveScale], ([a, b]: number[]) => a * b);
  const leaveRadius = useTransform([leaveX, leaveY], ([x, y]: number[]) => Math.min(28, (x + y) / 4));
  const leaving = useRef(false);
  const leaveViewer = useCallback((axis: 'x' | 'y') => {
    if (leaving.current) return;
    leaving.current = true;
    const value = axis === 'x' ? leaveX : leaveY;
    animate(value, axis === 'x' ? window.innerWidth : window.innerHeight, { ...DISMISS_OUT, onComplete: () => onClose() });
  }, [leaveX, leaveY, onClose]);
  /** A side hold (speed up / rewind) owns this finger, so the pager stays put. */
  const holdOwnsGesture = useRef(false);
  const handleHoldChange = useCallback((active: boolean) => {
    if (active) holdOwnsGesture.current = true;
  }, []);
  const feedPress = useRef<{ x: number; y: number; timer: number } | null>(null);
  const cancelFeedPress = useCallback(() => {
    if (feedPress.current) window.clearTimeout(feedPress.current.timer);
    feedPress.current = null;
  }, []);
  useEffect(() => {
    if (!onFeedMenu) return;
    window.addEventListener('blur', cancelFeedPress);
    return () => {
      window.removeEventListener('blur', cancelFeedPress);
      cancelFeedPress();
    };
  }, [currentIndex, onFeedMenu, menuOpen, showComments, isFullscreen, cancelFeedPress]);
  const minimizedRef = useRef(mini.minimized);
  minimizedRef.current = mini.minimized;

  /**
   * Radix portals every modal and drawer to <body>, which is *outside* the
   * fullscreened element — in the top layer nothing else on the page paints, so
   * a tip sheet opened from fullscreen would be perfectly invisible. Drop out
   * first and open it over the normal viewer.
   */
  const leaveFullscreenThen = useCallback((open: () => void) => {
    if (isFullscreen) toggleFullscreen();
    open();
  }, [isFullscreen, toggleFullscreen]);

  const navigate = useNavigate();
  const location = useLocation();

  // The viewer is portalled to document.body, so it does not unmount with the
  // page that opened it and no route change touches it. Anything that navigates
  // from inside — a commenter's name, a link card, an @mention, browser Back —
  // would otherwise leave it on screen and audible over the destination. The
  // comments sheet's own onClose only hides the sheet, not this.
  //
  // Skipped on the first render so opening the viewer does not immediately shut
  // it: the effect has to see the path actually change.
  const openedAt = useRef(location.pathname);
  useEffect(() => {
    if (location.pathname === openedAt.current) return;
    onClose();
  }, [location.pathname, onClose]);
  // Scroller phones keep the app's bottom bar under a Short wherever it was
  // opened, as on Home: the video line rests on the bar, and the player's
  // buttons are in the ⋯ menu.
  const overBar = theme === 'scroller' && isMobile && !scrollerHeader;
  // The bar's button for the page underneath changes no address, so the
  // viewer would stay up in front of it.
  useEffect(() => {
    if (!overBar) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest?.<HTMLAnchorElement>('[data-bottom-nav] a[href]');
      if (link && link.pathname === openedAt.current) onClose();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [overBar, onClose]);
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  // What one reaction from this viewer counts for — their badge multiplier.
  const voteWeight = useEngagementWeight();

  useImmersiveViewer(theme === 'immersive' && !scrollerHeader && !mini.minimized && !!shorts.length);
  const currentShort = shorts[currentIndex];
  const [queuedAction, queueAction] = useState<{ post: string | number; kind: 'boost' | 'delete' | 'report' } | null>(null);
  const openAfterOptions = (kind: 'boost' | 'delete' | 'report') => {
    if (!currentShort?.id) return;
    queueAction({ post: currentShort.id, kind });
    setShareSheetOpen(false);
  };
  useEffect(() => {
    if (!queuedAction) return;
    if (queuedAction.post !== currentShort?.id || menuOpen) {
      queueAction(null);
      return;
    }
    const timer = window.setTimeout(() => {
      queueAction(null);
      if (queuedAction.kind === 'delete') setShowDeleteModal(true);
      else if (queuedAction.kind === 'report') setShowReportModal(true);
      else setShowBoostModal(true);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [queuedAction, currentShort?.id, menuOpen]);
  // A stream that is live right now, mixed in among the shorts. It draws its
  // own chrome, and none of the post machinery below (votes, tips, comments,
  // views) applies to it, so those get no id while it is on screen.
  const isLiveSlide = !!currentShort?.live;
  const postId = isLiveSlide ? undefined : currentShort?.id;
  // A wide video held upright on the clean stage.
  const wideRatio = slideRatio && currentShort && slideRatio.id === currentShort.id && slideRatio.ratio > 1.1 ? slideRatio.ratio : 0;
  // Neighbours use their own dimensions during the drag. Only the controls
  // depend on the active slide reporting its ratio back to the viewer.
  const watchLayout = theme === 'immersive' && isMobile && !scrollerHeader && !dedicatedShorts
    && !isFullscreen && !showComments && !mini.minimized;
  const watch = watchLayout && !currentShort?.isShort && !isLiveSlide && !currentShort?.reelPost && !currentShort?.imageUrls?.length
    && slideRatio?.id === currentShort?.id && (slideRatio?.ratio ?? 0) > 1;
  const cleanWide = isMobile && phoneStage === 'clean' && wideRatio > 0 && !isLiveSlide && !currentShort?.imageUrls?.length && !isFullscreen;
  const downloadVideo = useVideoDownload();
  const downloadGate = useMatureGate(currentShort?.contentRating);
  const playableVideo = isVideoSlide(currentShort);
  /** Desktop puts the subtitles button in the top corner row, beside options. */
  const hasDesktopCaptions = !isMobile && playableVideo;
  const isOwnShort = !!walletAddress && currentShort?.creatorId?.toLowerCase() === walletAddress.toLowerCase();
  // Boost, as on the feed card: the owner boosts their own post, and anyone
  // holding Deep Current can gift one to somebody else's.
  const { data: superpowerStatus } = useSuperpowers(!!walletAddress);
  const canGiftBoost = !!superpowerStatus?.powers.some(
    p => p.key === 'deep_current' && p.unlocked && p.available,
  );
  const boostTokenId = parseInt(currentShort?.id ?? '', 10) || undefined;
  const canBoostCurrent = !!boostTokenId && !isLiveSlide;

  // Swiping to another creator picks up that creator's pinned rate, the same
  // way opening one of their videos does. Creators with none keep the global.
  useEffect(() => {
    setPlaybackRate(getPlaybackRateFor(currentShort?.creatorId));
  }, [currentShort?.creatorId]);
  const { blockAuthor } = useBlockAuthor();
  // Who reacted what is the author's to see — the ⓘ in the reaction tray only
  // exists on your own shorts (and the API refuses the list to anyone else).
  const canViewReactionInfo = isOwnShort && !!currentShort?.id;
  const showReactionInfo = () => {
    closeTrays.current();
    setReactionInfoOpen(true);
  };
  const [showTipModal, setShowTipModal] = useState(false);
  const { data: tipCount = 0 } = usePostTipCount(postId, currentShort?.totalTips);
  const shortPostId = currentShort?.id != null ? String(currentShort.id) : undefined;
  const sentGift = usePostGift(shortPostId);
  /** The biggest gift so far takes the diamond's place, as in the feed. */
  const postGift = biggerGift(usePostTopGift(postId), sentGift);

  // Share counter = reposts + link copies.
  //
  // shareDelta is the optimistic bump for a repost made here, cleared when the
  // short changes. Link copies instead carry a FLOOR and are combined with
  // max() rather than added: a delta would be added on top of the server total
  // again as soon as the count query refetched and already contained that same
  // copy, whereas a floor is absorbed the moment the server catches up.
  const { data: linkCopyCount = 0 } = usePostLinkCopyCount(postId);
  const linkCopyFloor = useLinkCopyFloor(postId);
  const trackLinkCopy = useTrackPostLinkCopy();
  const sheetOpen = menuOpen || shareToDmOpen || showReportModal || showDeleteModal || showBoostModal || showTipModal;
  const [shareDelta, setShareDelta] = useState(0);
  const displayShareCount =
    (currentShort?.repostCount ?? 0) +
    shareDelta +
    Math.max(linkCopyCount, linkCopyFloor);
  
  // View tracking for the current short
  const { onTimeUpdate: trackView } = useVideoViewTracking(postId);
  
  // Compute visible indices for the 3-video window, plus whichever slide the
  // pointer is still latched to.
  //
  // The browser only works out what is under the cursor when the cursor moves.
  // Advancing a short is a transform, so after a flick the pointer is visually
  // over the new slide while the browser still aims wheel events at the old
  // one — harmless while that slide is mounted (the event still bubbles to the
  // window handler), fatal the moment the render window drops it: the events
  // then go to a node that is no longer in the document and reach no listener
  // at all. That is the "scroll goes dead until I nudge the mouse" report — a
  // nudge is simply the fresh hit-test.
  //
  // So the last slide the pointer actually landed on stays mounted until the
  // pointer moves again and re-targets. One extra paused slide, and a gesture
  // never loses its target. Desktop only: `pointerPinnedIndex` is never set on
  // mobile, where touch re-targets every gesture anyway.
  //
  // The window also trails a page change. Mounting the new neighbour (and
  // dropping the old one) at the start of the slide put a whole player's
  // render inside the 350ms animation, which dropped its middle frames on
  // phones. The window now moves just after the slide lands; a drag that
  // starts before then brings the neighbour in at once.
  const [windowCentre, setWindowCentre] = useState(currentIndex);
  useEffect(() => {
    if (isTransitioning || windowCentre === currentIndex) return;
    const timer = setTimeout(() => setWindowCentre(currentIndex), 60);
    return () => clearTimeout(timer);
  }, [isTransitioning, currentIndex, windowCentre]);
  const visibleIndices = useMemo(() => {
    const trail = Math.abs(currentIndex - windowCentre);
    const centre = trail <= 1 ? windowCentre : currentIndex;
    // Several quick swipes in a row: the slides still on their way out stay
    // until the last one lands, or the frame would flash black behind it.
    const indices = trail > 1 && trail <= 3
      ? Array.from({ length: trail + 1 }, (_, i) => Math.min(currentIndex, windowCentre) + i)
      : [
        centre - 1, // Previous
        centre,     // Current
        centre + 1, // Next
      ];
    if (!indices.includes(currentIndex)) indices.push(currentIndex);
    if (pointerPinnedIndex !== null && !indices.includes(pointerPinnedIndex)) {
      indices.push(pointerPinnedIndex);
    }
    return indices.filter(i => i >= 0 && i < shorts.length).sort((a, b) => a - b);
  }, [windowCentre, currentIndex, shorts.length, pointerPinnedIndex]);
  
  // Navigate to creator profile
  const handleNavigateToProfile = useCallback(() => {
    const username = currentShort?.creatorUsername || currentShort?.username;
    if (username) {
      onClose();
      navigate(profilePath(username));
    }
  }, [currentShort?.creatorUsername, currentShort?.username, navigate, onClose]);
  
  const queryClient = useQueryClient();

  // Handle follow creator — optimistic: flips everywhere instantly, reverts on error
  const handleFollow = useCallback(() => {
    const creatorAddress = currentShort?.creatorId;
    if (!creatorAddress) {
      toast.error(_copy("copy.cf8b4e247840", { defaultValue: "Couldn't follow. Creator not found." }));
      return;
    }

    if (!isAuthenticated) {
      openLoginModal();
      return;
    }

    if (isCreatorFollowed(creatorAddress)) {
      return;
    }

    setFollowedCreators(prev => new Set(prev).add(creatorAddress));
    toggleFollowFor(queryClient, creatorAddress, false, {
      name: currentShort.displayName || currentShort.creatorUsername || currentShort.username,
      onError: (_error, info) => {
        setFollowedCreators(prev => {
          const next = new Set(prev);
          next.delete(creatorAddress);
          return next;
        });
        if (!info.handled) toast.error(_copy("copy.f5a7643bdaac", { defaultValue: "Couldn't follow user" }));
      },
    });
  }, [currentShort, isAuthenticated, openLoginModal, isCreatorFollowed, queryClient, _copy]);

  // Bookmark hook
  const { isBookmarked, isLoading: isBookmarkLoading, toggleBookmark } = useBookmarkPost(postId || '');
  const saveCount = usePostSaveCount(postId);
  
  // Sync voting state from short data when changing videos
  // Check vote cache first to preserve optimistic updates across scroll
  useEffect(() => {
    const cached = currentShort?.id ? getVoteCache(String(currentShort.id)) : null;
    if (cached) {
      setIsLiked(cached.isLiked);
      setIsDisliked(cached.isDisliked);
      setLocalLikeCount(cached.likeCount);
      setLocalDislikeCount(cached.dislikeCount);
      if (cached.myReaction !== undefined) setMyReaction(cached.myReaction);
      if (cached.reactionCounts) setLocalReactionCounts(cached.reactionCounts);
    } else {
      setIsLiked(currentShort?.isLiked ?? false);
      setIsDisliked(currentShort?.isDisliked ?? false);
      const likes = typeof currentShort?.likes === 'string'
        ? parseInt(currentShort.likes.replace(/[^0-9]/g, '')) || 0
        : (currentShort?.likes as unknown as number) || 0;
      const dislikes = (currentShort as { dislikes?: number })?.dislikes ?? 0;
      setLocalLikeCount(likes);
      setLocalDislikeCount(dislikes);
      setMyReaction(resolveMyReaction(currentShort as never));
      // Reconciled against the row's counts for the same reason as ActionBar:
      // a stored split that doesn't add up to the displayed counts is scaled
      // to fit rather than served raw.
      setLocalReactionCounts(reconcileReactionCounts(likes, dislikes, (currentShort as never as { reactionCounts?: ReactionCounts })?.reactionCounts));
    }
    closeTrays.current();
    if (!keepCommentsRef.current) setShowComments(false);
    setCommentsInitialTab(undefined);
    setIsDescriptionExpanded(false);
    setIsPaused(false);
    setShareDelta(0);
    setShareToDmOpen(false);
  }, [currentIndex, currentShort?.id, currentShort?.likes, currentShort?.isLiked, currentShort?.isDisliked]);
  
  // Check follow status from API when creator changes
  useEffect(() => {
    const creatorAddress = currentShort?.creatorId;
    if (!creatorAddress || !isAuthenticated || followedCreators.has(creatorAddress)) return;
    const cacheKey = creatorAddress.toLowerCase();
    const known = followAnswers.get(cacheKey);
    if (known !== undefined) {
      if (known) setFollowedCreators(prev => new Set(prev).add(creatorAddress));
      return;
    }

    setFollowCheckingCreators(prev => new Set(prev).add(creatorAddress));
    let cancelled = false;
    const done = () => setFollowCheckingCreators(prev => {
      if (!prev.has(creatorAddress)) return prev;
      const next = new Set(prev);
      next.delete(creatorAddress);
      return next;
    });
    checkIsFollowing(creatorAddress).then(result => {
      followAnswers.set(cacheKey, !!result);
      if (!cancelled && result) setFollowedCreators(prev => new Set(prev).add(creatorAddress));
    }).catch(() => {}).finally(() => { if (!cancelled) done(); });

    // Swiping on before the answer used to leave this creator marked as
    // checking for good: a "Loading…" box on every later visit.
    return () => { cancelled = true; done(); };
  }, [currentShort?.creatorId, isAuthenticated]);

  /**
   * Cast, switch or toggle off a reaction on the current short.
   *
   * Counts track POLARITY, so swapping like → love moves only
   * `reactionCounts` — see the same reasoning in ActionBar.handleReaction.
   *
   * The viewer's badge decides what their one reaction counts for, so the
   * optimistic move here is by that weight rather than by one.
   */
  const handleReaction = useCallback(async (reaction: PostReaction) => {
    const tokenId = String(currentShort?.id);

    if (!tokenId || tokenId === 'undefined') return;

    if (!isAuthenticated) {
      openLoginModal();
      return;
    }

    const previous = myReaction;
    const isRemovingVote = previous === reaction;
    const next: PostReaction | null = isRemovingVote ? null : reaction;

    const wasPositive = previous ? isPositiveReaction(previous) : false;
    const wasNegative = previous ? !wasPositive : false;
    const nextPositive = next ? isPositiveReaction(next) : false;
    const nextNegative = next ? !nextPositive : false;

    // One reaction. A like counts for the reactor's badge weight, the same
    // number the server moves it by.
    let likeDelta = 0;
    let dislikeDelta = 0;
    if (wasPositive && !nextPositive) likeDelta = -voteWeight;
    if (!wasPositive && nextPositive) likeDelta = voteWeight;
    // A dislike always shows as one, whatever badge cast it.
    if (wasNegative && !nextNegative) dislikeDelta = -1;
    if (!wasNegative && nextNegative) dislikeDelta = 1;

    const newLiked = nextPositive;
    const newDisliked = nextNegative;
    const newReactionCounts = applyReactionDelta(localReactionCounts, previous, next, voteWeight);

    closeTrays.current();
    if (!isRemovingVote) setJustVoted(nextPositive ? 'like' : 'dislike');

    // Apply optimistic UI
    setIsLiked(newLiked);
    setIsDisliked(newDisliked);
    setMyReaction(next);
    setLocalReactionCounts(newReactionCounts);
    const newCount = Math.max(0, localLikeCount + likeDelta);
    setLocalLikeCount(newCount);
    const settleVote = setVoteCache(tokenId, {
      isLiked: newLiked,
      isDisliked: newDisliked,
      myReaction: next,
      likeCount: newCount,
      dislikeCount: Math.max(0, localDislikeCount + dislikeDelta),
      reactionCounts: newReactionCounts,
    });
    setLocalDislikeCount(prev => Math.max(0, prev + dislikeDelta));

    const queues = voteQueuesRef.current;
    const queue = queues.get(tokenId) ?? { chain: Promise.resolve(), pending: 0, failures: 0 };
    queues.set(tokenId, queue);
    const send = async () => {
      try {
        const numericId = parseInt(tokenId, 10);
        if (reaction === 'like' || reaction === 'dislike') {
          await voteOnPost({ tokenId: numericId, voteType: reaction === 'like' ? 'for' : 'against' });
        } else {
          await reactToPost({ tokenId: numericId, reaction });
        }
        settleVote();
      } catch (error) {
        // Revert on error
        setIsLiked(isLiked);
        setIsDisliked(isDisliked);
        setMyReaction(previous);
        setLocalReactionCounts(localReactionCounts);
        setLocalLikeCount(prev => Math.max(0, prev - likeDelta));
        setLocalDislikeCount(prev => Math.max(0, prev - dislikeDelta));
        // Clear stale cache on error
        setVoteCache(tokenId, {
          isLiked,
          isDisliked,
          myReaction: previous,
          likeCount: Math.max(0, localLikeCount),
          dislikeCount: Math.max(0, localDislikeCount),
          reactionCounts: localReactionCounts,
        }, true);
        queue.failures += 1;
        toast.error(_copy("copy.520424cf959c", { defaultValue: "Couldn't react. Try again." }));
      }
    };
    // If a request ahead of this tap fails, its revert puts the heart back
    // and this tap is dropped with it.
    const failuresAtTap = queue.failures;
    const run = () => (queue.failures === failuresAtTap ? send() : undefined);
    const link = queue.pending === 0 ? Promise.resolve(run()) : queue.chain.then(run);
    queue.pending += 1;
    const tracked = link.finally(() => {
      queue.pending -= 1;
      if (queue.pending === 0) queues.delete(tokenId);
    });
    queue.chain = tracked.catch(() => undefined);
    await tracked;
  }, [currentShort?.id, isLiked, isDisliked, myReaction, localReactionCounts, isAuthenticated, localLikeCount, localDislikeCount, voteWeight, _copy]);

  /**
   * The thumb casts whichever reaction it is WEARING, so a short leading with
   * 🔥 reacts 🔥 on a tap; re-sending a reaction you hold toggles it off. With
   * no thumbs-down beside it, a 👎 you hold is worn here and a tap removes it.
   * Same contract as the feed card's bar — see ActionBar.handleVote.
   */
  const heartTap = useHeartTap(myReaction, isLiked, isDisliked);
  const handleVote = useCallback(() => {
    return handleReaction(heartTap ?? reactionForThumbTap(myReaction, localReactionCounts));
  }, [handleReaction, heartTap, myReaction, localReactionCounts]);

  /**
   * The tap ladder on the slide itself — double 👍, triple ❤️, hold for the
   * tray. This viewer renders no ActionBar, so the listener ActionBar owns
   * never runs here and these events would otherwise fall on the floor.
   *
   * Guarded the same way ActionBar guards its own: a gesture only ever adds, so
   * re-casting the reaction already held (which the server reads as "clear it")
   * is refused rather than silently removing a like.
   */
  const handleReactionRef = useRef(handleReaction);
  useEffect(() => { handleReactionRef.current = handleReaction; }, [handleReaction]);
  useEffect(() => {
    const id = currentShort?.id != null ? String(currentShort.id) : '';
    if (!id) return;

    const onTapReaction = (e: Event) => {
      const detail = (e as CustomEvent<DoubleTapLikeEventDetail>).detail;
      if (!detail || String(detail.postId) !== id) return;
      const reaction = detail.reaction ?? 'like';
      if (myReaction === reaction) return;
      if (reaction === 'like' && isLiked) return;
      if (detail.preferred && isLiked) return;
      // Past the guards, so the slide's burst may draw. Same reason as
      // ActionBar: the burst listens to the cast, never the gesture, so a
      // refused tap on something already liked stays silent.
      emitTapReactionCast({ ...detail, reaction });
      handleReactionRef.current(reaction);
    };
    const onOpenReactions = (e: Event) => {
      const detail = (e as CustomEvent<OpenReactionsEventDetail>).detail;
      if (!detail || String(detail.postId) !== id) return;
      openLikeTray.current();
    };

    window.addEventListener(DOUBLE_TAP_LIKE_EVENT, onTapReaction as EventListener);
    window.addEventListener(OPEN_REACTIONS_EVENT, onOpenReactions as EventListener);
    return () => {
      window.removeEventListener(DOUBLE_TAP_LIKE_EVENT, onTapReaction as EventListener);
      window.removeEventListener(OPEN_REACTIONS_EVENT, onOpenReactions as EventListener);
    };
  }, [currentShort?.id, myReaction, isLiked]);

  // Hold the thumb to open its reaction tray — every reaction, 👎 last (see
  // ActionBar for the same tray).
  // `hover: false` here alone: the shorts chrome auto-hides, and a resting
  // cursor popping a tray open over the video is not what a viewer asked for.
  const likeTray = useReactionTray(true, { hover: false });

  useEffect(() => {
    closeTrays.current = () => { likeTray.close(); };
    openLikeTray.current = likeTray.openNow;
  }, [likeTray.close, likeTray.openNow]);

  /**
   * One glyph on the thumb: your own reaction (a 👎 included — there is no
   * thumbs-down beside it), else the post's most-used positive one.
   */
  const leadReaction = heartTap ?? resolveThumbReaction(localReactionCounts, myReaction);
  const thumbCount = resolveThumbCount(localLikeCount, localDislikeCount, leadReaction);
  /** A 👍 or 👎 stays the plain thumb icon; your own fills and nods. */
  const thumbDown = leadReaction === 'dislike';
  const thumbMine = thumbDown ? myReaction === 'dislike' : isLiked;

  const goToNext = useCallback(() => {
    if (minimizedRef.current || (isMobile && showComments) || !(currentIndex < shorts.length - 1)) return false;
    transitioningRef.current = true;
    setIsTransitioning(true);
    const index = currentIndex + 1;
    setSelection({ id: shorts[index].id, index });
    return true;
  }, [currentIndex, shorts, isMobile, showComments]);

  const continueLoading = useShortsPagination(currentIndex, shorts.length, hasMore, isLoadingMore, onLoadMore);

  const goToPrev = useCallback(() => {
    if (minimizedRef.current || (isMobile && showComments) || !(currentIndex > 0)) return false;
    transitioningRef.current = true;
    setIsTransitioning(true);
    const index = currentIndex - 1;
    setSelection({ id: shorts[index].id, index });
    return true;
  }, [currentIndex, shorts, isMobile, showComments]);

  // Keep the wheel effect mounted once (below) while always calling the latest
  // navigation handlers. Re-subscribing whenever goToNext/goToPrev changed
  // identity (they depend on isTransitioning) would tear the listener down and
  // back up in the middle of a swipe.
  const goToNextRef = useRef(goToNext);
  const goToPrevRef = useRef(goToPrev);
  goToNextRef.current = goToNext;
  goToPrevRef.current = goToPrev;
  // Stable, so the memoised slides don't re-render for it. Not while a sheet
  // or the menu is open over the video: moving on under it would lose the place.
  const shortEndedBlockedRef = useRef(false);
  shortEndedBlockedRef.current = menuOpen || showComments;
  // Typing a comment or reading the thread beside the video (the desktop
  // panel is always open, so `showComments` never covers it): the post plays
  // again instead of paging on, and the next end checks again, so the viewer
  // carries on by itself once they are done.
  const engagementRef = useRef<ShortsEngagement | null>(null);
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const watch = watchShortsEngagement(root);
    engagementRef.current = watch;
    return () => { watch.dispose(); engagementRef.current = null; };
  }, []);
  // When the current slide came on screen. An 'ended' right after opening is
  // not the person's video finishing: the element handed over from the feed
  // can report the end of what it played there (or of a swapped-out source)
  // while the opened video is still loading, and paging on from that threw
  // people straight past the video they had just pressed play on.
  const slideShownAtRef = useRef(Date.now());
  useEffect(() => { slideShownAtRef.current = Date.now(); }, [currentIndex]);
  const handleShortEnded = useCallback(() => {
    if (shortEndedBlockedRef.current || getVideoPreferences().isLooping) return;
    const player = containerRef.current?.querySelector<HTMLVideoElement>(`[data-shorts-slide="${currentIndexRef.current}"] video`);
    const playedThrough = !!player && player.ended && player.currentTime > 0.5
      && (!Number.isFinite(player.duration) || player.currentTime >= player.duration - 0.75);
    if (!playedThrough || Date.now() - slideShownAtRef.current < 1500) return;
    // A finger already moving the slide decides where it goes: paging on
    // underneath it would turn one swipe into two. Nor under an open sheet:
    // a tip would change hands to whoever posted the next one.
    if (engagementRef.current?.isEngaged() || dragOffset.get() !== 0 || isAnyOverlayOpen()) {
      if (player) {
        player.currentTime = 0;
        player.play().catch(() => {});
      }
      return;
    }
    goToNextRef.current();
  }, [dragOffset]);
  // Where the wheel can go right now, so a push past either end rubber bands.
  const wheelNavRef = useRef({ index: currentIndex, count: shorts.length });
  wheelNavRef.current = { index: currentIndex, count: shorts.length };
  const videoContainerRef = useRef(videoContainer);
  videoContainerRef.current = videoContainer;
  // Turn the page. The page and the push that turned it start in the same
  // tick on the same curve, so their sum never moves back. Started apart, the
  // push ran home while the page was still being drawn: the short slipped
  // back, then moved again.
  const release = useRef<{ velocity?: number } | null>(null);
  useLayoutEffect(() => {
    const curve = isMobile ? pageTransitionRef.current : PAGE_SPRING;
    if (page.get() !== currentIndex) animate(page, currentIndex, curve);
    if (release.current) animate(dragOffset, 0, { ...curve, ...release.current });
    release.current = null;
  }, [currentIndex, isMobile, page, dragOffset]);

  // Handle mouse wheel / trackpad scrolling.
  //
  // A trackpad fires a long *burst* of wheel events per physical swipe — a
  // captured flick ran 31 events over 983ms — so guarding only on
  // `isTransitioning` let one swipe advance several videos. `createWheelPager`
  // turns it into a drag: the short follows the fingers, a push that stops
  // short springs back (the 160ms quiet timer below, the only timer, where
  // being late is harmless), and a swipe pages once while its inertia tail is
  // ignored. Its timing is read off the events: overlapping swipes leave no
  // silence to wait for.
  //
  // Bound to `window`, NOT to the viewer element. Advancing a slide unmounts the
  // node the browser latched this wheel gesture to (the render window drops the
  // outgoing short), and Chrome then re-targets the rest of the gesture at the
  // nearest scrollable ancestor — the document. A listener on the viewer never
  // sees those events, so the page scrolled behind the overlay and only a mouse
  // move (which forces a fresh hit-test) restored control. From `window` the
  // handler catches the gesture wherever it is dispatched.
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (minimizedRef.current || menuOpen) return;
      // Regions that own their own scrolling (the desktop comments panel) opt
      // out by attribute. This has to be a target test rather than the
      // `stopPropagation` it replaces: a window-level capture listener runs
      // before any handler inside the panel could stop it.
      if ((e.target as HTMLElement | null)?.closest?.('[data-shorts-scrollable], [data-vaul-drawer], [role="dialog"], [role="menu"]')) return;

      if ((e.target as HTMLElement | null)?.closest?.('[data-shorts-photos]') && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      e.stopPropagation();

      // The event's own target is the browser's answer to "which node is this
      // gesture latched to", and it only changes when the pointer moves. If
      // that is a slide, hold it mounted past the 3-slide window: dropping it
      // is what kills the gesture (see visibleIndices). Anything else — the
      // backdrop, the nav column, the action bar — is mounted for the life of
      // the viewer anyway, so nothing needs pinning.
      const latched = (e.target as HTMLElement | null)?.closest?.('[data-shorts-slide]');
      const latchedIndex = latched ? Number(latched.getAttribute('data-shorts-slide')) : null;
      setPointerPinnedIndex(Number.isInteger(latchedIndex) ? latchedIndex : null);

      // `e.timeStamp`, not `performance.now()`: it is when the event was
      // created, so a janked main thread delivering a batch late still reports
      // the real spacing between swipes.
      const { index, count } = wheelNavRef.current;
      const frameHeight = videoContainerRef.current?.clientHeight || window.innerHeight;
      const { offset, step } = wheelPagerRef.current!.read({
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        wheelDeltaY: (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY,
        timeStamp: e.timeStamp,
      }, frameHeight, index < count - 1, index > 0);
      if (step) {
        // The short is already part way there under the fingers; the page
        // change and this offset settle on the same spring from where it is.
        // It keeps the push's speed, but only as much as the rest of the page
        // can absorb: a hard flick used to throw it past the short and back.
        const pushed = dragOffset.getVelocity();
        const room = (frameHeight - Math.abs(dragOffset.get())) * 12;
        dragOffset.stop();
        release.current = { velocity: Math.max(-room, Math.min(room, pushed)) };
        if (!(step === 'next' ? goToNextRef : goToPrevRef).current()) {
          release.current = null;
          animate(dragOffset, 0, SNAP_BACK_SPRING);
        }
      } else if (offset !== null) {
        dragOffset.stop();
        dragOffset.set(offset);
      }
      if (settleTimer) clearTimeout(settleTimer);
      const settle = (due: number) => {
        // A busy page runs this late with the rest of the push still waiting
        // behind it. Let those events in first, or the short jerks back
        // under fingers that never stopped.
        if (performance.now() - due > 40) {
          settleTimer = setTimeout(settle, 60, performance.now() + 60);
          return;
        }
        settleTimer = undefined;
        if (wheelPagerRef.current!.settle()) animate(dragOffset, 0, SNAP_BACK_SPRING);
      };
      settleTimer = setTimeout(settle, 160, performance.now() + 160);
    };

    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    window.addEventListener('wheel', handleWheel, { passive: false, capture: true });
    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      window.removeEventListener('wheel', handleWheel, { capture: true });
    };
  }, [dragOffset, menuOpen]);

  // Handle keyboard navigation
  useEffect(() => {
    if (mini.minimized) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (menuOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (scrollerHeader && e.key === ' ' && (e.target as HTMLElement)?.closest?.('button, a')) return;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
      // A held arrow pages at the transition's pace instead of queueing a
      // step behind every auto-repeat.
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' || e.key === 'PageUp') && e.repeat && transitioningRef.current) {
        e.preventDefault();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'j') { e.preventDefault(); goToNext(); }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'k') { e.preventDefault(); goToPrev(); }
      else if (e.key === 'Escape') {
        // A sheet or dialog open over the viewer (options, share, report)
        // closes on its own; Esc must not also close the player under it.
        if (shareSheetOpen || sharePanelOpen || document.querySelector('[data-vaul-drawer][data-state="open"], [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
        // Esc steps back one level, it does not close everything: from
        // fullscreen it returns to the windowed viewer. Browsers normally
        // swallow the key themselves to exit native fullscreen, so in practice
        // this branch covers the simulated path and the race where both fire.
        if (showComments) setShowComments(false);
        else if (isFullscreen) toggleFullscreen();
        else onClose();
      }
      else if (e.key === 'f') toggleFullscreen();
      else if (e.key === 'm' || e.key === 'M') toggleMute();
      else if (e.key === ' ') {
        e.preventDefault();
        togglePlayPause();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToNext, goToPrev, onClose, isFullscreen, toggleFullscreen, showComments, toggleMute, mini.minimized, shareSheetOpen, sharePanelOpen, menuOpen, scrollerHeader]);

  // Back steps out one level, like Escape. Not where the viewer IS the page
  // (Scroller Home, the Shorts feed): there Back leaves it as usual.
  useBackCloses(!scrollerHeader && !onBrowse && !mini.minimized, () => {
    if (showComments) setShowComments(false);
    else if (isFullscreen) toggleFullscreen();
    else return onClose();
    return 'stays';
  });

  /**
   * The short a drag is heading for, already playing (silently) while it
   * slides in. Waiting for the finger to lift held it on a still frame for the
   * whole drag plus the start of playback; started here it is moving the
   * moment it shows. Driven on the element itself, not through state, so the
   * drag's frames re-render nothing.
   */
  const peekRef = useRef<{ index: number; el: HTMLVideoElement; rewind: boolean } | null>(null);
  const stopPeek = useCallback(() => {
    const peek = peekRef.current;
    peekRef.current = null;
    if (!peek) return;
    delete peek.el.dataset.shortsPeek;
    peek.el.pause();
    // The next short starts from the top when it is reached for real; one
    // swiped back to keeps the spot it was left at.
    if (peek.rewind) { try { peek.el.currentTime = 0; } catch { /* not seekable yet */ } }
  }, []);
  const startPeek = useCallback((index: number) => {
    if (peekRef.current?.index === index) return;
    stopPeek();
    const short = shorts[index];
    if (!short || short.live || short.reelPost || short.imageUrls?.length) return;
    const el = document.querySelector<HTMLVideoElement>(`[data-shorts-slide="${index}"] video`);
    if (!el || !el.paused) return;
    peekRef.current = { index, el, rewind: index > currentIndex };
    el.dataset.shortsPeek = '1';
    el.muted = true;
    el.play().catch(() => {});
  }, [shorts, currentIndex, stopPeek]);
  /** Hand the peeking short its sound as it becomes the one being watched. */
  const promotePeek = useCallback((index: number) => {
    const peek = peekRef.current;
    if (!peek || peek.index !== index) { stopPeek(); return; }
    peekRef.current = null;
    const el = peek.el;
    // VideoSlide clears this as the short becomes active; until then it keeps
    // the hand-over from pausing the short it is handing over.
    el.dataset.shortsPeek = 'promoted';
    // Inside the finger-up handler, so Safari lets the sound come on.
    el.muted = isMuted;
    // Never left playing if the page change somehow did not happen.
    setTimeout(() => {
      if (el.dataset.shortsPeek !== 'promoted') return;
      delete el.dataset.shortsPeek;
      el.pause();
    }, 1500);
  }, [isMuted, stopPeek]);
  useEffect(() => stopPeek, [stopPeek]);

  // Handle drag for visual feedback during swipe
  const isRestoreDrag = useCallback((info: PanInfo) => {
    const frame = videoContainer?.getBoundingClientRect();
    if (!isMobile || !overlaysHidden || showComments || !frame) return false;
    const startY = info.point.y - window.scrollY - info.offset.y - frame.top;
    return startY > frame.height * RESTORE_ZONE_TOP &&
      startY < frame.height * RESTORE_ZONE_BOTTOM &&
      info.offset.y < -16 && Math.abs(info.offset.y) > Math.abs(info.offset.x);
  }, [isMobile, overlaysHidden, autoHidden, showComments, videoContainer]);

  /** Phones: a drag down on the first short leaves, instead of paging back to nothing. */
  const dragLeaves = useCallback((info: PanInfo) =>
    !scrollerHeader && isMobile && currentIndex === 0 && info.offset.y > 0 && Math.abs(info.offset.y) > Math.abs(info.offset.x),
  [scrollerHeader, isMobile, currentIndex]);

  const handleDrag = useCallback((_: any, info: PanInfo) => {
    if (holdOwnsGesture.current) { stopPeek(); setDragOffset(0); return; }
    if (mini.drag(info)) { stopPeek(); setDragOffset(0); return; }
    if (dragLeaves(info)) {
      stopPeek();
      setDragOffset(0);
      leaveY.set(info.offset.y);
      return;
    }
    leaveY.set(0);
    const vertical = Math.abs(info.offset.y) >= Math.abs(info.offset.x);
    setDragOffset(vertical ? info.offset.y : 0);
    if (vertical && info.offset.y < -PEEK_START_PX && currentIndex < shorts.length - 1) startPeek(currentIndex + 1);
    else if (vertical && info.offset.y > PEEK_START_PX && currentIndex > 0) startPeek(currentIndex - 1);
    else stopPeek();
  }, [setDragOffset, mini.drag, dragLeaves, leaveY, currentIndex, shorts.length, startPeek, stopPeek]);

  const endDrag = useCallback((_: any, info: PanInfo) => {
    // Pick the release curve before anything animates: a page change carries
    // the flick across the rest of the page, a return carries it back to rest.
    if (isMobile) {
      const height = videoContainer?.getBoundingClientRect().height || window.innerHeight;
      const dy = info.offset.y;
      const vy = info.velocity.y;
      const vertical = Math.abs(dy) >= Math.abs(info.offset.x);
      const step = swipeStep(dy, vy);
      const target = currentIndex + step;
      const pages = vertical && step !== 0 && target >= 0 && target < shorts.length;
      pageTransitionRef.current = pages
        ? releaseTransition(Math.abs(vy), height - Math.abs(dy))
        : releaseTransition(dy > 0 ? -vy : vy, Math.abs(dy));
    }
    // Whatever this drag turns out to be, a peek it started either becomes the
    // short being watched below or stops here.
    const pagesTo = (step: 1 | -1) => {
      const target = currentIndex + step;
      const pages = !minimizedRef.current && !(isMobile && showComments) &&
        target >= 0 && target < shorts.length;
        if (pages) {
          // A quick flick can clear the velocity threshold before the first preview.
          startPeek(target);
          promotePeek(target);
        } else stopPeek();
    };
    if (_.type !== 'pointercancel' && _.type !== 'touchcancel' && !holdOwnsGesture.current &&
        Math.abs(info.offset.y) >= Math.abs(info.offset.x) && !(leaveY.get() > 0 || dragLeaves(info))) {
      const step = swipeStep(info.offset.y, info.velocity.y);
      if (step === 1) pagesTo(1);
      else if (currentIndex === 0 && onPullRefresh && info.offset.y > 90) { stopPeek(); onPullRefresh(); }
      else if (step === -1) pagesTo(-1);
      else stopPeek();
    } else stopPeek();
    if (holdOwnsGesture.current) { mini.cancel(); return false; }
    if (_.type === 'pointercancel' || _.type === 'touchcancel') {
      mini.cancel();
      animate(leaveY, 0, DISMISS_SPRING);
      return false;
    }
    if (mini.finish(info)) return false;
    if (leaveY.get() > 0 || dragLeaves(info)) {
      if (dragLeaves(info) && commitsDismiss(info.offset.y, info.velocity.y, window.innerHeight)) leaveViewer('y');
      else animate(leaveY, 0, DISMISS_SPRING);
      return false;
    }

    // Restoring the caption must not consume a valid navigation flick.
    if (isRestoreDrag(info)) {
      if (info.offset.y < -40) {
        setOverlaysHidden(false);
        setAutoHidden(false);
      }
    }
    
    if (Math.abs(info.offset.x) > Math.abs(info.offset.y)) return false;
    // The peek above reads the same rule.
    const step = swipeStep(info.offset.y, info.velocity.y);
    release.current = {};
    if (step === 1 ? goToNext() : step === -1 && goToPrev()) return true;
    release.current = null;
    return false;
  }, [goToNext, goToPrev, isRestoreDrag, mini.finish, mini.cancel, dragLeaves, leaveY, leaveViewer, currentIndex, isMobile, showComments, shorts.length, startPeek, promotePeek, stopPeek, onPullRefresh, videoContainer]);
  // A turned page takes the offset with it; everything else gives it back.
  const handleDragEnd = useCallback((event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!endDrag(event, info)) resetDragOffset();
  }, [endDrag, resetDragOffset]);

  // Toggle play/pause - only shows indicator on explicit tap
  /**
   * Whether the last `togglePlayPause` actually flipped anything. Both early
   * returns below leave the video exactly as it was, and `undoPlayPause` must
   * not "reverse" a toggle that never happened — that would pause a playing
   * short on the second tap of a double tap.
   */
  const lastToggleTookEffect = useRef(false);

  const togglePlayPause = useCallback(() => {
    // The auto-clear takes no restore band and swallows no tap: it was never
    // asked for, so undoing it should not cost the viewer the play/pause they
    // meant. The timer re-arms off the state change and clears it again.
    setAutoHidden(false);
    // Don't show indicator during transitions
    if (isTransitioning) {
      lastToggleTookEffect.current = false;
      return;
    }

    lastToggleTookEffect.current = true;
    setIsPaused(prev => {
      const newPaused = !prev;
      setShowPlayIndicator(newPaused ? 'pause' : 'play');
      setTimeout(() => setShowPlayIndicator(null), 500);
      return newPaused;
    });
  }, [isTransitioning]);

  /**
   * Put back a play/pause whose tap turned out to be half of a double tap.
   *
   * Silent on purpose: the first tap already flashed an indicator, and showing
   * a second one on the way back would leave a pause→play flicker under the
   * heart. The gesture should read as "liked", not "paused, resumed, liked".
   */
  const undoPlayPause = useCallback(() => {
    if (!lastToggleTookEffect.current) return;
    lastToggleTookEffect.current = false;
    setIsPaused(prev => !prev);
    setShowPlayIndicator(null);
  }, []);

  /**
   * Hold the OS media session while a short is actually audible.
   *
   * Unlike the feed, the viewer opens unmuted — but the mute button is right
   * there, and a muted short claiming the session would mean the headphone
   * pause button stops a silent video instead of whatever the viewer is
   * really listening to. Same `!isMuted` test the feed cards apply.
   *
   * previous/next are wired to the swipe navigation rather than to seeking:
   * a short is a few seconds long, so skipping between them is what the
   * transport buttons are actually good for here.
   */
  useEffect(() => {
    if (!currentShort || isPaused || isMuted) {
      releaseMediaSession(instanceId);
      return;
    }
    claimMediaSession(
      instanceId,
      {
        title: currentShort.title?.trim() || currentShort.description?.split(String.fromCharCode(10))[0] || _copy("copy.ed4fa5bea3cd", { defaultValue: "Riftn short" }),
        artist: currentShort.displayName || currentShort.creatorUsername || currentShort.username,
        artwork: currentShort.thumbnail || null,
      },
      {
        play: togglePlayPause,
        pause: togglePlayPause,
        previoustrack: () => goToPrevRef.current(),
        nexttrack: () => goToNextRef.current(),
      },
    );
    setMediaSessionPlaying(instanceId, true);
  }, [currentShort, isPaused, isMuted, instanceId, togglePlayPause, goToPrevRef, goToNextRef, _copy]);

  // Closing the viewer must not leave the OS holding a session for a player
  // that is no longer on the page.
  useEffect(() => () => releaseMediaSession(instanceId), [instanceId]);

  /**
   * Swipe back: a drag that starts at the left edge and runs right closes the
   * viewer, back to the tab it was opened from. The viewer follows the finger,
   * so it can be dragged part way and let go to spring back. The shell's own swipe-back
   * (useSwipeBack) is told to ignore the viewer, because it clicks the last
   * visible back control and this one fades out with the chrome, which would
   * leave it pressing the page's back button underneath instead.
   *
   * Only sideways travel counts, so the vertical flick between shorts and the
   * tap ladder on the video are untouched: both give up on a horizontal move.
   */
  const anyOverlayOpen = useAnyOverlayOpen();
  const edgeSwipe = useRef<{ id: number; x: number; y: number; at: number; claimed: boolean; lastX: number; lastAt: number; velocity: number } | null>(null);
  const swipeDirection = typeof document !== 'undefined' && document.documentElement.dir === 'rtl' ? -1 : 1;

  // Prevent touch events from bubbling to parent page
  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    edgeSwipe.current = null;
    if (scrollerHeader || !isMobile || showComments || anyOverlayOpen || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const edge = swipeDirection < 0 ? window.innerWidth - touch.clientX : touch.clientX;
    if (edge < 0 || edge > EDGE_SWIPE_ZONE_PX) return;
    // The scrubber starts inside the edge zone: a drag that begins on it seeks.
    if ((e.target as Element | null)?.closest?.("[data-shorts-scrubber],[data-no-swipe]")) return;
    const now = performance.now();
    edgeSwipe.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: now, claimed: false, lastX: touch.clientX, lastAt: now, velocity: 0 };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    const origin = edgeSwipe.current;
    if (!origin) return;
    const touch = Array.from(e.touches).find(t => t.identifier === origin.id);
    if (e.touches.length !== 1 || !touch) {
      edgeSwipe.current = null;
      if (origin.claimed) animate(leaveX, 0, DISMISS_SPRING);
      return;
    }
    const dx = (touch.clientX - origin.x) * swipeDirection;
    const dy = touch.clientY - origin.y;
    if (!origin.claimed) {
      // Vertical first: the pager keeps the flick, and the edge gives up.
      if (Math.abs(dy) > EDGE_SWIPE_CLAIM_PX && Math.abs(dy) > dx) { edgeSwipe.current = null; return; }
      if (dx < EDGE_SWIPE_CLAIM_PX) return;
      origin.claimed = true;
      resetDragOffset();
    }
    const now = performance.now();
    if (now > origin.lastAt) {
      origin.velocity = ((touch.clientX - origin.lastX) * swipeDirection) / (now - origin.lastAt) * 1000;
      origin.lastX = touch.clientX;
      origin.lastAt = now;
    }
    leaveX.set(Math.max(0, dx - EDGE_SWIPE_CLAIM_PX) * swipeDirection);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    const origin = edgeSwipe.current;
    edgeSwipe.current = null;
    if (!origin?.claimed) return;
    const travelled = Math.abs(leaveX.get());
    if (e.type !== 'touchcancel' && commitsDismiss(travelled, origin.velocity, window.innerWidth)) leaveViewer('x');
    else animate(leaveX, 0, DISMISS_SPRING);
  };

  // Overlay hide/show gesture handlers - integrated with drag system
  const handleOverlayGestureTouchStart = useCallback((e: React.TouchEvent) => {
    overlaySwipeStartY.current = null;
    overlaySwipeStartX.current = null;
    if (!isMobile || (e.target as HTMLElement)?.closest?.('[data-shorts-scrollable]')) return;
    const touch = e.touches[0];
    if (!touch) return;
    
    // These handlers are on the caption/action stack itself: all of that
    // stack must accept the gesture, including captions above the bottom 20%.
    overlaySwipeStartY.current = touch.clientY;
    overlaySwipeStartX.current = touch.clientX;
  }, [isMobile]);

  const handleOverlayGestureTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!isMobile) return;
    
    const touch = e.changedTouches[0];
    
    // Need start position to determine gesture
    if (overlaySwipeStartY.current === null || overlaySwipeStartX.current === null) {
      return;
    }
    
    const deltaY = touch.clientY - overlaySwipeStartY.current;
    const deltaX = Math.abs(touch.clientX - overlaySwipeStartX.current);
    const isVerticalSwipe = Math.abs(deltaY) > 40 && Math.abs(deltaY) > deltaX;

    if (!overlaysHidden && isVerticalSwipe) {
      const frame = e.currentTarget.getBoundingClientRect();
      const inHideZone = overlaySwipeStartY.current >= frame.top + frame.height * 0.2;
      if (deltaY > 40 && inHideZone) setOverlaysHidden(true);
      else if (deltaY < -40) goToNext();
      else if (deltaY > 40) goToPrev();
    }

    overlaySwipeStartY.current = null;
    overlaySwipeStartX.current = null;
  }, [isMobile, overlaysHidden, goToNext, goToPrev]);

  /**
   * A tap on the video itself (buttons, caption and avatar take their own).
   *
   * The centre of the frame, a third of its width and a third of its height,
   * plays and pauses. Anywhere else clears every button off the video for an
   * immersive view, and the next tap there brings them all back.
   */
  // A tap that would pause, or hide or show the buttons, waits a moment: a
  // second tap inside it is a like, and neither the short nor the buttons
  // should move for a like. Resuming stays instant.
  const pendingPause = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (pendingPause.current) clearTimeout(pendingPause.current);
  }, []);
  const handleVideoTap = useCallback((event?: React.PointerEvent) => {
    const frame = videoContainer?.getBoundingClientRect();
    const x = event && frame?.width ? (event.clientX - frame.left) / frame.width : 0.5;
    const y = event && frame?.height ? (event.clientY - frame.top) / frame.height : 0.5;
    const inPauseZone =
      x >= PAUSE_ZONE_START && x <= PAUSE_ZONE_END &&
      y >= PAUSE_ZONE_START && y <= PAUSE_ZONE_END;
    if (inPauseZone) {
      lastVideoTap.current = { kind: 'pause' };
      if (pendingPause.current) clearTimeout(pendingPause.current);
      pendingPause.current = null;
      if (isPaused) {
        togglePlayPause();
        return;
      }
      pendingPause.current = setTimeout(() => {
        pendingPause.current = null;
        togglePlayPause();
      }, PAUSE_TAP_DELAY_MS);
      return;
    }
    lastVideoTap.current = { kind: 'chrome', overlaysHidden, autoHidden };
    const hide = !(overlaysHidden || autoHidden);
    if (pendingPause.current) clearTimeout(pendingPause.current);
    pendingPause.current = setTimeout(() => {
      pendingPause.current = null;
      setOverlaysHidden(hide);
      setAutoHidden(false);
      if (hide) setIsDescriptionExpanded(false);
    }, PAUSE_TAP_DELAY_MS);
  }, [videoContainer, overlaysHidden, autoHidden, togglePlayPause, isPaused]);

  /** The second tap of a double tap turned the first into a like: undo it. */
  const undoVideoTap = useCallback(() => {
    const last = lastVideoTap.current;
    lastVideoTap.current = null;
    if (!last) return;
    if (pendingPause.current) {
      // Nothing had happened yet: drop it, nothing to put back.
      clearTimeout(pendingPause.current);
      pendingPause.current = null;
      return;
    }
    if (last.kind === 'pause') {
      undoPlayPause();
      return;
    }
    setOverlaysHidden(last.overlaysHidden);
    setAutoHidden(last.autoHidden);
  }, [undoPlayPause]);

  /**
   * Clear the chrome once the short has played untouched for AUTO_HIDE_MS.
   *
   * Every condition below is a reason the viewer is *reading* rather than
   * watching, and each both blocks the timer and restarts it when it lifts:
   * paused, description open, seeking, a sheet or modal up, or the chrome
   * already cleared by the swipe. Desktop is excluded because its chrome sits
   * beside the video rather than over it.
   */
  useEffect(() => {
    if (
      immersiveReel || scrollerHeader || overBar || !isMobile ||
      isPaused ||
      autoHidden ||
      overlaysHidden ||
      isTransitioning ||
      isTimelineSeeking ||
      isDescriptionExpanded ||
      showComments ||
      shareSheetOpen ||
      sharePanelOpen ||
      shareToDmOpen ||
      showReportModal ||
      showDeleteModal
    ) {
      return;
    }
    const timer = setTimeout(() => setAutoHidden(true), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [
    immersiveReel, scrollerHeader, overBar, isMobile, isPaused, autoHidden, overlaysHidden, isTransitioning,
    isTimelineSeeking, isDescriptionExpanded, showComments, shareSheetOpen, shareToDmOpen,
    showReportModal, showDeleteModal,
  ]);

  /**
   * Desktop equivalent, driven by the pointer instead of a play timer.
   *
   * Mouse still for DESKTOP_AUTO_HIDE_MS, or off the frame entirely, and the
   * chrome clears. Any movement brings it back. Held open while scrubbing, so
   * the timeline doesn't vanish out from under the drag.
   */
  const desktopHideTimer = useRef<ReturnType<typeof setTimeout>>();
  const seekingRef = useRef(isTimelineSeeking);
  seekingRef.current = isTimelineSeeking;

  const scheduleDesktopHide = useCallback(() => {
    if (desktopHideTimer.current) clearTimeout(desktopHideTimer.current);
    if (immersiveReel && !isFullscreen) return;
    desktopHideTimer.current = setTimeout(() => {
      if (seekingRef.current) return;
      setAutoHidden(true);
    }, DESKTOP_AUTO_HIDE_MS);
  }, [immersiveReel, isFullscreen]);

  // Read through a ref so the handler keeps one identity for the life of the
  // viewer instead of a new one per slide.
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  const currentId = shorts[currentIndex]?.id;
  useEffect(() => { if (currentId !== undefined) onCurrent?.(currentId); }, [currentId, onCurrent]);

  // `setAutoHidden(false)` on an already-false state is a no-op in React, so
  // this stays cheap even at mousemove rate — and so is re-pinning the index
  // that is already pinned.
  const handleDesktopPointerMove = useCallback(() => {
    setAutoHidden(false);
    // A move is the browser's own hit-test: whatever the wheel was aimed at
    // before, it is aimed at this slide now, so this is the one that has to
    // stay mounted (and the previous pin is free to go).
    setPointerPinnedIndex(currentIndexRef.current);
    scheduleDesktopHide();
  }, [scheduleDesktopHide]);

  const handleDesktopPointerLeave = useCallback(() => {
    // Off the frame, the wheel is aimed at something outside the carousel —
    // nothing left to hold mounted.
    setPointerPinnedIndex(null);
    if (desktopHideTimer.current) clearTimeout(desktopHideTimer.current);
    if (seekingRef.current || (immersiveReel && !isFullscreen)) return;
    setAutoHidden(true);
  }, [immersiveReel, isFullscreen]);

  // Every short arrives with its chrome up and clears it again on its own, so
  // a cleared frame never carries into the next one.
  useEffect(() => {
    setAutoHidden(false);
    setOverlaysHidden(false);
    if (!isMobile) scheduleDesktopHide();
  }, [currentIndex, isMobile, scheduleDesktopHide]);

  useEffect(() => () => {
    if (desktopHideTimer.current) clearTimeout(desktopHideTimer.current);
  }, []);

  // A scrub keeps the chrome up for its whole duration; releasing re-arms.
  useEffect(() => {
    if (isMobile || isTimelineSeeking) return;
    scheduleDesktopHide();
  }, [isMobile, isTimelineSeeking, scheduleDesktopHide]);

  // What the overlay actually reads. The gesture handlers stay keyed on
  // `overlaysHidden` alone, so the tap-to-restore band belongs to the swipe.
  const chromeHidden = overlaysHidden || (autoHidden && !((scrollerHeader || immersiveReel) && !isMobile && !isFullscreen));
  // The auto-clear only fades the buttons: they keep taking taps, so Back,
  // mute or like work on the first tap instead of first fetching the chrome
  // back. A deliberate swipe-down clear (overlaysHidden) still switches them off.
  const chromeInert = overlaysHidden;

  /** The playing short's <video>, for the player rows in the options menu. */
  const activePlayer = () => containerRef.current?.querySelector<HTMLVideoElement>(`[data-shorts-slide="${currentIndex}"] video`) ?? null;
  const cycleSpeed = () => {
    const nextRate = nextPlaybackRate(getPlaybackRateFor(currentShort?.creatorId));
    // Apply to the current slide before rerendering its neighbours.
    const player = activePlayer();
    if (player) player.playbackRate = nextRate;
    setPlaybackRate(nextRate);
    vpSetPlaybackRate(nextRate, currentShort?.creatorId);
  };

  const handleCopyLink = () => {
    const url = viewerShareUrl(window.location.origin + postSharePath(currentShort.id, currentShort.articleSlug));
    navigator.clipboard.writeText(url);
    toast.success(_copy("copy.e91de547a0b8", { defaultValue: "Link copied" }));
    // A copy is a share: it counts once per actor per post, next to reposts.
    trackLinkCopy(currentShort?.id, walletAddress, linkCopyCount);
    setShareSheetOpen(false);
  };

  // The server's repost is a toggle, so this panel has to know which side of
  // it the viewer is on. It used to offer "Repost" every time: a second tap
  // quietly took the repost back off while the toast said "Reposted!" again.
  const [repostOverride, setRepostOverride] = useState<Record<string, boolean>>({});
  const isReposted = !!currentShort?.id && (
    repostOverride[currentShort.id] ?? (!!currentShort.isReposted || isPostReposted(currentShort.id))
  );
  const handleRepost = async () => {
    if (!walletAddress) { setShareSheetOpen(false); openLoginModal(); return; }
    const id = currentShort?.id;
    if (!id) return;
    const numericId = parseInt(id, 10);
    if (isNaN(numericId)) return;
    const undo = isReposted;
    const setState = (on: boolean) => {
      setRepostOverride(prev => ({ ...prev, [id]: on }));
      if (on) markReposted(id); else unmarkReposted(id);
    };
    // Optimistic: flip the state, move the counter and toast instantly,
    // revert on failure.
    setState(!undo);
    setShareDelta(prev => prev + (undo ? -1 : 1));
    toast.success(undo
      ? _copy("copy.6a629ab80468", { defaultValue: "Repost removed" })
      : _copy("copy.5f39b8b65253", { defaultValue: "Reposted" }));
    setShareSheetOpen(false);
    try {
      const { repostPost } = await import('@/lib/api/dehub');
      await repostPost(numericId);
    } catch {
      setState(undo);
      setShareDelta(prev => prev + (undo ? 1 : -1));
      toast.error(_copy("copy.7527dc6722fc", { defaultValue: "Couldn't repost" }));
    }
  };

  const quoteId = Number(currentShort?.id);
  const canQuote = visibility === 'public' && canQuotePost(quoteId, currentShort?.visibility, currentShort?.quotePolicy, isOwnShort);
  const handleQuote = () => {
    if (!canQuote) return;
    setShareSheetOpen(false);
    if (isFullscreen) toggleFullscreen();
    setIsPaused(true);
    openQuoteComposer(quoteId);
  };

  // Portalled to <body>. `backdrop-filter` only samples what is painted inside
  // its own *backdrop root*, and an ancestor carrying filter / opacity / mask /
  // clip-path / transform / isolation starts a new one — inside which there is
  // nothing behind this overlay to sample, so the blur silently renders as
  // nothing while the `bg-black/60` scrim still paints. Mounted inline, the
  // viewer inherited whichever of those the current page and theme happened to
  // set, which is why the frost appeared for some users and not others on the
  // same build. From <body> nothing can cut the root. It also frees the fixed
  // positioning and the z-[60] from any ancestor stacking context.
  // The phone's creator row, caption and action row. Over the picture it is
  // pinned to the bottom of the screen; in the info stage the same block
  // heads the sheet under the video.
  // Chrome that rests after a few seconds of play. The info stage's sheet
  // never rested, and the scrubber's row is left out on purpose.
  const autoFade = (inInfo: boolean) => cn("transition-opacity duration-[250ms] ease-out", !inInfo && autoHidden && "opacity-0");
  const scrollerPost = !!scrollerHeader && !isLiveSlide && !isFullscreen;
  const desktopFeed = (!!scrollerHeader || immersiveReel) && !isMobile && !isFullscreen && !mini.minimized;
  keepCommentsRef.current = desktopFeed;
  const scrollerAvatar = theme === 'scroller' && side;
  // Scroller has no post row of its own, so the creator's line says when it was posted.
  const postAge = theme === 'scroller' ? formatPostAge(parsePostTimestamp(currentShort.createdAt), i18n.language, t) : '';
  const canFollow = !isOwnShort && !!currentShort?.creatorId && !followCheckingCreators.has(currentShort.creatorId) &&
    !isCreatorFollowed(currentShort.creatorId);
  const followBadge = canFollow && !isMobile &&
    <button className="scroller-follow" onClick={handleFollow} aria-label={t('follow.follow')}>{'+'}</button>;
  const phoneVideo = isMobile && playableVideo;
  // A photo post with a song plays like a video on a phone: same scrubber,
  // time, pause and sound buttons, so every slide that plays has one player row.
  const photoSong = !!currentShort?.soundtrackUrl && !!currentShort?.imageUrls?.length && !currentShort?.reelPost && !currentShort?.live;
  const phonePlayer = phoneVideo || (isMobile && photoSong);
  const phoneControl = phonePlayer
    ? PHONE_VIEWER_CONTROL
    : VIEWER_CONTROL;
  /** Play or pause a slide's song; a muted one comes on instead of pausing. */
  const toggleSong = () => {
    if (speakerSilent) handleSpeakerClick();
    if (!speakerSilent || isPaused) togglePlayPause();
  };
  const actionRail = (inInfo: boolean, desktop = false) => (
    <div
      data-shorts-actions
      data-im-covered={immersiveReel && (sheetOpen || (showComments && !desktop)) || undefined}
      data-scroller-rail={desktop || side ? "" : undefined}
      data-scroller-compact={scrollerPost && side && !desktop ? "" : undefined}
      data-on-media
      data-shorts-scrollable={desktop || (immersiveReel && side) || undefined}
      className={desktop ? (immersiveReel ? "im-reel-actions" : "scroller-side-actions") : cn(side
        ? "absolute right-2 bottom-28 flex flex-col items-center gap-[clamp(2px,4dvh_-_21px,12px)] pointer-events-auto [&>button]:flex-col [&>span>button]:flex-col [&>button]:min-h-11 [&>span>button]:min-h-11 [&>button]:w-12 [&>span>button]:w-12 [&>span]:order-first"
        : "mt-3 px-4 flex items-center justify-between pointer-events-auto [&_button]:min-h-11 max-[420px]:[&>button]:flex-col max-[420px]:[&>span>button]:flex-col max-[420px]:[&>div]:flex-col", autoFade(inInfo), isTimelineSeeking && "opacity-0", (showComments || chromeInert) && "pointer-events-none")}
      onTouchStart={handleOverlayGestureTouchStart}
      onTouchEnd={handleOverlayGestureTouchEnd}
      onTouchCancel={() => { overlaySwipeStartY.current = null; overlaySwipeStartX.current = null; }}
    >
      {theme === 'scroller' && (desktop || side) && (
        <div className="relative mb-2">
          <button className="block" aria-label={currentShort.creatorUsername || currentShort.username} onClick={handleNavigateToProfile}>
            <Avatar className="h-10 w-10 border-2 border-white">
              <AvatarImage src={currentShort.avatar} alt={currentShort.creatorUsername || currentShort.username} />
              <AvatarFallback>{initialOf(currentShort.username)}</AvatarFallback>
            </Avatar>
          </button>
          {followBadge}
        </div>
      )}
      {desktop && (immersiveReel || theme === 'scroller') && (
        <button data-scroller-save onClick={() => toggleBookmark()} disabled={isBookmarkLoading}
          aria-pressed={isBookmarked} aria-label={_copy("copy.1bac4007880b", { defaultValue: "Bookmark" })}>
          <Bookmark className={isBookmarked ? "fill-yellow-500 text-yellow-500" : "text-white"} />
          <span>{formatCount(saveCount)}</span>
        </button>
      )}
      {/* Views. On the phone row (owner 12-18): tips far left, then save,
          share, views in the old three-dot seat, messages, heart far right. */}
      {((!scrollerPost && !side && !desktop) || (desktop && !immersiveReel)) && <div data-scroller-views data-keep-dark className={cn("flex min-w-10 items-center justify-center gap-1", !desktop && "order-4")}>
        <Eye className="w-5 h-5 text-white drop-shadow-lg" />
        <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(Number(currentShort.views) || 0)}</span>
      </div>}

      {/* Tip */}
      <button
        data-scroller-tip
        data-tip-post={shortPostId}
        onClick={() => setShowTipModal(true)}
        className={cn("flex min-w-10 items-center justify-center gap-1", !side && !desktop && "order-1")}
        aria-label={_copy("copy.a4245a3c4f56", { defaultValue: "Tip" })}
      >
        <TipGemIcon tipped={false} gift={postGift} className="w-5 h-5 drop-shadow-lg" />
        <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(tipCount)}</span>
      </button>

      {/* Save, with how many people saved it, on the phone row. */}
      {!desktop && (
        <button
          data-shorts-save
          data-scroller-save={side ? "" : undefined}
          onClick={() => toggleBookmark()}
          disabled={isBookmarkLoading}
          className={cn("flex min-w-10 items-center justify-center gap-1", !side && "order-2")}
          aria-pressed={isBookmarked}
          aria-label={_copy("copy.1bac4007880b", { defaultValue: "Bookmark" })}
        >
          <Bookmark className={cn("w-5 h-5 drop-shadow-lg", isBookmarked ? "fill-yellow-500 text-yellow-500" : "text-white")} />
          <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(saveCount)}</span>
        </button>
      )}
      {/* On the side rail the view count sits straight under the bookmark. */}
      {side && !desktop && !immersiveReel && (
        <div data-scroller-views data-shorts-views className="flex min-h-11 w-12 flex-col items-center justify-center gap-1">
          <Eye className="w-5 h-5 text-white drop-shadow-lg" />
          <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(Number(currentShort.views) || 0)}</span>
        </div>
      )}

      {/* Share */}
      <button
        data-scroller-share
        onClick={() => setSharePanelOpen(true)}
        className={cn("flex min-w-10 items-center justify-center gap-1", !side && !desktop && "order-3")}
        aria-label={_copy("copy.29887a5ff984", { defaultValue: "Share" })}
      >
        <PostShareIcon className="w-5 h-5 text-white drop-shadow-lg" />
        <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(displayShareCount)}</span>
      </button>

      {/* Comments */}
      <button
        data-shorts-comments
        aria-expanded={desktop ? showComments : undefined}
        onClick={() => { if (desktop) setCommentsInitialTab("replies"); setShowComments(v => desktop ? !v : true); }}
        className={cn("flex min-w-10 items-center justify-center gap-1", !side && !desktop && "order-5")}
        aria-label={_copy("copy.355f79f29d7d", { defaultValue: "Comments" })}
      >
        <MessageSquare className="w-5 h-5 text-white drop-shadow-lg" />
        <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(currentShort.comments || 0)}</span>
      </button>

      {/* Like — furthest right for easy thumb reach, like feed cards */}
      <span className={cn("relative flex items-center", !side && !desktop && "order-6")} {...likeTray.areaProps}>
        <ReactionPicker
          open={likeTray.open}
          current={myReaction}
          counts={localReactionCounts}
          onSelect={(reaction) => { likeTray.close(); handleReaction(reaction); }}
          onClose={likeTray.close}
          align="right"
          onShowInfo={canViewReactionInfo ? showReactionInfo : undefined}
        />
        <motion.button
          onClick={() => {
            // The click that ends a hold must not also cast a like.
            if (likeTray.consumePress()) return;
            handleVote();
          }}
          {...likeTray.buttonProps}
          /* Same halo the tray puts on your pick — see ActionBar. */
          className="flex min-w-10 items-center justify-center gap-1 select-none touch-none"
          animate={justVoted ? { scale: [1, 1.3, 1] } : {}}
          transition={{ duration: 0.3, ease: "easeOut" }}
          aria-label={myReaction ? _copy("copy.a3156ed263d2", { defaultValue: "{{value1}}: hold to change your reaction", value1: reactionMeta(myReaction).label }) : _copy("copy.12b91b0ac5dd", { defaultValue: "{{value1}}: hold to react", value1: reactionMeta(heartTap ?? reactionForThumbTap(myReaction, localReactionCounts)).label })}
          aria-haspopup="menu"
          aria-expanded={likeTray.open}
        >
          {leadReaction && !thumbDown && !heartTap ? (
            <span data-engaged-glyph className="w-5 h-5 flex items-center justify-center text-[1.05rem] leading-none drop-shadow-lg" aria-hidden="true">
              <ReactionEmoji reaction={leadReaction} animate={leadReaction === myReaction} />
            </span>
          ) : (
            <ThumbIcon heart={theme === 'scroller' || !!heartTap} down={thumbDown} nod={thumbMine} className={cn(
              "w-5 h-5 drop-shadow-lg",
              thumbMine ? (heartTap ? LIKED_HEART_CLASS : "fill-white text-white") : "text-white"
            )} />
          )}
          <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(thumbCount)}</span>
        </motion.button>
      </span>
      {(desktop || (immersiveReel && side)) && <button data-shorts-info onClick={() => { openPostInfo(navigate, currentShort.id); onClose(); }}
        aria-label={_copy("copy.8ec595494efe", { defaultValue: "Post info" })}>
        {immersiveReel && !desktop ? <Eye /> : <Info />}
        {immersiveReel && <span>{formatCount(Number(currentShort.views) || 0)}</span>}
      </button>}
      {theme === 'scroller' && !!currentShort.soundtrackUrl && !!currentShort.imageUrls?.length && !currentShort.audioPost && (
        <div className="order-last">
          <button type="button" className="grid h-11 w-11 place-items-center"
            aria-label={speakerSilent || isPaused ? t('audioPost.play') : t('audioPost.pause')}
            aria-pressed={!speakerSilent && !isPaused}
            onClick={event => { event.stopPropagation(); toggleSong(); }}>
            <RailBars key={currentShort.id} player={activePlayer} enabled={!speakerSilent && !isPaused} />
          </button>
        </div>
      )}
    </div>
  );
  const phoneStack = (inInfo: boolean) => (
      <div ref={inInfo ? undefined : measureInfoStack} data-scroller-stack={scrollerPost ? "" : undefined} className={inInfo ? "relative flex-shrink-0 pt-3 pb-3" : cn("absolute inset-x-0 bottom-0 pointer-events-none", isMobile && playableVideo ? "pb-[env(safe-area-inset-bottom)]" : "pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))]")}>
                {/* Creator Info & Description */}
                <div
                  data-scroller-caption={scrollerPost ? "" : undefined}
                  // Hidden chrome is opacity-0, which still takes taps — kill
                  // pointer events too so a restore tap can't hit an invisible
                  // avatar / follow button on its way in.
                  className={cn("px-4 pointer-events-auto", side && "mr-16 pr-1 [overflow-wrap:anywhere]", immersiveReel && side && isMobile && "mr-[4.5rem]", autoFade(inInfo), !isDescriptionExpanded && "touch-none", (showComments || chromeInert) && "pointer-events-none")}
                  onTouchStart={handleOverlayGestureTouchStart}
                  onTouchEnd={handleOverlayGestureTouchEnd}
                  onTouchCancel={() => { overlaySwipeStartY.current = null; overlaySwipeStartX.current = null; }}
                >
                  {/* Creator info row */}
                  <div data-slide-author className="flex items-center gap-2 mb-3">
                    {!scrollerAvatar && <div className="relative shrink-0">
                    <button
                      onClick={() => handleNavigateToProfile()}
                      className="flex-shrink-0"
                    >
                      <Avatar className="w-12 h-12" key={currentShort.avatar || currentShort.id}>
                        <AvatarImage src={currentShort.avatar} alt={currentShort.creatorUsername || currentShort.username} />
                        <AvatarFallback data-keep-dark className="bg-zinc-700 text-white font-medium">{initialOf(currentShort.creatorUsername || currentShort.username)}</AvatarFallback>
                      </Avatar>
                    </button>
                    </div>}
                    <button
                      onClick={() => handleNavigateToProfile()}
                      className="flex flex-col items-start text-left min-w-0"
                    >
                      {currentShort.displayName && (
                        <BadgedName
                          address={currentShort.creatorId}
                          lookupId={currentShort.creatorUsername || currentShort.creatorId || currentShort.username}
                          username={currentShort.creatorUsername || currentShort.username}
                          className="truncate text-white font-semibold text-base [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)] leading-tight"
                          wrapperClassName="max-w-full min-w-0 text-base leading-tight"
                        >
                          {currentShort.displayName}
                        </BadgedName>
                      )}
                      <span className="max-w-full text-white/70 text-sm [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)] truncate leading-tight">@{currentShort.creatorUsername || currentShort.username}{postAge && ` · ${postAge}`}</span>
                    </button>
                    {isMobile && canFollow && (
                      <button type="button" data-keep-dark data-shorts-follow
                        className="flex h-11 max-w-[38%] shrink-0 items-center"
                        onClick={event => { event.stopPropagation(); handleFollow(); }}>
                        <span className="truncate rounded-full border border-white/65 bg-black/[0.72] px-4 py-2 text-sm font-bold leading-[18px] !text-white">
                          {t('follow.follow')}
                        </span>
                      </button>
                    )}
                    {scrollerPost && !side && (
                      <span className="scroller-count inline-flex shrink-0 items-center gap-1 text-xs text-white/80" data-scroller-views>
                        <Eye className="h-4 w-4" />{currentShort.views || '0'}
                      </span>
                    )}
                  </div>

                  {/* Title + description - tap to expand/collapse */}
                  <DuetCredit duetOf={currentShort.duetOf} className="mb-1.5" />
                  {/* On a short phone the plain stage has no room for the caption
                      between the video card and the scrubber; it is one tap away
                      in the info stage. */}
                  <div className={cn(!scrollerPost && cleanWide && !inInfo && "[@media(max-height:700px)]:hidden")}>
                  <ShortCaption
                    key={currentShort.id}
                    short={currentShort}
                    variant="tap"
                    expanded={isDescriptionExpanded}
                    onToggleExpanded={setIsDescriptionExpanded}
                  />
                  </div>
                  <StitchAttribution key={`stitch-${currentShort.id}`} tokenId={currentShort.id} onNavigate={onClose} className="mt-2" />
                </div>

                {actionRail(inInfo)}

                {/* The scrubber. The active slide draws itself in here, touch
                    area included (see `seekLayer` on VideoSlide); a slide with
                    nothing to play leaves it empty and it takes no room. */}
                <div
                  ref={setSeekSlot}
                  data-shorts-seek-slot
                  data-shorts-line-clean={((!!onFeedMenu || overBar) && !isPaused) || undefined}
                  className={cn("relative z-10 mx-4 mt-1 h-11 empty:hidden pointer-events-auto", autoFade(inInfo), (showComments || chromeInert) && "pointer-events-none")}
                />

                {/* Keep the same subtitle portal for the side and bottom layouts. */}
                {(phonePlayer || (!scrollerPost && !(side && isMobile))) && (
                <div
                  data-shorts-tools
                  data-on-media
                  data-shorts-playback={phonePlayer || undefined}
                  // Scroller on phones has no button row (owner pick): speed,
                  // subtitles and picture in picture live in the ⋯ menu and the
                  // sound sits top right. The row stays mounted, hidden, so the
                  // subtitle button the ⋯ menu presses is still there.
                  data-scroller-no-row={(scrollerHeader && isMobile) || overBar ? "" : undefined}
                  className={cn("flex items-center pointer-events-auto", ((!!scrollerHeader && isMobile) || overBar) && "hidden", phonePlayer ? "px-2 min-h-11" : "px-4 justify-between", autoFade(inInfo), (showComments || chromeInert || autoHidden) && "pointer-events-none")}
                  onTouchStart={handleOverlayGestureTouchStart}
                  onTouchEnd={handleOverlayGestureTouchEnd}
                  onTouchCancel={() => { overlaySwipeStartY.current = null; overlaySwipeStartX.current = null; }}
                >
                  {phonePlayer && <>
                    <button type="button" className={phoneControl}
                      aria-label={isPaused ? t('audioPost.play') : t('audioPost.pause')}
                      onClick={event => { event.stopPropagation(); togglePlayPause(); }}>
                      {isPaused ? <Play className="size-5" /> : <Pause className="size-5" />}
                    </button>
                    <div ref={setTimeSlot} data-shorts-time-slot className="flex min-w-0 flex-1 items-center text-white" />
                  </>}
                  {(isMobile || !currentShort?.reelPost) && <>
                  {/* Playback speed */}
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      cycleSpeed();
                    }}
                    className={phoneControl}
                    style={{ touchAction: 'manipulation' }}
                    aria-label={_copy("copy.afec2b22114c", { defaultValue: "Playback speed" })}
                  >
                    <span className="text-white text-sm font-bold leading-none">{formatRate(playbackRate)}x</span>
                  </button>

                  {/* Mute: hover (or press and hold on a phone) for the volume slider. */}
                  <VideoVolumeControl
                    layout="above"
                    volume={shortsVolume} muted={speakerSilent}
                    onToggleMute={handleSpeakerClick} onVolume={setShortsVolume}
                    open={volumeOpen} onOpenChange={setVolumeOpen}
                    label={speakerSilent ? _copy("copy.ce4ee4efc5e3", { defaultValue: "Unmute" }) : _copy("copy.8dd6857baf02", { defaultValue: "Mute" })}
                    sliderLabel={t('videoPlayer.volume')}
                    buttonClassName={phonePlayer ? phoneControl : cn(VIEWER_CONTROL, ROUND_GLASS)}
                    buttonData={{ 'data-keep-dark': true }}
                  >
                    {speakerSilent ? (
                      <VolumeX className="w-5 h-5 text-white" />
                    ) : (
                      <Volume2 className="w-5 h-5 text-white" />
                    )}
                  </VideoVolumeControl>

                  {/* Subtitles: the playing short puts its CC button in here. */}
                  {!currentShort?.reelPost && !currentShort?.imageUrls?.length && (
                    <div ref={setCaptionSlot} data-shorts-caption-slot className="relative flex size-11 max-[350px]:w-10 shrink-0 items-center justify-center empty:hidden" />
                  )}

                  {document.pictureInPictureEnabled && !(isMobile && photoSong) && <button
                    className={phoneControl}
                    aria-label={_copy("copy.c49677dc5ccd", { defaultValue: "Picture in picture" })}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (currentShort?.imageUrls?.length || currentShort?.reelPost) { toast(_copy("toasts.not_available_for_this_post", { defaultValue: "Not available for this post" })); return; }
                      const player = containerRef.current?.querySelector<HTMLVideoElement>(`[data-shorts-slide="${currentIndex}"] video`);
                      if (player) void player.requestPictureInPicture().catch(() => {});
                    }}
                  ><PictureInPicture2 className="w-5 h-5" /></button>}
                  {/* Full screen: a wide video also turns sideways where the browser allows it. */}
                  {(isMobile || !currentShort?.imageUrls?.length) && !(isMobile && photoSong) && <button
                    onClick={(event) => {
                      event.stopPropagation();
                      if (currentShort?.imageUrls?.length || currentShort?.reelPost) { toast(_copy("toasts.not_available_for_this_post", { defaultValue: "Not available for this post" })); return; }
                      toggleFullscreen();
                    }}
                    className={phoneControl}
                    style={{ touchAction: 'manipulation' }}
                    aria-label={isFullscreen ? _copy("copy.37fd4e355ba3", { defaultValue: "Exit fullscreen" }) : _copy("copy.4a56b3cb6008", { defaultValue: "Enter fullscreen" })}
                  >
                    {isFullscreen ? <Minimize className="w-5 h-5 text-white" /> : <Maximize className="w-5 h-5 text-white" />}
                  </button>}
                  </>}

                  {/* The owner's Boost bolt, beside options as on the feed card. */}
                  {!phoneVideo && isOwnShort && canBoostCurrent && (
                    <button
                      onClick={(event) => { event.stopPropagation(); setShowBoostModal(true); }}
                      className={VIEWER_CONTROL}
                      aria-label={t('postOptions.boostPost')}
                      data-viewer-boost
                    >
                      <Power className="w-5 h-5 text-white" />
                    </button>
                  )}

                  {/* More options button (top right instead on phones) */}
                  {!isMobile && <PostShopButton tokenId={currentShort?.id} className={VIEWER_CONTROL} iconClassName="w-5 h-5 text-white" />}
                  {!isMobile && <button
                    onClick={() => setShareSheetOpen(true)}
                    className={VIEWER_CONTROL}
                    aria-label={t('feedView.more')}
                  >
                    <MoreHorizontal className="w-5 h-5 text-white" />
                  </button>}
                </div>
                )}
                </div>
  );

  const shortIsPublic = visibility === 'public' && (!currentShort.visibility || currentShort.visibility === 'public');
  const canMomentShort = !currentShort.gated && currentShort.reelPost?.kind !== 'locked' && currentShort.reelPost?.kind !== 'mature'
    && (!!currentShort.reelPost || playableVideo || !!currentShort.imageUrls?.length) && canShareToMoment(currentShort);

  return createPortal(
    <motion.div
      ref={containerRef}
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      // Phones are all picture, so the whole viewer keeps its white chrome.
      // On desktop only the player is: the side panels sit on the page's own
      // colours, so in System Light they read ink on white and the scrim
      // becomes the white page instead of letting the feed show through.
      data-media-full={isMobile ? '' : undefined}
      data-im-reel={immersiveReel && !mini.minimized && !isFullscreen ? (isMobile ? 'phone' : 'desktop') : undefined}
      data-im-reel-nav={immersiveReel && dedicatedShorts && !sheetOpen && isMobile && !isLiveSlide && !isFullscreen && !showComments ? '' : undefined}
      data-im-thread={immersiveReel && desktopFeed && showComments && postId && !isLiveSlide ? '' : undefined}
      data-scroller-desktop={desktopFeed && !immersiveReel ? "" : undefined}
      data-scroller-thread-open={desktopFeed && !immersiveReel && showComments && !!postId && !isLiveSlide ? "" : undefined}
      data-scroller-home={scrollerHeader ? "" : undefined}
      data-scroller-line={scrollerHeader || overBar ? "" : undefined}
      data-scroller-undernav={overBar && !isLiveSlide && !mini.minimized && !isFullscreen && !showComments && !chromeHidden ? "" : undefined}
      data-no-quick-actions={scrollerHeader || immersiveReel ? "" : undefined}
      data-scroller-dock={scrollerHeader && isMobile && !isLiveSlide && !mini.minimized && !isFullscreen && !showComments && !chromeHidden ? "" : undefined}
      data-shorts-viewer
      data-immersive-watch={watch || undefined}
      data-shorts-mini={mini.minimized || undefined}
      data-shorts-mini-drag={mini.dragging || undefined}
      // Not with comments open: Safari pans to the caret on every new line, and
      // easing (and stretching) the whole viewer after it shook the typing box.
      layout={commentsViewport.height === null}
      transition={{ layout: { duration: mini.reducedMotion ? 0 : 0.22, ease: 'easeOut' } }}
      className={cn("fixed inset-0 z-[60] flex items-center justify-center", isMobile ? "bg-black" : "bg-black/60 backdrop-blur-[24px]")}
      // The viewer runs its own swipe-back; see handleTouchStart.
      data-swipe-back-ignore={isMobile ? '' : undefined}
      // `overscroll-behavior: contain` stops scroll-chaining/rubber-banding
      // without the `touch-action: none` that used to freeze the comments
      // panel. The video carousel manages its own swipe gestures via Framer's
      // drag (it sets `touch-action: pan-x` on the drag layer itself).
      style={{
        overscrollBehavior: 'contain',
        scale: viewerScale,
        x: leaveX,
        y: viewerY,
        borderRadius: leaveRadius,
        ...{ ['--shorts-drag-chrome-opacity' as string]: mini.chromeOpacity },
        ...(commentsViewport.height !== null ? {
          top: commentsViewport.offsetTop,
          bottom: 'auto',
          height: commentsViewport.height,
        } : {}),
        ...mini.frame,
      }}
      // Pressing a faded button also brings the rest of the chrome back.
      onPointerDownCapture={event => {
        const target = event.target as Element;
        if (autoHidden && target.closest?.('button')) setAutoHidden(false);
        if (!onFeedMenu || !event.currentTarget.contains(target)) return;
        cancelFeedPress();
        if (!event.isPrimary || event.button !== 0) return;
        holdOwnsGesture.current = false;
        // Scrubbing, text entry and holding Like each have their own gesture.
        if (menuOpen || showComments || isFullscreen || isTransitioning || likeTray.open ||
          target.closest('input,textarea,select,[contenteditable=true],[role="slider"],[aria-haspopup="menu"],[data-shorts-scrubber],[data-shorts-seek-slot],.scroller-menu') ||
          // A live room opens its own drawer on a hold, with Filters as a row in it.
          (isLiveSlide && isMobile) ||
          (isLiveSlide && target.closest('button,a,[data-no-swipe]'))) return;
        feedPress.current = {
          x: event.clientX, y: event.clientY,
          timer: window.setTimeout(() => {
            feedPress.current = null;
            holdOwnsGesture.current = true;
            swallowReleaseClick();
            overlaySwipeStartX.current = overlaySwipeStartY.current = null;
            if (isLiveSlide) onFeedMenu();
            else setShareSheetOpen(true);
          }, 400),
        };
      }}
      onPointerMoveCapture={event => {
        const start = feedPress.current;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelFeedPress();
      }}
      onPointerUpCapture={event => {
        cancelFeedPress();
        if (!event.currentTarget.contains(event.target as Node)) return;
        if (menuOpen && holdOwnsGesture.current) event.stopPropagation();
      }}
      onPointerCancelCapture={cancelFeedPress}
      onPointerLeave={cancelFeedPress}
      onContextMenuCapture={onFeedMenu ? event => {
        if (feedPress.current || menuOpen) event.preventDefault();
      } : undefined}
      onClickCapture={onFeedMenu ? event => {
        if (event.detail && holdOwnsGesture.current && event.currentTarget.contains(event.target as Node)) {
          event.preventDefault();
          event.stopPropagation();
        }
      } : undefined}
      onTouchStart={mini.minimized ? undefined : handleTouchStart}
      onTouchMove={mini.minimized ? undefined : handleTouchMove}
      onTouchEnd={mini.minimized ? undefined : handleTouchEnd}
      onTouchCancel={mini.minimized ? undefined : handleTouchEnd}
    >
      {mini.dragging && <motion.div data-shorts-drag-backdrop className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: mini.backdropOpacity }} />}
      {theme === 'glass' && !isMobile && <GlassBackground />}
      {/* Desktop Layout with Side Panels */}
      <div data-shorts-layout className={cn("relative flex h-full", isMobile ? "w-full flex-col" : "items-center justify-center gap-4 px-4")}>
        
        {/* Left Side - Desktop Only: prev/next navigation. The action buttons
            now live in a horizontal bar across the bottom of the video (feed
            post card style) instead of a side panel.
            Dropped in fullscreen: it is a sibling of the fullscreened container,
            so it could not paint there anyway, and the immersive view carries
            its own pair over the video. */}
        {!isMobile && !isFullscreen && (
          <div data-scroller-pager className="w-[60px] h-full flex flex-col items-center justify-center gap-3">
            <button
              aria-label={t("common.previous")}
              onClick={goToPrev}
              disabled={currentIndex === 0}
              className="w-10 h-10 bg-zinc-800/80 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed rounded-xl flex items-center justify-center transition-colors"
            >
              {mediaIcons ? <NextIcon className="w-5 h-5 text-white -rotate-90" /> : <ChevronUp className="w-5 h-5 text-white" />}
            </button>

            <button
              aria-label={t("common.next")}
              onClick={goToNext}
              disabled={currentIndex === shorts.length - 1}
              className="w-10 h-10 bg-zinc-800/80 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed rounded-xl flex items-center justify-center transition-colors"
            >
              {mediaIcons ? <NextIcon className="w-5 h-5 text-white rotate-90" /> : <ChevronDown className="w-5 h-5 text-white" />}
            </button>
          </div>
        )}

        {/* Vertical carousel. Phone comments share the available height with the player. */}
        <motion.div
          ref={attachVideoContainer}
          data-shorts-player
          data-shorts-wide={(wideStage && !isFullscreen) || undefined}
          data-media-full
          data-keep-dark
          className={cn(
            "relative overflow-hidden",
            isMobile
              ? "w-full shrink-0 bg-black"
              : isFullscreen
                // Native fullscreen already forces width/height/max-* to fill
                // the screen with `!important` UA rules, so these classes are
                // really for the simulated path — but they also drop the 9:16
                // lock, which is the point: a landscape short stops being
                // letterboxed inside a phone-shaped box and runs the full width
                // of the display.
                ? "fixed inset-0 z-[70] w-screen h-screen max-h-none rounded-none bg-black"
                // Full height, edge to edge. It used to cap at 640px, so on any
                // normal desktop the short sat in the middle of the screen with
                // dead space above and below it however tall the display was.
                // `max-w` is the guard for the other extreme: at 9:16 a very
                // tall, narrow window would otherwise make the player wider
                // than the space beside the rails. Nothing is cropped when it
                // bites — the frame letterboxes instead.
                : wideStage
                  // Filmed wide: the picture takes the room beside the panel.
                  ? "shrink-0 h-full w-[calc(100vw-23.5rem)] lg:w-[calc(100vw-28rem)] max-w-[178vh] bg-black rounded-none"
                  : "shrink-0 h-full aspect-[9/16] w-auto max-w-[calc(100vw-8rem)] bg-zinc-900 rounded-none"
          )}
          // Comments get 75%: at half height the sheet held barely two comments.
          // The player opens at its full height. Without `initial={false}` it
          // grew from zero on every open, dragging the caption and spinner
          // down the screen for a third of a second.
          initial={false}
          // Immersive keeps one owner for the height on every slide. Handing it
          // over between a tall and a wide video left the player 0 px high.
          style={cssPlayerHeight ? reelPlayerStyle(isMobile, showComments, isFullscreen, mini.minimized) : undefined}
          animate={isMobile && !cssPlayerHeight ? { height: showComments ? (theme === 'scroller' ? '41%' : '25%') : '100%' } : undefined}
          transition={SMOOTH_TRANSITION}
          onPointerDownCapture={!onFeedMenu ? () => { holdOwnsGesture.current = false; } : undefined}
          onPointerCancelCapture={() => { cancelFeedPress(); mini.cancel(); resetDragOffset(); endTimelineSeek(); }}
          onMouseMove={isMobile ? undefined : handleDesktopPointerMove}
          onMouseLeave={isMobile ? undefined : handleDesktopPointerLeave}
        >
          
          {/* Draggable carousel container */}
          <motion.div
            data-shorts-pager
            className="absolute inset-0"
            drag={mini.minimized || isTimelineSeeking || (isMobile && showComments) ? false : 'y'}
            dragListener={!mini.minimized && !isTimelineSeeking && !(isMobile && showComments)}
            dragDirectionLock
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={0}
            dragMomentum={false}
            onDrag={handleDrag}
            onDragStart={(event, info) => { dragBase.current = dragOffset.get(); dragMoved.current = false; setWindowCentre(currentIndex); mini.start(event, info); }}
            onDragEnd={handleDragEnd}
          >
            {/* Render window of 3 videos (prev/current/next), plus the slide
                the pointer is still latched to, if it has fallen out of it */}
            <AnimatePresence initial={false}>
              {visibleIndices.map(index => {
                const short = shorts[index];
                const offset = index - currentIndex;
                const isActive = index === currentIndex;
                
                return (
                  <PagerSlide
                    key={short.id}
                    page={page}
                    index={index}
                    // Lets the wheel handler recognise its own latched slide
                    // and keep it mounted — see visibleIndices.
                    data-shorts-slide={index}
                    className="absolute inset-0"
                    style={{ zIndex: isActive ? 2 : 1 }}
                  >
                    <motion.div
                      className="absolute inset-0"
                      style={{ y: dragOffset }}
                      // Right-click a short: the post menu, with Copy video.
                      {...(short.live || short.reelPost ? {} : postTileMenuProps(() => shortMenuTarget(short), { touch: false }))}
                    >
                    {short.live ? (
                      <LiveSwipeSlide stream={short.live} isActive={isActive && !menuOpen} onClose={onClose} onFilters={isMobile ? onFeedMenu : undefined} />
                    ) : short.reelPost ? (
                      <PostSwipeSlide short={short} isActive={isActive} opening={opening === short.id} onReveal={() => {
                        if (!isActive || kidsMode) return;
                        openEntry(short);
                        setIsPaused(false);
                      }} onUnlocked={() => { openEntry(short, true); setIsPaused(false); }} />
                    ) : (
                    <VideoSlide
                      short={short}
                      isActive={isActive && !isPaused && !filtersOpen}
                      handoffKey={reuseInitialVideo && index === initialIndex ? short.id : undefined}
                      isMuted={isMuted}
                      onAutoMuted={handleAutoMuted}
                      playbackRate={playbackRate}
                      onTimeUpdate={isActive ? trackView : undefined}
                      onEnded={isActive ? handleShortEnded : undefined}
                      captionSlot={isActive ? captionSlot : null}
                      onTap={handleVideoTap}
                      onTapUndo={undoVideoTap}
                      feedMenuEnabled={!!onFeedMenu && !isFullscreen}
                      sideGestures={isMobile && (!onFeedMenu || isFullscreen)}
                      onHoldChange={handleHoldChange}
                      onAudioToggle={isActive ? toggleSong : undefined}
                      onSeekStart={beginTimelineSeek}
                      onSeekEnd={endTimelineSeek}
                      onTimeTag={isActive ? (seconds: number) => {
                        tagVideoTime(short.id, seconds);
                        setCommentsInitialTab('replies');
                        setShowComments(true);
                      } : undefined}
                      showPlayIndicator={isActive ? showPlayIndicator : null}
                      // Phones fill the screen with upright clips; only wide ones
                      // keep their stage. Desktop shows the whole frame, and so
                      // does a phone when Settings asks for it.
                      letterbox={!phoneStage || showWhole}
                      phoneStage={phoneStage}
                      watchLayout={watchLayout && !short.isShort}
                      stageInsetTop={0}
                      onRatio={isActive ? (ratio: number) => setSlideRatio({ id: short.id, ratio }) : undefined}
                      isFullscreen={isFullscreen}
                      // Only the playing short draws a bar over the action
                      // bar's gradient; the neighbours keep theirs in place,
                      // where nothing can see it anyway.
                      progressLayer={isActive ? videoContainer : null}
                      seekLayer={isActive && isMobile && !overlaysHidden && !showComments ? seekSlot : null}
                      timeLayer={isActive && phonePlayer && !overlaysHidden && !showComments ? timeSlot : null}
                      // Buffer the current slide + the next one so a swipe lands
                      // on an already-loaded video. The previous slide (offset
                      // -1) is almost always still in the browser cache from
                      // when it was watched, so keep it on metadata to avoid
                      // three videos fighting for bandwidth on the active one.
                      preload={offset === 0 || offset === 1 ? 'auto' : 'metadata'}
                    />
                    )}
                    </motion.div>
                  </PagerSlide>
                );
              })}
            </AnimatePresence>
          </motion.div>

          {continueLoading && !mini.minimized && !menuOpen && !showComments && !filtersOpen && (
            <button
              type="button"
              className="absolute left-1/2 top-1/3 z-20 min-h-11 -translate-x-1/2 rounded-[10px] bg-black/80 px-5 text-sm text-white"
              onClick={event => { event.stopPropagation(); continueLoading(); }}
            >
              {t('common.loadMore')}
            </button>
          )}

          {/* Immersive: a wide video sits in the middle with its full screen
              button right under the picture. A long caption pushes the button
              up over the picture instead of hiding it. */}
          {watch && !isDescriptionExpanded && (
            <button
              type="button"
              data-watch-fullscreen
              data-keep-dark
              onClick={event => { event.stopPropagation(); toggleFullscreen(); }}
              className={cn(
                "absolute left-1/2 z-20 flex h-11 -translate-x-1/2 items-center",
                autoFade(false), chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
              )}
              style={{ top: `min(calc(50% + ${(50 / (slideRatio?.ratio ?? 1)).toFixed(3)}vw + 6px), calc(100% - var(--shorts-info-h, 34%) - 48px))` }}
            >
              <span className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/[0.72] px-4 py-2 text-sm font-semibold leading-[18px] !text-white">
                <Maximize className="size-4" />
                {t('videoPlayer.fullScreen')}
              </span>
            </button>
          )}

          {/* Desktop overlays — mute top-right on the video + feed-card style
              action bar evenly spread across the bottom (replaces the old left
              side panel of buttons). The wrapper is pointer-events-none and
              carries the bottom padding so the timeline seek bar at the very
              bottom stays reachable. A live slide brings its own. */}
          {!isMobile && (
            <>
              {!isLiveSlide && <>
              {/* Options, fullscreen and mute, in that order, parked left of each
                  other. Fullscreen used to be drawn by the slide, which the carousel
                  translates — so it slid away with the video on every step
                  while its neighbour here held still. All three live in the
                  container now, and none of them moves. */}
              <button
                onClick={() => {
                  // The options drawer portals to <body>, which cannot paint
                  // over a native-fullscreen element, so leave fullscreen first.
                  if (isFullscreen) toggleFullscreen();
                  setShareSheetOpen(true);
                }}
                className={cn(
                  CORNER_CONTROL,
                  // Fullscreen sits at `right-[3.75rem]` and is `w-10`, so it
                  // ends 6.25rem in; 0.5rem gap after that.
                  desktopFeed ? "right-3" : "right-[6.75rem]",
                  chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
                )}
                aria-label={t('postOptions.options')}
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {/* Subtitles, left of options: the playing short puts its CC button in here. */}
              {hasDesktopCaptions && (
                <div
                  ref={setCaptionSlot}
                  data-shorts-caption-slot
                  className={cn(
                    CORNER_CONTROL,
                    desktopFeed ? "right-[6.75rem] empty:hidden" : "right-[9.75rem] empty:hidden",
                    chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
                  )}
                />
              )}

              {/* The owner's Boost bolt, left of options (and of subtitles when they are there). */}
              {isOwnShort && canBoostCurrent && (
                <button
                  onClick={() => {
                    if (isFullscreen) toggleFullscreen();
                    setShowBoostModal(true);
                  }}
                  className={cn(
                    CORNER_CONTROL,
                    desktopFeed ? (hasDesktopCaptions ? "right-[9.75rem]" : "right-[6.75rem]") : hasDesktopCaptions ? "right-[12.75rem]" : "right-[9.75rem]",
                    chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
                  )}
                  aria-label={t('postOptions.boostPost')}
                  data-viewer-boost
                >
                  <Power className="w-5 h-5" />
                </button>
              )}

              <button
                onClick={toggleFullscreen}
                className={cn(
                  CORNER_CONTROL,
                  // Immediately left of mute: that one is `w-10` at `right-3`,
                  // so it ends 3.25rem in, leaving a 0.5rem gap.
                  "right-[3.75rem]",
                  chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
                )}
                aria-label={isFullscreen ? _copy("copy.37fd4e355ba3", { defaultValue: "Exit fullscreen" }) : _copy("copy.4a56b3cb6008", { defaultValue: "Enter fullscreen" })}
              >
                {isFullscreen ? (
                  <Minimize className="w-5 h-5" />
                ) : (
                  <Maximize className="w-5 h-5" />
                )}
              </button>

              <VideoVolumeControl
                layout="below"
                volume={shortsVolume} muted={speakerSilent}
                onToggleMute={handleSpeakerClick} onVolume={setShortsVolume}
                open={volumeOpen} onOpenChange={setVolumeOpen}
                label={speakerSilent ? _copy("copy.ce4ee4efc5e3", { defaultValue: "Unmute" }) : _copy("copy.8dd6857baf02", { defaultValue: "Mute" })}
                sliderLabel={t('videoPlayer.volume')}
                // The corner look sits on the wrapper so the slider can hang below it.
                className={cn(
                  CORNER_CONTROL,
                  desktopFeed ? "left-3" : "right-3",
                  chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
                )}
                wrapperData={{ 'data-keep-dark': true }}
                buttonClassName="flex h-full w-full items-center justify-center rounded-full text-white"
              >
                {speakerSilent ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </VideoVolumeControl>

              <div
                className={cn(
                  "absolute inset-x-0 bottom-0 z-10 pb-4 pointer-events-none transition-[opacity,padding] duration-300",
                  chromeHidden && "opacity-0",
                  // Keep the bar clear of the comments rail, or its right-hand
                  // half (share, comments, like) ends up underneath it.
                  isFullscreen && showComments && "pr-[420px]",
                )}
              >
                {/* Bottom gradient so the bar reads over bright video. Taller in
                    fullscreen, where the creator block sits above the bar. */}
                <div className={cn(
                  "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent",
                  isFullscreen || desktopFeed ? "h-72" : "h-24",
                )} />

                {(isFullscreen || desktopFeed) && (
                  <div className={cn(
                    "relative px-4 pb-3 max-w-3xl",
                    chromeInert ? "pointer-events-none" : "pointer-events-auto",
                  )}>
                    <div className="flex items-center gap-3 mb-2">
                      {/* The desktop feed keeps the face in the action column. */}
                      {(!desktopFeed || immersiveReel) && <button onClick={() => handleNavigateToProfile()} className="flex-shrink-0">
                        <Avatar className="w-11 h-11 border-2 border-white/20" key={currentShort.avatar || currentShort.id}>
                          <AvatarImage src={currentShort.avatar} alt={currentShort.creatorUsername || currentShort.username} />
                          <AvatarFallback data-keep-dark className="bg-zinc-700 text-white font-medium">{initialOf(currentShort.creatorUsername || currentShort.username)}</AvatarFallback>
                        </Avatar>
                      </button>}
                      <button onClick={() => handleNavigateToProfile()} className="flex flex-col items-start text-left min-w-0">
                        {currentShort.displayName && (
                          <BadgedName
                            address={currentShort.creatorId}
                            lookupId={currentShort.creatorUsername || currentShort.creatorId || currentShort.username}
                            username={currentShort.creatorUsername || currentShort.username}
                            className="text-white font-semibold text-base [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)] leading-tight"
                            wrapperClassName="text-base leading-tight"
                          >
                            {currentShort.displayName}
                          </BadgedName>
                        )}
                        <span className="text-white/70 text-sm [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)] truncate leading-tight">@{currentShort.creatorUsername || currentShort.username}{postAge && ` · ${postAge}`}</span>
                      </button>
                    </div>
                    <DuetCredit duetOf={currentShort.duetOf} className="mb-1.5" />
                    <ShortCaption key={currentShort.id} short={currentShort} variant="stacked" />
                    {desktopFeed && (currentShort as { soundtrackTitle?: string }).soundtrackTitle && (
                      <p className="scroller-sound"><Music2 aria-hidden="true" /><span>{(currentShort as { soundtrackTitle?: string }).soundtrackTitle}</span></p>
                    )}
                    <StitchAttribution key={`stitch-${currentShort.id}`} tokenId={currentShort.id} onNavigate={onClose} className="mt-2" />
                  </div>
                )}

                {!desktopFeed && <div
                  data-shorts-actions
                  data-on-media
                  className={cn(
                    "relative flex items-center justify-between px-4 pt-2",
                    chromeInert ? "pointer-events-none" : "pointer-events-auto",
                  )}
                >
                  {/* Views */}
                  <div className="flex items-center gap-1">
                    <Eye className="w-5 h-5 text-white drop-shadow-lg" />
                    <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{currentShort.views || '0'}</span>
                  </div>

                  {/* Tip */}
                  <button
                    data-tip-post={shortPostId}
                    onClick={() => leaveFullscreenThen(() => setShowTipModal(true))}
                    className="flex items-center gap-1"
                    aria-label={_copy("copy.a4245a3c4f56", { defaultValue: "Tip" })}
                  >
                    <TipGemIcon tipped={false} gift={postGift} className="w-5 h-5 drop-shadow-lg" />
                    <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(tipCount)}</span>
                  </button>

                  {/* Share */}
                  <button
                    onClick={() => leaveFullscreenThen(() => setSharePanelOpen(true))}
                    className="flex items-center gap-1"
                    aria-label={_copy("copy.29887a5ff984", { defaultValue: "Share" })}
                  >
                    <PostShareIcon className="w-5 h-5 text-white drop-shadow-lg" />
                    <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(displayShareCount)}</span>
                  </button>

                  {/* Comments, fullscreen only — windowed, the panel beside the
                      video already holds them, and that panel is gone here. */}
                  {isFullscreen && (
                    <button
                      onClick={() => { setCommentsInitialTab('replies'); setShowComments(v => !v); }}
                      className="flex items-center gap-1"
                      aria-label={_copy("copy.355f79f29d7d", { defaultValue: "Comments" })}
                    >
                      <MessageSquare className="w-5 h-5 text-white drop-shadow-lg" />
                      <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(currentShort.comments || 0)}</span>
                    </button>
                  )}

                  {/* Like — furthest right, like feed cards */}
                  <span className="relative flex items-center" {...likeTray.areaProps}>
                    <ReactionPicker
                      open={likeTray.open}
                      current={myReaction}
                      counts={localReactionCounts}
                      onSelect={(reaction) => { likeTray.close(); handleReaction(reaction); }}
                      onClose={likeTray.close}
                      align="right"
                      onShowInfo={canViewReactionInfo ? showReactionInfo : undefined}
                    />
                    <motion.button
                      onClick={() => {
                        // The click that ends a hold must not also cast a like.
                        if (likeTray.consumePress()) return;
                        handleVote();
                      }}
                      {...likeTray.buttonProps}
                      /* Same halo the tray puts on your pick — see ActionBar. */
                      className="flex items-center gap-1 select-none touch-none"
                      animate={justVoted ? { scale: [1, 1.3, 1] } : {}}
                      transition={{ duration: 0.3, ease: "easeOut" }}
                      aria-label={myReaction ? _copy("copy.a3156ed263d2", { defaultValue: "{{value1}}: hold to change your reaction", value1: reactionMeta(myReaction).label }) : _copy("copy.12b91b0ac5dd", { defaultValue: "{{value1}}: hold to react", value1: reactionMeta(heartTap ?? reactionForThumbTap(myReaction, localReactionCounts)).label })}
                      aria-haspopup="menu"
                      aria-expanded={likeTray.open}
                    >
                      {leadReaction && !thumbDown && !heartTap ? (
                        <span data-engaged-glyph className="w-5 h-5 flex items-center justify-center text-[1.05rem] leading-none drop-shadow-lg" aria-hidden="true">
                          <ReactionEmoji reaction={leadReaction} animate={leadReaction === myReaction} />
                        </span>
                      ) : (
                        <ThumbIcon heart={!!heartTap} down={thumbDown} nod={thumbMine} className={cn(
                          "w-5 h-5 drop-shadow-lg",
                          thumbMine ? (heartTap ? LIKED_HEART_CLASS : "fill-white text-white") : "text-white"
                        )} />
                      )}
                      <span className="text-xs font-medium text-white/70 [text-shadow:0_10px_8px_rgb(0_0_0/0.04),0_4px_3px_rgb(0_0_0/0.1)]">{formatCount(thumbCount)}</span>
                    </motion.button>
                  </span>
                </div>}
              </div>
              </>}
            </>
          )}

          {/* Fullscreen-only chrome. Everything below is a CHILD of the
              container that goes fullscreen — the side panels and the close
              button are siblings of it, so they cannot paint in the top layer
              and the immersive view has to carry its own. */}
          {!isMobile && isFullscreen && (
            <>
              {/* Prev / next over the video, replacing the side column. Wheel,
                  arrow keys and j/k all still work; this is the visible one.
                  Left, not right: the comments rail comes in from the right and
                  would sit straight on top of them. */}
              <div
                className={cn(
                  "absolute left-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-3 transition-opacity duration-300",
                  chromeHidden && "opacity-0", chromeInert && "pointer-events-none",
                )}
              >
                <button
                  onClick={goToPrev}
                  disabled={currentIndex === 0}
                  className="w-10 h-10 bg-black/40 backdrop-blur-[24px] border border-white/10 hover:bg-black/60 disabled:opacity-30 disabled:cursor-not-allowed rounded-xl flex items-center justify-center transition-colors"
                  aria-label={_copy("copy.ebb1fb9de107", { defaultValue: "Previous short" })}
                >
                  {mediaIcons ? <NextIcon className="w-5 h-5 text-white -rotate-90" /> : <ChevronUp className="w-5 h-5 text-white" />}
                </button>
                <button
                  onClick={goToNext}
                  disabled={currentIndex === shorts.length - 1}
                  className="w-10 h-10 bg-black/40 backdrop-blur-[24px] border border-white/10 hover:bg-black/60 disabled:opacity-30 disabled:cursor-not-allowed rounded-xl flex items-center justify-center transition-colors"
                  aria-label={_copy("copy.680029c7141b", { defaultValue: "Next short" })}
                >
                  {mediaIcons ? <NextIcon className="w-5 h-5 text-white rotate-90" /> : <ChevronDown className="w-5 h-5 text-white" />}
                </button>
              </div>

              {/* Comments as a rail over the video rather than beside it.
                  `data-shorts-scrollable` is what stops the window-level wheel
                  handler from turning a scroll through the thread into a jump
                  to the next short. */}
              <AnimatePresence>
                {showComments && postId && (
                  <motion.div
                    key="fullscreen-comments"
                    data-shorts-panel
                    data-shorts-scrollable
                    initial={{ x: '100%', opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: '100%', opacity: 0 }}
                    transition={SMOOTH_TRANSITION}
                    // Starts below the top control row on purpose: run it to
                    // `top-0` and it covers the mute and fullscreen buttons, so
                    // the only way back out of fullscreen is the Esc key.
                    className="absolute top-16 right-0 bottom-0 z-30 w-full max-w-[420px] flex flex-col bg-black/60 backdrop-blur-[24px] border-l border-t border-white/[0.08] rounded-tl-2xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-4 py-3 flex-shrink-0 border-b border-white/[0.08]">
                      <span className="text-white font-semibold text-sm">{_copy("copy.355f79f29d7d", { defaultValue: "Comments" })}</span>
                      <button
                        onClick={() => setShowComments(false)}
                        className="w-8 h-8 rounded-lg bg-white/[0.08] hover:bg-white/15 flex items-center justify-center transition-colors"
                        aria-label={_copy("copy.3530ee6dc03c", { defaultValue: "Close comments" })}
                      >
                        <X className="w-4 h-4 text-white/70" />
                      </button>
                    </div>
                    <div
                      className="flex-1 min-h-0 px-1 [&>div]:h-full [&>div]:min-h-0 [&>div]:max-h-none [&>div]:mt-0 [&>div]:p-0"
                      style={{ overscrollBehavior: 'contain' }}
                    >
                      <Suspense fallback={<CommentsLoading />}>
                        <CommentsSection
                          key={currentShort.id}
                          tokenId={currentShort.id}
                          onClose={() => setShowComments(false)}
                          initialTab={commentsInitialTab}
                          placeholder={t('comments.shortsPlaceholder', 'Say something…')}
                          embedded
                        />
                      </Suspense>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}

          {/* Mobile-only overlays - TikTok-style layout */}
          {isMobile && !isLiveSlide && (
            <>
              {/* Lower-area upward swipes restore through the carousel; a tap
                  outside the centre restores through handleVideoTap. */}

              {/* Animated overlay container */}
              {/* Only a deliberate clear fades the whole layer. The timed fade
                  is applied piece by piece (`autoFade`), so the scrubber stays
                  up, as the progress line always has, while the rest rests. */}
              <motion.div
                className="absolute inset-0 z-10 pointer-events-none"
                animate={{ opacity: (overlaysHidden || showComments) ? 0 : 1 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                {/* An open caption dims the video so it reads properly. A tap on
                    the dimmed video closes it again. */}
                <AnimatePresence>
                  {isDescriptionExpanded && !showComments && !chromeHidden && (
                    <motion.div
                      key="caption-dim"
                      data-keep-dark
                      className="absolute inset-0 bg-black/70 pointer-events-auto"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      onClick={() => setIsDescriptionExpanded(false)}
                    />
                  )}
                </AnimatePresence>

                {/* The creator row, caption, actions and player row belong to
                    their slide: they ride in with it from below (or above) on a
                    page change and follow the finger during a drag, instead of
                    swapping in over the old video while the next is still on
                    its way. Placed by the same value as the slide. */}
                <PagerSlide
                  key={currentShort?.id ?? currentIndex}
                  page={page}
                  index={currentIndex}
                  data-shorts-overlay-slide
                  className="absolute inset-0 pointer-events-none"
                >
                <motion.div className="absolute inset-0 pointer-events-none" style={{ y: dragOffset }}>
                {/* Bottom gradient overlay - fades from transparent to black */}
                {<div data-scroller-fade={scrollerPost ? "" : undefined} className={cn("absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none transition-opacity duration-[250ms] ease-out", autoHidden && "opacity-0")} />}
                
                {/* Bottom overlay stack — creator info + description, with the
                    action bar below as the bottommost element (feed-card style
                    horizontal row instead of the old side rail). The wrapper is
                    pointer-events-none and carries the bottom padding, so the
                    strip under the action row stays free for the timeline seek. */}
                {phoneStack(false)}
                </motion.div>
                </PagerSlide>
              </motion.div>
            </>
          )}
        </motion.div>

        {/* Mobile split comments panel - fills the bottom half when comments are
            open, with the shrunken video pinned above (Instagram-style).
            It slides on a transform at a fixed half height rather than growing
            from 0: a growing panel re-laid out the whole comment list on every
            frame, which is what made opening and closing judder. Same curve and
            duration as the player's height, so the sheet's top edge and the
            video's bottom edge stay together the whole way, both directions. */}
        {isMobile && (
          <AnimatePresence>
            {showComments && postId && (
              <motion.div
                key="mobile-comments-split"
                data-comment-sheet
                data-typing={commentsTall || undefined}
                data-shorts-panel
                {...commentsPullDismiss}
                data-shorts-scrollable
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={SMOOTH_TRANSITION}
                onAnimationComplete={(def) => {
                  if (def && typeof def === 'object' && 'y' in def && def.y === 0) setCommentsLanded(true);
                }}
                // Solid black, not black/60 + backdrop blur: the only thing
                // ever behind this panel is the viewer's own black floor, so
                // the blur drew nothing, yet it was re-run every frame of the
                // slide.
                className="absolute inset-x-0 bottom-0 h-[75%] flex flex-col overflow-hidden bg-black border-t border-white/[0.08] rounded-t-2xl z-30 will-change-transform"
              >
                {/* Grab handle. The tab row below carries the close button. */}
                <motion.div
                  className="relative h-5 flex items-center justify-center flex-shrink-0 cursor-grab active:cursor-grabbing"
                  style={{ touchAction: 'none' }}
                  onPanEnd={(event, info) => {
                    if ('pointerType' in event && event.pointerType === 'touch') return;
                    if (info.offset.y > 60 || info.velocity.y > 500) setShowComments(false);
                  }}
                >
                  <div className="h-1 w-10 rounded-full bg-white/25" />
                </motion.div>
                <div
                  className="flex-1 min-h-0 px-1 pb-[env(safe-area-inset-bottom)]"
                  style={{ touchAction: 'pan-y', overscrollBehavior: 'contain' }}
                >
                  {commentsLanded ? (
                    <Suspense fallback={<CommentsArriving />}>
                      <CommentsSection
                        key={currentShort.id}
                        tokenId={currentShort.id}
                        onClose={() => setShowComments(false)}
                        initialTab={commentsInitialTab}
                        placeholder={t('comments.shortsPlaceholder', 'Say something…')}
                      />
                    </Suspense>
                  ) : (
                    <CommentsArriving />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {/* Right Side Panel - Desktop Only: Creator info and comments.
            Fullscreen drops it — it is a sibling of the fullscreened container
            and could not paint there — and moves both onto the video instead. */}
        {!isMobile && !isFullscreen && (
          // A live slide has no post to describe or comment on.
          isLiveSlide ? null : desktopFeed ? (
            <>
              {actionRail(false, true)}
              {/* Docked to the right edge, full height; the video and its
                  actions slide left to stay centred in what is left. */}
              <AnimatePresence initial={false}>
                {showComments && postId && (
                  <motion.section key="scroller-thread" className={immersiveReel ? "im-reel-thread" : "scroller-thread"} data-shorts-scrollable
                    aria-label={_copy("copy.355f79f29d7d", { defaultValue: "Comments" })}
                    initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
                    transition={{ duration: 0.2, ease: [0.25, 0.8, 0.25, 1] }}>
                    <header className="scroller-thread-head">
                      <h2>{t('comments.panelCount', { count: currentShort.comments || 0, formatted: formatCount(currentShort.comments || 0) })}</h2>
                      <button className="scroller-dismiss" onClick={() => setShowComments(false)}
                        aria-label={_copy("copy.3530ee6dc03c", { defaultValue: "Close comments" })}><X /></button>
                    </header>
                    <div className="min-h-0 flex-1 [&>div]:h-full [&>div]:max-h-none">
                      <Suspense fallback={<CommentsLoading />}>
                        <CommentsSection key={currentShort.id} tokenId={currentShort.id}
                          onClose={() => setShowComments(false)} initialTab={commentsInitialTab}
                          placeholder={t('comments.shortsPlaceholder', 'Say something…')} embedded />
                      </Suspense>
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </>
          ) : <div className="w-[268px] lg:w-[320px] h-full py-4 flex flex-col">
            {/* Creator Info - Top */}
            <div data-shorts-panel className="bg-zinc-900/50 rounded-2xl p-3 lg:p-4 mb-3 relative">
              <div className="absolute top-3 right-3 lg:top-4 lg:right-4 flex items-center gap-1.5">
                <motion.button
                  onClick={() => toggleBookmark()}
                  disabled={isBookmarkLoading}
                  className="w-8 h-8 bg-white/[0.08] hover:bg-white/15 rounded-lg flex items-center justify-center transition-colors"
                  animate={isBookmarked ? { scale: [1, 1.2, 1] } : {}}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  aria-label={_copy("copy.1bac4007880b", { defaultValue: "Bookmark" })}
                >
                  <Bookmark className={cn("w-4 h-4", isBookmarked ? "fill-yellow-500 text-yellow-500" : "text-white/60")} />
                </motion.button>
                <button
                  onClick={() => { openPostInfo(navigate, currentShort.id); onClose(); }}
                  className="w-8 h-8 bg-white/[0.08] hover:bg-white/15 rounded-lg flex items-center justify-center transition-colors"
                  aria-label={_copy("copy.8ec595494efe", { defaultValue: "Post info" })}
                >
                  <Info className="w-4 h-4 text-white/60" />
                </button>
              </div>
              <button
                onClick={() => handleNavigateToProfile()}
                className="flex items-center gap-2 lg:gap-3 w-full text-left pr-20"
              >
                <Avatar className="w-10 h-10 lg:w-12 lg:h-12 border-2 border-white/20 flex-shrink-0" key={currentShort.avatar || currentShort.id}>
                  <AvatarImage src={currentShort.avatar} alt={currentShort.creatorUsername || currentShort.username} />
                  <AvatarFallback data-keep-dark className="bg-zinc-700 text-white font-medium">{initialOf(currentShort.creatorUsername || currentShort.username)}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col flex-1 min-w-0">
                  {currentShort.displayName && (
                    <BadgedName
                      address={currentShort.creatorId}
                      lookupId={currentShort.creatorUsername || currentShort.creatorId || currentShort.username}
                      username={currentShort.creatorUsername || currentShort.username}
                      className="text-white font-semibold text-sm lg:text-base hover:underline"
                      wrapperClassName="text-sm lg:text-base"
                    >
                      {currentShort.displayName}
                    </BadgedName>
                  )}
                  <span className="text-white/60 text-xs lg:text-sm truncate">@{currentShort.creatorUsername || currentShort.username}</span>
                </div>
              </button>
              <DuetCredit duetOf={currentShort.duetOf} className="mb-1.5" />
              <ShortCaption key={currentShort.id} short={currentShort} variant="stacked" />
              <StitchAttribution key={`stitch-${currentShort.id}`} tokenId={currentShort.id} onNavigate={onClose} className="mt-2" />
              {/* No follow button on your own post. While the answer is out the
                  button keeps its place unseen and fades in, instead of a
                  pulsing loading box that blinked on every slide. */}
              {!isOwnShort && (() => {
                const checking = !!currentShort.creatorId && followCheckingCreators.has(currentShort.creatorId);
                return (
                  <button
                    onClick={handleFollow}
                    disabled={checking || isCreatorFollowed(currentShort.creatorId)}
                    aria-hidden={checking || undefined}
                    className={cn(
                      'w-full mt-3 bg-white/10 backdrop-blur-sm text-white text-xs lg:text-sm font-semibold px-4 py-2 rounded-xl border border-white/20 hover:bg-white/20 transition-[opacity,background-color] duration-200 disabled:cursor-not-allowed',
                      checking ? 'opacity-0' : isCreatorFollowed(currentShort.creatorId) ? 'opacity-50' : 'opacity-100',
                    )}
                  >
                    {isCreatorFollowed(currentShort.creatorId) ? _copy("copy.ec7a1a6ce401", { defaultValue: "Following" }) : _copy("copy.641d1ef657bd", { defaultValue: "Follow" })}
                  </button>
                );
              })()}
            </div>

            {/* Desktop: Inline comments */}
            <div
              data-shorts-panel
              data-shorts-scrollable
              className="flex-1 bg-zinc-900/50 rounded-2xl p-3 lg:p-4 flex flex-col min-h-0 overflow-hidden"
            >
          <div className="flex-1 min-h-0 [&>div]:h-full [&>div]:min-h-0 [&>div]:max-h-none [&>div]:mt-0 [&>div]:p-0">
                {/* Keyed on the short: this panel stays mounted while the reader
                    scrolls, so without a fresh section the half-written reply,
                    its target and every optimistic row from one short carried
                    into the next — and a reply could post there under the
                    previous short's parent. */}
                <Suspense fallback={<CommentsLoading />}>
                  <CommentsSection
                    key={currentShort.id}
                    tokenId={currentShort.id}
                    onClose={() => {}}
                    initialTab={commentsInitialTab}
                    placeholder={t('comments.shortsPlaceholder', 'Say something…')}
                    embedded
                  />
                </Suspense>
              </div>
            </div>
          </div>
        )}
      </div>

      {mini.minimized && <div data-shorts-mini-controls>
        <button className="absolute inset-0" onClick={mini.restore} aria-label={_copy('copy.a76e13b98392', { defaultValue: 'Restore' })} />
        <div className="absolute top-1 right-1 flex gap-1">
          <button className={VIEWER_CONTROL} onClick={() => setIsPaused(value => !value)} aria-label={isPaused ? _copy('copy.436e61016e26', { defaultValue: 'Play' }) : _copy('copy.858e4ba7a29f', { defaultValue: 'Pause' })}>
            {isPaused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
          </button>
          <button className={VIEWER_CONTROL} onClick={onClose} aria-label={_copy('copy.7d9eb7acb13e', { defaultValue: 'Close' })}><X className="w-5 h-5" /></button>
        </div>
      </div>}

      {(desktopFeed || (isMobile && !isLiveSlide && !showComments && !isFullscreen && !mini.minimized && !chromeHidden)) && scrollerHeader}
      {/* Mobile top header controls - TikTok style - animated with chromeHidden.
          A live slide is the stream's own room, with its own close and sound. */}
      {!scrollerHeader && isMobile && !isLiveSlide && (
        // Its own layer above the video. Mid-fade, opacity turns this wrapper
        // into a stacking context at the page's level, and the buttons' z-20
        // stopped counting: the playing video's slot (z-2) sat on top of them,
        // so a tap on Back while the chrome faded in or out hit the video.
        <motion.div
          // Photos letterbox on white in the light themes, videos on black.
          data-keep-dark={!currentShort?.imageUrls?.length || undefined}
          className={cn("absolute inset-0 z-20 pointer-events-none", !(chromeInert || showComments) && "[&>*]:pointer-events-auto")}
          animate={{ opacity: (chromeHidden || showComments) ? 0 : 1 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          {/* A soft shade in the corner so the bare Back arrow reads on a
              white picture too; it fades out with no visible edge. */}
          <div aria-hidden="true" data-shorts-back-shade
            className="!pointer-events-none absolute left-0 top-0 h-40 w-40 bg-[radial-gradient(circle_at_0_0,rgb(0_0_0/0.28),rgb(0_0_0/0.12)_40%,transparent_70%)]" />
          {/* Back button - top left: a bare icon like the action row, with a
              full 44px touch target. */}
          <button
            onClick={onClose}
            style={watch ? { top: 'calc(env(safe-area-inset-top, 0px) + 6px)', background: 'rgb(0 0 0 / 45%)', borderRadius: '50%' } : undefined}
            className="absolute top-3 left-3 z-20 flex h-11 w-11 items-center justify-center text-white"
            aria-label={_copy('copy.7d9eb7acb13e', { defaultValue: 'Close' })}
          >
            {watch ? <X className="size-6" /> : <ArrowLeft className="w-6 h-6 text-white [filter:var(--viewer-icon-edge)]" />}
          </button>
          {watch && !currentShort?.gated && (
            <button className="absolute left-16 top-3 z-20 grid size-11 place-items-center rounded-full bg-black/45 text-white"
              style={{ top: 'calc(env(safe-area-inset-top, 0px) + 6px)' }}
              aria-label={t('copy.3fbf2e193b76')} onClick={mini.minimize}>
              <NextIcon className="size-6 rotate-90" />
            </button>
          )}
          
          {(!watch || phoneVideo) && (
            <div className="absolute right-3 z-20 flex items-center" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 6px)' }}>
              {phoneVideo && isOwnShort && canBoostCurrent && (
                <button onClick={() => setShowBoostModal(true)} className={phoneControl} aria-label={t('postOptions.boostPost')} data-viewer-boost>
                  <Power className="size-5" />
                </button>
              )}
              <PostShopButton tokenId={currentShort?.id} className="flex h-11 w-11 items-center justify-center text-white" iconClassName="w-6 h-6 text-white [filter:var(--viewer-icon-edge)]" />
              {(side || overBar) && !phoneVideo && <button
                onClick={handleSpeakerClick}
                className="flex h-11 w-11 items-center justify-center text-white"
                aria-label={speakerSilent ? _copy("copy.ce4ee4efc5e3", { defaultValue: "Unmute" }) : _copy("copy.8dd6857baf02", { defaultValue: "Mute" })}
                data-shorts-sound-top
              >
                {speakerSilent ? <VolumeX className="w-6 h-6 text-white [filter:var(--viewer-icon-edge)]" /> : <Volume2 className="w-6 h-6 text-white [filter:var(--viewer-icon-edge)]" />}
              </button>}
              <button
                onClick={() => setShareSheetOpen(true)}
                className="flex h-11 w-11 items-center justify-center text-white"
                aria-label={t('feedView.more')}
                data-shorts-more-top
              >
                <MoreHorizontal className="w-6 h-6 rotate-90 text-white [filter:var(--viewer-icon-edge)]" />
              </button>
            </div>
          )}
          {/* The player's own buttons live in the bottom stack (see `phoneStack`). */}
        </motion.div>
      )}

      {/* The desktop feed has its own Home control. */}
      {!isMobile && (!desktopFeed || immersiveReel) && (
        <button
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-0 right-0 w-10 h-10 flex items-center justify-center text-white/80 hover:text-white z-20 transition-colors"
        >
          <X className="w-5 h-5 text-white" />
        </button>
      )}

      {/* Options Drawer — mirrors the main-feed post card's three-dot menu. */}
      <ShareToDmModal
        open={shareToDmOpen}
        onOpenChange={setShareToDmOpen}
        url={viewerShareUrl(window.location.origin + postSharePath(currentShort.id, currentShort.articleSlug))}
      />
      <Drawer open={shareSheetOpen || !!filtersOpen} onOpenChange={open => { if (!open) closeOptions(); }}>
        {/* On desktop a centred column under the player, not a sheet across the whole window. */}
        <DrawerContent data-hold-glass glass={!scrollerHeader} hideHandle={false} handleClassName={scrollerHeader ? undefined : 'md:hidden'}
          className={scrollerHeader ? 'scroller-drawer' : 'px-4 pb-6 md:left-[calc(50%_-_15rem)] md:right-auto md:w-[30rem]'}>
          {scrollerHeader ? (
            <DrawerHeader className="scroller-drawer-head shrink-0">
              <DrawerTitle className="sr-only">{t('postOptions.options')}</DrawerTitle>
              {!isLiveSlide && (
                <button type="button" aria-pressed={!filtersOpen} onClick={() => {
                  onClose();
                  setShareSheetOpen(true);
                }}>{t('feedView.untitled')}</button>
              )}
              <button type="button" aria-pressed={!!filtersOpen} onClick={() => {
                setShareSheetOpen(false);
                onFeedMenu?.();
              }}>{t('explorePage.filters')}</button>
              <button type="button" data-drawer-close onClick={closeOptions} aria-label={t('common.close')}><X /></button>
            </DrawerHeader>
          ) : (
          <DrawerHeader className="relative shrink-0 pl-0 pb-2">
            <DrawerTitle className="text-white">{_copy("copy.d0db8b5e364b", { defaultValue: "Options" })}</DrawerTitle>
          </DrawerHeader>
          )}
          {/* The list scrolls under its header, so the header always pulls the drawer. */}
          <div data-drawer-scroll className="min-h-0 flex-auto overflow-y-auto [touch-action:pan-y]">
          {filtersOpen || isLiveSlide ? feedOptions : (
          <div data-menu-rows className="flex flex-col gap-1">
            {onBrowse && <button type="button" className="flex items-center gap-3 p-3" onClick={() => { closeOptions(); onBrowse(); }}>
              <ReelFilter className="size-5" />{t('explorePage.filters')}
            </button>}
            {scrollerHeader && (
              <div className="scroller-shortcuts">
                <button type="button" aria-pressed={thumbMine}
                  onClick={() => { closeOptions(); handleVote(); }}>
                  <ThumbIcon heart nod={thumbMine} down={thumbDown} />{t('reactionInfo.labels.like')}
                </button>
                <button type="button" onClick={() => { closeOptions(); setCommentsInitialTab('replies'); setShowComments(true); }}>
                  <MessageSquare />{_copy("copy.355f79f29d7d", { defaultValue: "Comments" })}
                </button>
                <button type="button" onClick={handleCopyLink}>
                  <Link />{_copy("copy.d9a664a0310b", { defaultValue: " Copy link" })}
                </button>
                <button type="button" onClick={() => { closeOptions(); setShowTipModal(true); }}>
                  <Gem />{_copy("copy.a4245a3c4f56", { defaultValue: "Tip" })}
                </button>
              </div>
            )}
            {isMobile && (
              <button type="button" role="switch" aria-checked={preferSide} onClick={toggleLayout}
                className="flex w-full items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left">
                <MoreHorizontal className={cn("w-5 h-5", preferSide && "rotate-90")} />
                <span className="flex-1">{t('shortsLayout.side')}</span>
                <span aria-hidden className={cn('relative h-5 w-9 rounded-full transition-colors', preferSide ? 'bg-white' : 'bg-white/20')}>
                  <span className={cn('absolute top-0.5 h-4 w-4 rounded-full transition-all', preferSide ? 'left-[18px] bg-black' : 'left-0.5 bg-white')} />
                </span>
              </button>
            )}
            {/* The player's own buttons, as on a video in the feed: loop,
                speed, subtitles, picture in picture, full screen, sound. The
                toggles keep the menu open so you can see what changed. */}
            {playableVideo && (
              <div data-shorts-player-rows className="flex flex-col gap-1 border-b border-white/10 pb-1 mb-1">
                <QualityRows video={activePlayer()} />
                <button
                  type="button"
                  role="switch"
                  aria-checked={isLooping}
                  onClick={() => {
                    const next = !isLooping;
                    const player = activePlayer();
                    if (player) player.loop = next;
                    vpSetIsLooping(next);
                  }}
                  className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
                >
                  <Repeat2 className="w-5 h-5" />
                  <span className="flex-1">{isLooping ? _copy("copy.2e68f91aef20", { defaultValue: "Loop on" }) : _copy("copy.daee48e3d2b7", { defaultValue: "Loop off" })}</span>
                  <span aria-hidden className={cn('relative h-5 w-9 rounded-full transition-colors', isLooping ? 'bg-white' : 'bg-white/20')}>
                    <span className={cn('absolute top-0.5 h-4 w-4 rounded-full transition-all', isLooping ? 'left-[18px] bg-black' : 'left-0.5 bg-white')} />
                  </span>
                </button>
                <button type="button" onClick={cycleSpeed} className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left">
                  <span className="flex w-5 justify-center text-[11px] font-bold">{formatRate(playbackRate)}x</span>
                  <span className="flex-1">{_copy("copy.afec2b22114c", { defaultValue: "Playback speed" })}</span>
                  <span className="text-sm text-white/60 tabular-nums">{formatRate(playbackRate)}x</span>
                </button>
                {!!captionSlot && (
                  <button
                    type="button"
                    onClick={() => {
                      setShareSheetOpen(false);
                      // Keep the same CC trigger mounted when the drawer closes.
                      window.setTimeout(() => captionSlot.querySelector<HTMLButtonElement>('button')?.click(), 320);
                    }}
                    className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
                  >
                    <Captions className="w-5 h-5" />{_copy("copy.0ee695bdeb26", { defaultValue: "Subtitles" })}
                  </button>
                )}
                {document.pictureInPictureEnabled && !currentShort.gated && (
                  <button
                    type="button"
                    onClick={() => {
                      setShareSheetOpen(false);
                      const player = activePlayer();
                      if (player) void player.requestPictureInPicture().catch(() => {});
                    }}
                    className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
                  >
                    <PictureInPicture2 className="w-5 h-5" />{_copy("copy.c49677dc5ccd", { defaultValue: "Picture in picture" })}
                  </button>
                )}
                <button type="button" onClick={() => { setShareSheetOpen(false); toggleFullscreen(); }} className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left">
                  {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
                  {isFullscreen ? _copy("copy.37fd4e355ba3", { defaultValue: "Exit fullscreen" }) : _copy("copy.4a56b3cb6008", { defaultValue: "Enter fullscreen" })}
                </button>
              </div>
            )}
            {(playableVideo || ((scrollerHeader || overBar) && !!currentShort.soundtrackUrl)) && (
              <div className={scrollerHeader ? 'scroller-volume' : 'contents'}>
                <button type="button" onClick={handleSpeakerClick} className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left">
                  {speakerSilent ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                  {speakerSilent ? _copy("copy.ce4ee4efc5e3", { defaultValue: "Unmute" }) : _copy("copy.8dd6857baf02", { defaultValue: "Mute" })}
                </button>
                {scrollerHeader && (
                  <input type="range" min="0" max="1" step="0.01" data-vaul-no-drag
                    aria-label={t('videoPlayer.volume')} value={speakerSilent ? 0 : shortsVolume}
                    onChange={event => setShortsVolume(event.currentTarget.valueAsNumber)} />
                )}
              </div>
            )}
            {playableVideo && !currentShort.gated
              && !downloadGate.isGated && !currentShort.spoilerText
              && visibility === 'public' && (!currentShort.visibility || currentShort.visibility === 'public') && (
              <RemixMenuItems source={{ videoUrl: currentShort.videoUrl, sourceUrl: `https://riftn.com/app/post/${currentShort.id}`,
                title: currentShort.title || 'Video', creator: currentShort.creatorUsername || currentShort.username,
                tokenId: String(currentShort.id), creatorAddress: currentShort.creatorId, quotePolicy: currentShort.quotePolicy }}
                isOwner={!!isOwnShort}
                onStart={() => { setIsPaused(true); setShareSheetOpen(false); onClose(); }} />
            )}
            {/* Bookmark / pin / post info — the same three the feed card's
                menu and action bar carry. */}
            {playableVideo && !downloadGate.isGated && (
              <button onClick={() => {
                setShareSheetOpen(false);
                setIsPaused(true);
                void downloadVideo({ url: currentShort.videoUrl, title: currentShort.title || "video", username: currentShort.creatorUsername || currentShort.username, avatarUrl: cdnImageSource(currentShort.avatar), postId: currentShort.id, thumbnail: currentShort.thumbnail || null });
              }} className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left">
                <Download className="w-5 h-5" /> {t("postOptions.download")}
              </button>
            )}
            {playableVideo && !currentShort.gated && !downloadGate.isGated && (
              <CastMenuItem
                onBeforeCast={() => setShareSheetOpen(false)}
                onCasting={() => setIsPaused(true)}
                getSource={() => {
                  const pageVideo = visibleVideo('video.shorts-inline-video');
                  return {
                    url: currentShort.videoUrl,
                    title: currentShort.title,
                    poster: currentShort.thumbnail,
                    startAt: pageVideo?.currentTime,
                    pageVideo,
                  };
                }}
              />
            )}
            <PostUtilityMenuItems
              postId={currentShort.id}
              tokenId={parseInt(currentShort.id, 10) || undefined}
              isOwnPost={isOwnShort}
              onBeforeNavigate={() => { setShareSheetOpen(false); onClose(); }}
            />
            <button
              onClick={() => openAfterOptions('report')}
              className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
            >
              <Flag className="w-5 h-5" />{_copy("copy.5d0faf6c887c", { defaultValue: " Report" })}</button>
            <button
              onClick={() => { setShareSheetOpen(false); setCommentsInitialTab('reposts'); setShowComments(true); }}
              className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
            >
              <Repeat2 className="w-5 h-5" />{_copy("copy.3c6161e34023", { defaultValue: " See engagements" })}</button>
            {!isOwnShort && currentShort?.creatorId && !isCreatorFollowed(currentShort.creatorId) && (
              <button
                onClick={handleFollow}
                className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left disabled:opacity-50"
              >
                <UserPlus className="w-5 h-5" />{_copy("copy.641d1ef657bd", { defaultValue: "Follow" })}</button>
            )}
            {!isOwnShort && currentShort?.creatorId && isCreatorFollowed(currentShort.creatorId) && (
              <button
                disabled
                className="flex items-center gap-3 px-4 py-3 text-zinc-400 rounded-xl text-left cursor-default"
              >
                <UserCheck className="w-5 h-5" />{_copy("copy.56a12e72f40d", { defaultValue: " Following" })}</button>
            )}
            {!isOwnShort && (
              <button
                onClick={() => {
                  if (!walletAddress) { openLoginModal(); return; }
                  if (!currentShort?.creatorId) return;
                  blockAuthor(currentShort.creatorId, currentShort.displayName || currentShort.creatorUsername || undefined);
                }}
                className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
              >
                <Ban className="w-5 h-5" />{_copy("copy.eb326e0e85cf", { defaultValue: " Block creator" })}</button>
            )}
            {!isOwnShort && canGiftBoost && canBoostCurrent && (
              <button
                onClick={() => openAfterOptions('boost')}
                className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
              >
                <Gift className="w-5 h-5" /> {t('postOptions.giftBoost', { defaultValue: 'Gift a boost' })}
              </button>
            )}
            <ModeratorDeleteRow isOwn={isOwnShort} tokenId={currentShort?.id} onSelect={() => openAfterOptions('delete')} />
            {isOwnShort && (
              <>
                <div className="border-t border-white/10 my-1" />
                <button
                  type="button"
                  onClick={() => { closeOptions(); navigate(`/app/post/${currentShort.id}/info?edit=1`); onClose(); }}
                  className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
                >
                  <Pencil className="w-5 h-5" /> {t('postOptions.editPost', 'Edit post')}
                </button>
                {canBoostCurrent && (
                  <button
                    onClick={() => openAfterOptions('boost')}
                    className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
                  >
                    <ThemedIcon icon="superpowers" alt="" className="w-5 h-5 object-contain" /> {t('postOptions.boostPost')}
                  </button>
                )}
                <button
                  onClick={async () => {
                    const next: TokenVisibility = visibility === 'public' ? 'private' : 'public';
                    try {
                      await updateTokenVisibility(currentShort.id, next);
                      setVisibility(next);
                      toast.success(next === 'private' ? _copy("copy.bc3aabd76a18", { defaultValue: "Post set to private" }) : _copy("copy.30a9e349befb", { defaultValue: "Post set to public" }));
                    } catch { toast.error(_copy("copy.67ca6fcb8233", { defaultValue: "Couldn't update visibility" })); }
                  }}
                  className="flex items-center gap-3 px-4 py-3 text-white hover:bg-white/10 rounded-xl transition-colors text-left"
                >
                  {visibility === 'public' ? <EyeOff className="w-5 h-5" /> : <PublicIcon className="w-5 h-5" />}
                  {visibility === 'public' ? _copy("copy.ffab73178509", { defaultValue: "Make private" }) : _copy("copy.24139936d627", { defaultValue: "Make public" })}
                </button>
                <button
                  onClick={() => openAfterOptions('delete')}
                  className="flex items-center gap-3 px-4 py-3 text-red-400 hover:bg-white/10 rounded-xl transition-colors text-left"
                >
                  <Trash2 className="w-5 h-5" />{_copy("copy.3534d686f23a", { defaultValue: " Delete" })}</button>
              </>
            )}
          </div>
          )}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Share, as in the app's share sheet: repost, quote, Moment, message,
          link, WhatsApp, the device's own sheet and the embed code. Everything
          else stays in the ⋯ options, so no action is in both. */}
      <Drawer open={sharePanelOpen} onOpenChange={setSharePanelOpen}>
        <DrawerContent scrollable glass className="px-4 pb-6 md:left-[calc(50%_-_15rem)] md:right-auto md:w-[30rem]">
          <DrawerHeader className="relative pl-0 pb-2">
            <DrawerTitle className="text-white">{t('postOptions.share')}</DrawerTitle>
          </DrawerHeader>
          <div data-menu-rows data-shorts-share-panel className="flex flex-col gap-1">
            {isReposted || shortIsPublic ? (
              <button data-shorts-repost={isReposted ? 'undo' : 'repost'} onClick={() => { setSharePanelOpen(false); if (!walletAddress) { openLoginModal(); return; } void handleRepost(); }} className={SHARE_ROW}>
                <Repeat2 className="w-5 h-5" />{isReposted ? t('postStage.undoRepost') : t('copy.f4fd9adb8f2d')}
              </button>
            ) : (
              <p className="px-4 py-3 text-sm text-white/70">{t('postVisibility.noRepost')}</p>
            )}
            {canQuote && (
              <button onClick={() => { setSharePanelOpen(false); handleQuote(); }} className={SHARE_ROW}>
                <Quote className="w-5 h-5" />{t('copy.eb4cdebd82bf')}
              </button>
            )}
            {canMomentShort && /^\d+$/.test(String(currentShort.id)) && (
              <button data-share-to-moment onClick={() => {
                setSharePanelOpen(false);
                onClose();
                const open = () => useStoriesStore.getState().openPostMoment(Number(currentShort.id));
                if (isAuthenticated) open();
                else openLoginModal({ then: open });
              }} className={SHARE_ROW}>
                <MomentAdd className="w-5 h-5" />{t('stories.shareToMoment')}
              </button>
            )}
            {shortIsPublic && (
              <button onClick={() => {
                setSharePanelOpen(false);
                if (!walletAddress) { openLoginModal(); return; }
                setShareToDmOpen(true);
              }} className={SHARE_ROW}>
                <Send className="w-5 h-5" />{t('copy.20e392c29da3')}
              </button>
            )}
            <button onClick={() => { setSharePanelOpen(false); handleCopyLink(); }} className={SHARE_ROW}>
              <Link className="w-5 h-5" />{t('copy.724e78a3254c')}
            </button>
            {!currentShort.gated && canScreenshotPost(currentShort) && /^\d+$/.test(String(currentShort.id)) && (
              <button data-shorts-screenshot onClick={() => { setSharePanelOpen(false); openPostShot({ tokenId: currentShort.id }); }} className={SHARE_ROW}>
                <Camera className="w-5 h-5" />{t('postShot.post', 'Screenshot post')}
              </button>
            )}
            <button onClick={() => {
              setSharePanelOpen(false);
              const url = viewerShareUrl(window.location.origin + postSharePath(currentShort.id, currentShort.articleSlug));
              trackShare('whatsapp', { kind: 'post' });
              window.open(`https://wa.me/?text=${encodeURIComponent(url)}`, '_blank', 'noopener,noreferrer');
            }} className={SHARE_ROW}>
              <MessageSquare className="w-5 h-5" />{t('copy.6a40edf1fc87')}
            </button>
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button onClick={() => {
                setSharePanelOpen(false);
                const url = viewerShareUrl(window.location.origin + postSharePath(currentShort.id, currentShort.articleSlug));
                navigator.share({ title: currentShort.title || undefined, url })
                  .then(() => trackShare('native', { kind: 'post' }))
                  .catch(() => {});
              }} className={SHARE_ROW}>
                <PostShareIcon className="w-5 h-5" />{t('communities.shareLink')}
              </button>
            )}
            {shortIsPublic && /^\d+$/.test(String(currentShort.id)) && (
              <button onClick={() => { setSharePanelOpen(false); copyPostEmbedCode(currentShort.id, t); }} className={SHARE_ROW}>
                <Code className="w-5 h-5" />{t('postOptions.copyEmbedCode')}
              </button>
            )}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Tip Modal */}
      <TipModal
        open={showTipModal}
        onOpenChange={setShowTipModal}
        creatorAddress={currentShort?.creatorId || ''}
        creatorName={currentShort?.creatorUsername || currentShort?.username || ''}
        tokenId={currentShort?.id}
        context="post"
      />

      {/* Boost Modal — mounted only while open. */}
      {showBoostModal && (
        <Suspense fallback={null}>
          <BoostModal
            open={showBoostModal}
            onOpenChange={setShowBoostModal}
            tokenId={boostTokenId}
            postTitle={currentShort?.title ?? ''}
          />
        </Suspense>
      )}

      {/* Report Modal */}
      <ReportModal
        open={showReportModal}
        onOpenChange={setShowReportModal}
        tokenId={currentShort?.id}
        contentType="video"
      />

      {/* Delete Modal — own shorts only */}
      <DeletePostModal
        moderator={!isOwnShort}
        open={showDeleteModal}
        onOpenChange={setShowDeleteModal}
        tokenId={currentShort?.id || ''}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
          onClose();
        }}
      />

      {canViewReactionInfo && reactionInfoOpen && (
        <ReactionInfoDrawer
          open={reactionInfoOpen}
          onOpenChange={setReactionInfoOpen}
          tokenId={currentShort.id}
        />
      )}
    </motion.div>,
    document.body,
  );
}
