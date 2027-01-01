import { isAutoLiveTitle } from '@/lib/live-title';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { QuotedPostEmbed, RemovedQuoteNotice } from './QuotedPostEmbed';
import { CharCount } from '@/components/ui/CharCount';
import { usePostMenuContext } from '@/lib/post-menu';
import { externalPlaylist } from '@/lib/external-playlist';
import { rewindEndedVideo } from '@/lib/browser-playback-recovery';
import { hasStreamEnded } from '@/lib/live-status';
import { livePhonePicture } from '@/lib/media-url';
import { getStreamMomentTokenId } from '@/lib/moment-share';
import { canScreenshotPost } from '@/lib/post-shot';
import Minimize from "@/components/ui/cut-icons/exit-fullscreen";
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft, draftIdentity } from '@/hooks/use-surface-draft';
import { tokenLabel } from '@/lib/token-label';
/**
 * Live Stream Card Component
 * ==========================
 * Displays a live stream with video player and "stream ended" fallback state.
 * Wired to Riftn API for likes, gifts, ending streams, and activity logs.
 */

import { lazy, Suspense, useState, useCallback, useRef, useEffect, useMemo, useLayoutEffect } from 'react';
import { getNFTInfo } from '@/lib/api/dehub/feed';
import { useFeedFrameAspect } from '@/hooks/use-feed-frame-aspect';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { fitReplayPoster, rememberLiveAspect, rememberVideoAspect, streamPostAspect, THIN_MIN_RATIO, useLiveShape, useMediaAspect } from '@/hooks/use-media-aspect';
import { useLiveReplay } from '@/hooks/use-live-replay';
import { SEEK_JUMP_SECONDS } from '@/lib/video-hold-gestures';
import { useLiveTapGestures, type LiveSeekFlash } from '@/hooks/use-live-tap-gestures';
import { useFeedPlaybackAllowed, useLivePlaybackAllowed, visualActivity } from '@/lib/visual-activity';
import { canPictureInPicture, catchUpToLiveEdge, onReturnToTab, togglePictureInPicture, useAutoPictureInPicture } from '@/lib/live-background';
import { usePictureInPicture } from '@/hooks/use-picture-in-picture';
import { isVideoInPictureInPicture, releaseAfterPictureInPicture } from '@/lib/picture-in-picture';
import { useVideoFullscreen } from '@/hooks/use-video-fullscreen';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
import { useKeyboardOpen, useVisualViewportBox } from '@/hooks/use-keyboard-open';
import { useDarkSurface } from '@/contexts/ThemeContext';
import { AppState } from '@/components/app/AppState';
import { LiveBufferRing } from '@/components/app/live/LiveBufferRing';
import {
  claimMediaSession,
  releaseMediaSession,
  setMediaSessionPlaying,
} from '@/lib/media-session';
import { useLocation, useNavigate } from 'react-router-dom';
import MoreVertical from "@/components/ui/cut-icons/morevertical";
import VideoIcon from "@/components/ui/cut-icons/video";
import CheckIcon from "@/components/ui/cut-icons/check";
import { Heart, StopCircle, Activity, Loader2, ChevronDown, Headphones, Eye, EyeOff, Columns2 } from "lucide-react";
import AssistantNavIcon from "@/components/ui/AssistantNavIcon";
import Flag from "@/components/ui/cut-icons/report";
import Ban from "@/components/ui/cut-icons/blocked";
import Volume2 from "@/components/ui/cut-icons/volume";
import VolumeX from "@/components/ui/cut-icons/mute";
import Maximize from "@/components/ui/cut-icons/fullscreen";
import MessageSquare from "@/components/ui/cut-icons/messages";
import EffectsIcon from "@/components/ui/cut-icons/superpowers";
import { personPath } from '@/lib/profile-path';
import { usesFx } from '@/lib/live-overlay/fx/kinds';
import { setStreamEffects, useStreamEffects } from '@/lib/live-overlay/stream-effects';
import PictureInPicture2 from "@/components/ui/cut-icons/picture-in-picture";
import Gift from "@/components/ui/cut-icons/gifts";
import Info from "@/components/ui/cut-icons/information";

import Bell from "@/components/ui/cut-icons/alerts";
import Play from "@/components/ui/cut-icons/play";
import ReelFilter from "@/components/ui/cut-icons/filter";
import Bookmark from "@/components/ui/cut-icons/save";
import Gem from "@/components/ui/cut-icons/diamond";

import { useTranslation as useI18n } from 'react-i18next';
import { cn } from '@/lib/utils';
// Type-only: the hls.js runtime (~400 kB raw) loads dynamically at attach time
// so it stays out of the eager feed-card path (see the playback effect below).
import type Hls from 'hls.js';
import { startupFailover } from '@/lib/live/startup-failover';
import { PostFollowIcon } from '@/components/app/cards/PostFollowIcon';
import { CardHeader } from './CardHeader';
import { PostHeaderOptionsButton } from './PostHeaderOptionsButton';
import { ActionBar } from './ActionBar';
import { VideoVolumeControl } from '@/components/app/video/VideoVolumeControl';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { LiveCaptionsButton, LiveCaptionsLayer } from '@/components/app/live/LiveCaptions';
import { useMediaVolume, setVolume as vpSetVolume } from '@/lib/video-preferences';
import { CommentsWrapper } from './CommentsWrapper';
import { LiveEndedMedia } from './LiveEndedMedia';
import { isPrivateLiveShut } from '@/lib/api/dehub/private-live';
import { PrivateLiveCover } from '../live/private/PrivateLiveCover';
import { StreamShopPinnedCard } from '../live/StreamShop';
import { rememberVisitorMute, useVisitorLiveSound } from '@/hooks/use-visitor-live-sound';
import { ImmersiveLiveChrome } from '../live/ImmersiveLiveChrome';
import { LiveAudienceProfileContext } from '../live/live-audience-profile';
import { PASS_THROUGH_STYLE, VERTICAL_FRAME_STYLE, VERTICAL_WINDOW_STYLE, verticalCropStyle, type VerticalCrop } from '@/lib/live-overlay/vertical-crop';
import { LiveClearedLayer } from '../live/LiveClearedLayer';
import { LiveHoldDrawer, LiveHoldRow } from '../live/LiveHoldDrawer';
import { usePictureHold } from '@/hooks/use-picture-hold';
import { WatchDiscussion } from '@/components/app/post-stage/WatchDiscussion';
import { ReplayTransport } from '@/components/app/video/ReplayTransport';
import { LiveClearScreenContext, LiveClearedLineContext, LiveRoomOfflineContext, LiveWatchPanelContext, LiveViewerActionsProvider, ReplayChatOverlayContext } from '../live/live-viewer-actions';
import { useLiveClip } from '../live/ClipButton';
import type { ClipMoment } from '@/lib/api/live-clips';
import { ReactingToChip } from '../remix/LazyReactionChips';
import Scissors from '@/components/ui/cut-icons/trim';
import { ShopBoardLazy } from '../live/ShopBoardLazy';
import { PostAIChatLazy } from './PostAIChatLazy';
import { ReportModal } from '../modals/ReportModal';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { TipFace, TipPanelLoading } from '@/components/app/tips/TipSheetParts';
import { TipFlow, type TipStage } from '@/components/app/tips/TipFlow';
import { BadgedName } from '@/components/app/BadgedName';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
// The WHEP subscriber pulls in peer-connection code and loads on demand at
// attach time (see the playback effect) — a static import here would put it
// on the boot path, since this card is eager via HomeFeed. live-ingest is
// safe to import statically for the same reason: it is pure URL arithmetic
// with no imports of its own.
import {
  liveSourceFromHlsUrl,
  whepEndpointFor,
  edgeWhepEndpointFor,
  fetchTurnServers,
  isBigEventPlayback,
  BIG_EVENT_HLS_CONFIG,
} from '@/lib/live-ingest';
import type { WhepState, WhepSubscription } from '@/lib/livepeer/whep';
import { nativeLiveEdge, openNativeLiveSteady, watchLiveProgress } from '@/lib/live/stall-watchdog';
import { useAutoLight, useLightRetry } from '@/lib/live/use-auto-light';
import { keepLightCopy, lightChoice, lightCopyUrlFor, onLightChoice, setLightChoice, waitForLightCopy } from '@/lib/live/light-copy';
import { NO_RELAY_CANDIDATE, firstWhepRoute, forgetWhepRouteBlocked, forgetWhepSilent, hasRealPicture, preferAndroidHls, rememberWhepRouteBlocked, rememberWhepSilent, whepRecentlySilent, whepRouteBlocked, type WhepRoute } from '@/lib/live/whep-memory';
import { BEHIND_LIVE_SEC, timeForBehind, windowForAge } from '@/lib/live/timeshift';
import { createTimeshiftControl, freshTimeshift, type TimeshiftControl, type TimeshiftState } from '@/lib/live/timeshift-control';
import { liveEdgeOf, openLiveAt, seekStartOf } from '@/lib/live/rewind';
import { dropPiecesAhead, fetchPiecesAhead } from '@/lib/live/pieces-ahead';
import { holdPicture } from '@/lib/live/hold-picture';
import { openReadyWhep } from '@/lib/live/whep-ready';
import { LiveTimelineBar, LiveTimelineTrack } from '@/components/app/live/LiveTimeline';
import { trackEvent } from '@/lib/analytics';
import { coldLandingMs, liveStartClock, MIN_QUIT_MS, waitedMs, type LiveStartClock } from '@/lib/live/start-clock';
import { watchMeter, type WatchMeter } from '@/lib/live/watch-meter';
import { createLiveHls, dropWarmLiveHls, hasWarmFragment, LIVE_HLS_CONFIG, peekWarmLiveHls, playsNativeHls, SLOW_KEYFRAME_SEC, takeWarmLiveHls, warmLiveHls, warmNativeLiveHls } from '@/lib/live/hls-standby';
import { peekLiveSession, snapshot as snapshotLiveFrame, stashLiveSession, takeLastFrame, takeLiveSession } from '@/lib/live-handoff';
import { canPairLive, offerDuoHandover } from '@/lib/live/duo';
import { useOtherLives } from '@/hooks/use-other-lives';
import { claimLiveMini, getLiveMiniVideo, openLiveMini, type LiveMiniMode } from '@/lib/live-mini';
import { useStreamActions, useStreamActivities } from '@/hooks/use-livestream';
import { useBlockAuthor } from '@/hooks/use-block-author';
import { useLiveRoomSwipe } from '@/hooks/use-live-room-swipe';
import { liveSwipeDirection } from '@/lib/live/room-swipe';
import { useNotifyWhenLive } from '@/hooks/use-notify-when-live';
import { GatedMedia } from './GatedMedia';
import { useFeedViewTracking } from '@/hooks/use-view-tracking';
import { useStreamPresence } from '@/hooks/use-stream-presence';
import { useLivePlaybackFeedback } from '@/hooks/use-live-playback-feedback';
import { useStreamGifts } from '@/hooks/use-stream-gifts';
import { useGiftAnimations, type IncomingGift } from '@/hooks/use-gift-animations';
import { TipCoinFlight } from '@/components/app/live/TipCoinFlight';
import { GiftShow } from '@/components/app/live/GiftShow';
import { warmGiftEngine } from '@/lib/live/gift-engine';
import { bumpLiveLikes, useLiveLikes } from '@/lib/live/like-count';
import { coinFlightPlan } from '@/lib/live/coin-flight';
import { useStreamOverlay } from '@/hooks/use-stream-overlay';
import { hidesTipMessage, playsGift, showsPaidTipsOnly } from '@/lib/live-overlay/built-in';
import { noteSentGift, openLiveVideoStage, sentFromHere, shownShare } from '@/lib/live/sent-gifts';
import { LiveReactionFlow, type SelfReaction } from '@/components/app/live/LiveReactionFlow';
import { useEngagementWeight } from '@/hooks/use-engagement-weight';
import type { PostReaction } from '@/lib/reactions';
import { GIFT_TIERS, tierFromAmount } from '@/lib/live/gift-tiers';
import { PersonName } from '@/components/app/person/PersonName';

const LiveGiftBuyPanel = lazy(() => import('@/components/app/live/LiveGiftBuyDrawer').then(m => ({ default: m.LiveGiftBuyPanel })));
const GiftSubsPanel = lazy(() => import('@/components/app/live/GiftSubsDrawer').then(m => ({ default: m.GiftSubsPanel })));
const TipPayWith = lazy(() => import('@/components/app/tips/TipPayWith'));
const EditPostModal = lazy(() => import('@/components/app/modals/EditPostModal').then(m => ({ default: m.EditPostModal })));
// The creator's overlay; lazy, most streams have none.
const LiveDuoPicker = lazy(() => import('@/components/app/live/duo/LiveDuoPicker'));
const LiveOverlayLayer = lazy(() => import('@/components/app/live/overlay/LiveOverlayLayer'));
const StreamPetCorner = lazy(() => import('@/components/app/pet/StreamPetCorner'));
// StreamWich live meter: only on your own live stream.
const StreamWichMeterChip = lazy(() => import('@/components/app/arcade/StreamWichMeterChip'));
const HypeTrainBar = lazy(() => import('@/components/app/live/overlay/hype-train').then((m) => ({ default: m.HypeTrainBar })));
const CoStreamViewerLayer = lazy(() => import('@/components/app/live/costream/CoStreamViewerLayer'));
const CoStreamAskButton = lazy(() => import('@/components/app/live/costream/CoStreamAskButton'));
const PrivateLiveRequestsButton = lazy(() => import('@/components/app/live/private/PrivateLiveRequests').then((m) => ({ default: m.PrivateLiveRequestsButton })));
const ReplayOverlayLayer = lazy(() => import('@/components/app/live/overlay/ReplayOverlayLayer'));
import { speakTipMessage, warmTipTts, setTipTtsEnabled, stopTipTts, MAX_TTS_CHARS } from '@/lib/live/tip-tts';
import { TIP_VOICE_SECONDS, uploadTipVoice, type TipVoiceClip } from '@/lib/live/tip-voice';
import type { SendGiftData } from '@/lib/api/dehub/livestream';
import { useAuth } from '@/contexts/AuthContext';
import { useBookmarkPost } from '@/hooks/use-bookmarks';
import { usePostTipCount } from '@/hooks/use-post-tip-count';
import { addTipAmount } from '@/lib/tip-events';
// The gift drawer's send is a REAL on-chain DHB tip (StreamController.sendTip
// via useTipPayment — wallet modules load dynamically inside tip()); the
// /api/live gift endpoint only records it afterwards for the activity feed.
import { useTipPayment, MIN_TIP_DHB, MIN_DIRECT_TIP } from '@/hooks/use-tip-payment';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAppTokens, useAppTokensConfig, useAppTokensEnabled, APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { newAppTokenKey, tipWithAppTokens, toTokenAmount } from '@/lib/api/dehub/app-tokens';
import { refused } from '@/lib/chat-token-pay';
import { fundTipFromSource } from '@/lib/tip-funding-run';
import type { DirectTipToken } from '@/lib/direct-tip-tokens';
import { DHB_PRELISTING_USD } from '@/lib/subscription-pricing';

import type { TipFundingSource } from '@/lib/tip-funding';
// NOTE: stream-controller reaches wallet/contract code (aa-utils → wagmi) and
// this card is eager via HomeFeed — getDHBBalance is dynamically imported at
// call time below so the wallet stack stays out of the entry bundle
// (scripts/check-entry-bundle.mjs fails the build if it leaks in).
import { fromWei, DHB_TOKEN } from '@/lib/contracts/dhb-token';
import { getAuthToken } from '@/lib/api/dehub/core';
import { repostPost } from '@/lib/api/dehub/social';
import { supabase } from '@/integrations/supabase/client';
import dehubCoin from '@/assets/dehub-coin.png';
import { DhbAmount } from '@/components/app/DhbAmount';
import { dhbText } from '@/lib/dhb-toast';
import { createLogger, logToBackend } from '@/lib/logger';
import { limitLiveWarnings, liveIncidents, liveRetry } from '@/lib/live/playback-recovery';
import { EndStreamConfirmDialog } from '@/components/app/modals/EndStreamConfirmDialog';
import type { LiveStream } from '@/types/feed.types';
import { publicChatShareTokenId } from '@/lib/live-public-chat-share';
import '@/styles/live-frame-ios.css';


import { formatCount } from '@/lib/format-count';
import Pencil from "@/components/ui/cut-icons/edit";
import { applyOptimisticEdit } from '@/lib/optimistic-edit';
import { timeAgo } from '@/lib/sent-at';

/** Height of the band above the live action row where a tap counts as a missed heart. */
const HEART_SAFE_ZONE = 72;
/** For this long after a tap on the action row, a picture tap is a missed heart too. */
const HEART_SAFE_MS = 900;
const logger = createLogger('LiveStreamCard');
/** Width the picture keeps beside the fullscreen chat column (w-[min(380px,40%)]). */
const CHAT_BESIDE_STYLE: React.CSSProperties = { width: 'calc(100% - min(380px, 40%))' };

/**
 * How long a negotiated WebRTC session gets to actually deliver a frame.
 * The nasty case is not an error — it is a session that connects cleanly and
 * plays nothing, which has no event to listen for.
 */
// Each stage has its own clock. One clock from the start ran through the
// offer's own wait, so a slow network was given up on as its answer landed,
// and the relay retry was abandoned before it could have connected: two full
// waits in front of every HLS fallback and neither could succeed.
/** The answer to the offer. Past this the ingest host is not reachable from here. */
const WHEP_ANSWER_TIMEOUT_MS = 3500;
/** After the answer a media route is found in well under a second where one exists. */
const WHEP_CONNECT_TIMEOUT_MS = 2000;
/** Connected: the first picture waits on the broadcast's next keyframe. */
const WHEP_FRAME_TIMEOUT_MS = 2500;

/** What the player overlay says while playback is struggling; worded at render. */
type PlaybackError = 'reconnecting' | 'alternateSource' | 'connecting' | 'unavailable' | 'playFailed';

const LIVE_SWIPE_HINT_KEY = 'riftn.liveSwipeHint';
/** Parts of the desktop live page whose wheel is their own: the chat, lists, open sheets and boxes to type in. */
const LIVE_WHEEL_KEEP = '[data-watch-discussion], [role="dialog"], [role="menu"], [role="listbox"], input, textarea';

interface LiveStreamCardProps {
  stream: LiveStream;
  postPage?: boolean;
  /**
   * The stream's own chat, dropped down by the message button in the action
   * bar. When it is given, that button opens the chat rather than the post's
   * comments: a broadcast has one conversation, and it is the live one — the
   * chat used to be a second panel bolted under the player, which read as the
   * platform's chat sitting on somebody's stream.
   */
  chatSlot?: React.ReactNode;
  /**
   * Draw the stream full-bleed instead of as a card: the picture is the
   * screen and everything else floats on it. What the post page switches
   * on at phone widths, and what the app has always done.
   *
   * Chrome only. Every hook, effect and drawer below is shared with the
   * card — a second component would have been a second copy of the WHEP
   * ladder, the presence socket and the gift flow.
   */
  immersive?: boolean;
  /**
   * Set when the stream is a slide in the Shorts swipe viewer: the viewer's
   * swipe owns the vertical drag (so the chrome clears on a tap only), the
   * close button leaves the viewer, and the picture is cropped to the
   * creator's Vertical view box instead of letterboxed.
   */
  swipeFeed?: { onClose: () => void; verticalCrop: VerticalCrop | null; onFilters?: () => void };
  roomPreview?: boolean;
}

/** What a gift of `dhb` costs in a dollar stablecoin, at the DHB sale peg. */
const giftCostIn = (dhb: number) => Math.round(dhb * DHB_PRELISTING_USD * 1e6) / 1e6;
/** The live gift ladder, cheapest first. */
const GIFT_LADDER = [...GIFT_TIERS].reverse();

/** A tip stays for as long as its coins take to fly. */
const coinFlightDuration = (amount: number) => coinFlightPlan(amount).totalMs;

/** The shade is drawn this tall, and stretched from there. */
const SHADE_PX = 96;
/** How far it reaches above the lines. */
const SHADE_OVER_PX = 48;

/**
 * A soft shade exactly as tall as the lines, so chat reads over a bright or
 * busy picture (a shared screen) and an empty room leaves the picture alone.
 * It fades out towards the picture's right side. It is stretched to its height:
 * as a box that grows with every line, it moved half of the screen each time.
 */
function ChatShade() {
  const shade = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const lines = shade.current?.parentElement;
    if (!lines || typeof ResizeObserver === 'undefined') return;
    // Before the frame that shows the new line.
    const sizes = new ResizeObserver(() => {
      if (shade.current) shade.current.style.transform = `scaleY(${(lines.offsetHeight + SHADE_OVER_PX) / SHADE_PX})`;
    });
    sizes.observe(lines);
    return () => sizes.disconnect();
  }, []);
  return (
    <div
      ref={shade}
      aria-hidden
      data-live-chat-shade
      style={{ height: SHADE_PX }}
      className="pointer-events-none absolute -inset-x-3 bottom-0 -z-10 origin-bottom bg-[linear-gradient(to_top,rgb(0_0_0/0.75),rgb(0_0_0/0.66)_55%,rgb(0_0_0/0.58)_86%,transparent)] [mask-image:linear-gradient(to_right,#000_70%,rgb(0_0_0/0.35))] [-webkit-mask-image:linear-gradient(to_right,#000_70%,rgb(0_0_0/0.35))]"
    />
  );
}

export function LiveStreamCard({ stream: streamProp, postPage, chatSlot, immersive = false, swipeFeed, roomPreview }: LiveStreamCardProps) {
  const { t: _copy } = _useCopy();
  // A replay is saved a minute or so after the End button. A card loaded in
  // that gap (the creator's own profile, straight after ending) used to sit on
  // the cover for good; the late recording now swaps in without a reload.
  const [lateReplay, setLateReplay] = useState<{ url: string; truncated?: boolean } | undefined>();
  const stream = useMemo(
    () => (lateReplay && !streamProp.replayUrl
      ? { ...streamProp, replayUrl: lateReplay.url, replayTruncated: !!lateReplay.truncated }
      : streamProp),
    [streamProp, lateReplay],
  );
  const streamMomentTokenId = getStreamMomentTokenId(stream);
  const keyboardOpen = useKeyboardOpen(immersive);
  // Live is a dark room in every theme: a light theme runs as its dark twin
  // while the stream is open, chat, sheets and portals included.
  useDarkSurface();
  // Full-bleed sits `fixed` over the post page, so a swipe on it (or past the
  // end of the chat) scrolled the page underneath and woke its videos. Hold
  // the page still while the stream owns the screen.
  useEffect(() => {
    if (!immersive) return;
    return lockBodyScroll('immersive-live');
  }, [immersive]);
  // Android shrinks the fixed root with the keyboard (interactive-widget);
  // iOS keeps it full height and draws the keys over the chat box. Fit the
  // root to what is visible above the keys when that happens.
  const visible = useVisualViewportBox(immersive && keyboardOpen);
  const keyboardFit =
    immersive && keyboardOpen && visible.height !== null &&
    (visible.offsetTop > 1 || visible.height < (typeof window === 'undefined' ? 0 : window.innerHeight) - 40)
      ? { top: visible.offsetTop, bottom: 'auto', height: visible.height }
      : undefined;
  const [showComments, setShowComments] = useState(!!chatSlot);
  const { t } = useI18n();
  const navigate = useNavigate();
  const shareTokenId = publicChatShareTokenId(stream);
  const shareToPublicChat = shareTokenId
    ? () => navigate('/app/messages?chat=public', { state: { shareLiveTokenId: shareTokenId } })
    : undefined;
  // Bookmark state for the three-dot menu. The same action is an icon in the
  // ActionBar's left-anchored utility cluster on desktop; both read this one
  // shared query, so they cannot disagree.
  const { isBookmarked, isLoading: isBookmarkLoading, toggleBookmark } = useBookmarkPost(stream.id);
  const openPostInfoPage = useCallback(() => {
    navigate(`/app/post/${stream.id}/info`);
  }, [navigate, stream.id]);
  const [showAIChat, setShowAIChat] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showActivityLog, setShowActivityLog] = useState(false);
  const [showGiftDrawer, setShowGiftDrawer] = useState(false);
  // Desktop fullscreen: the chat as a column down the right of the picture,
  // opened from the chat button in the player's own bar.
  const [fullscreenChat, setFullscreenChat] = useState(false);
  // Phone, cleared screen: the room shown back over the picture on its own.
  const [clearedChat, setClearedChat] = useState(false);
  // Where the newest chat line is drawn while the screen is cleared.
  const [clearedLineSlot, setClearedLineSlot] = useState<HTMLElement | null>(null);
  /** Where in the gift sheet the sender is: the gifts, a line to say, the confirmation, or buying tokens and gifting subs. */
  const [giftStage, setGiftStage] = useState<TipStage>('pick');
  const [giftSubsBusy, setGiftSubsBusy] = useState(false);
  useEffect(() => {
    if (!showGiftDrawer) return;
    setGiftStage('pick');
    // The other coins are offered on the last step: fetched as the sheet opens, so they are there when it is reached.
    void import('@/components/app/tips/TipPayWith');
  }, [showGiftDrawer]);
  // Offered once the stream API takes gift checkouts; asked when the gift sheet first opens.
  const { data: giftSubsReady } = useQuery({
    queryKey: ['live-hype-supported'],
    queryFn: () => import('@/lib/api/dehub/live-hype').then((m) => m.liveHypeSupported()),
    enabled: showGiftDrawer,
    staleTime: Infinity,
    retry: false,
  });
  const [giftBalanceVersion, setGiftBalanceVersion] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  // Starts loading: a live autoplays, so the first thing in the middle is the
  // spinner, not a Play button that flips to a spinner a moment later.
  const [isBuffering, setIsBuffering] = useState(true);
  // Keyed on the URLs' text, not the array: every refetch of the post builds
  // a fresh playbackUrls array, and the playback effects below (keyed on
  // urlsToTry) tore the player down and reloaded the stream each time, a
  // visible freeze every ~15 seconds while watching.
  const externalUrl = externalPlaylist(stream.externalHls);
  const [trustedUrl, setTrustedUrl] = useState<string | null>(null);
  const urlsKey = externalUrl ? (trustedUrl === externalUrl ? externalUrl : '') : [
    stream.playbackUrl,
    ...(stream.playbackUrls || []).filter((u): u is string => !!u && u !== stream.playbackUrl),
  ].filter((u): u is string => !!u && u.includes('.m3u8')).join('\n');
  const urlsToTry = useMemo(() => (urlsKey ? [...new Set(urlsKey.split('\n'))] : []), [urlsKey]);
  const hasPlaybackUrl = urlsToTry.length > 0;
  // The feed card that was just tapped may have left its running WebRTC
  // session behind for this page (lib/live-handoff). It decides the transport
  // and the first frame.
  const handoffPlaybackId = liveSourceFromHlsUrl(urlsToTry[0])?.playbackId;
  const [handoff, setHandoff] = useState(() => peekLiveSession(handoffPlaybackId));
  const [lastFrame, setLastFrame] = useState(() => takeLastFrame(handoffPlaybackId));
  // Usually not there yet on the first render: this page renders in the same
  // commit as the route change, and the card only stashes its session in its
  // effect cleanup, which runs after that render. Effect cleanups all run
  // before any new effect does, so it is there by now. Declared ahead of the
  // WebRTC effect below, which takes it.
  useEffect(() => {
    // The same live playing in the corner hands its session and seat back to
    // this viewer; any other minimised live closes (one live at a time).
    claimLiveMini(streamProp.streamId, getLiveMiniVideo());
    if (handoff) return;
    const late = peekLiveSession(handoffPlaybackId);
    if (late) setHandoff(late);
    else setLastFrame(takeLastFrame(handoffPlaybackId));
    // Mount only: a session is only ever handed to the page being opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [isMuted, setIsMuted] = useState(true);
  // A handed-over session is proof the stream is on air, so it plays before
  // the status merge lands. The grace runs out so a stream that really has
  // ended still falls to the ended screen.
  const [handoffGrace, setHandoffGrace] = useState(!!handoff);
  useEffect(() => {
    if (handoff) setHandoffGrace(true);
  }, [handoff]);
  useEffect(() => {
    if (!handoffGrace) return;
    const timer = setTimeout(() => setHandoffGrace(false), 10_000);
    return () => clearTimeout(timer);
  }, [handoffGrace]);
  const liveNow = stream.isLive || handoffGrace;
  // The WebRTC route reuses the id already embedded in the HLS URL, so nothing
  // new has to be threaded through the feed mappers to reach it.
  const whepSource = useMemo(
    () => (liveNow ? liveSourceFromHlsUrl(urlsToTry[0]) : null),
    [liveNow, urlsToTry]
  );
  const whepPlaybackId = whepSource?.playbackId ?? null;
  // A big event never opens a WebRTC session: one per viewer is exactly the
  // load that mode exists to avoid. It plays HLS from deep behind live.
  const bigEvent = isBigEventPlayback(urlsToTry[0]);
  // A handed-over session is already delivering frames, which answers the
  // Android worry below — keep it rather than dropping to HLS.
  const [transport, setTransport] = useState<'whep' | 'hls'>(
    !bigEvent && (handoff || (!preferAndroidHls() && !whepRecentlySilent(whepPlaybackId) && firstWhepRoute(whepSource?.provider === 'mediamtx') !== null)) && typeof RTCPeerConnection !== 'undefined' && !!whepPlaybackId ? 'whep' : 'hls'
  );
  // A source swap pauses the element; keep the viewer's intent through fallback.
  const playbackRequestedRef = useRef(true);
  // The same intent as state, for what should follow it rather than the
  // element: a browser pausing a muted live in a background tab, a buffer, or
  // the WebRTC → HLS swap all pause the <video> without the viewer leaving.
  const [playbackWanted, setPlaybackWantedState] = useState(true);
  const setPlaybackWanted = useCallback((wanted: boolean) => {
    playbackRequestedRef.current = wanted;
    setPlaybackWantedState(wanted);
  }, []);
  const transportRef = useRef(transport);
  transportRef.current = transport;
  /*
   * The light copy (about 480p, 1 Mbps) for weak connections. The full
   * stream keeps playing while the server starts it; the player swaps over
   * once its playlist answers.
   */
  const lightUrl = useMemo(
    () => (!bigEvent && whepSource?.provider === 'mediamtx' ? lightCopyUrlFor(urlsToTry[0]) : undefined),
    [bigEvent, whepSource?.provider, urlsToTry],
  );
  const [lightPick, setLightPick] = useState(lightChoice);
  useEffect(() => onLightChoice(setLightPick), []);
  const { attempt: lightAttempt, ...lightRetry } = useLightRetry(lightUrl);
  const lightRetryRef = useRef(lightRetry);
  const [readyLight, setReadyLight] = useState<string | null>(null);
  const lightOn = !!lightUrl && readyLight === lightUrl;
  const lightOnRef = useRef(lightOn);
  lightOnRef.current = lightOn;
  /**
   * A frozen picture counts toward the light copy too. Safari's own HLS
   * player often stalls on a connection too slow for the full stream without
   * ever firing "waiting", so only the watchdog sees it.
   */
  const frozenToLightRef = useRef<() => void>(() => undefined);
  const hlsUrls = useMemo(
    () => (lightOn && lightUrl ? [lightUrl, ...urlsToTry] : urlsToTry),
    [lightOn, lightUrl, urlsToTry],
  );
  const whepPlaybackIdRef = useRef(whepPlaybackId);
  whepPlaybackIdRef.current = whepPlaybackId;
  const bigEventRef = useRef(bigEvent);
  bigEventRef.current = bigEvent;
  /**
   * Watching behind the live edge on purpose: paused, or moved back along the
   * timeline. WebRTC keeps nothing to go back to, so either one there swaps
   * to HLS and carries on from `resume` (lib/live/timeshift-control).
   */
  const timeshiftRef = useRef<TimeshiftState>(freshTimeshift());
  const timeshiftControlRef = useRef<TimeshiftControl | null>(null);
  // If stream.isLive is false, treat as ended immediately — don't try to play a dead HLS URL
  const [streamEnded, setStreamEnded] = useState(!liveNow);
  const { broadcastPaused, broadcastEnded, waitingTooLong, refreshingPlayback } = useLivePlaybackFeedback(stream.streamId, isBuffering, liveNow && !streamEnded, stream.liveStatus);
  const broadcastPausedRef = useRef(broadcastPaused);
  broadcastPausedRef.current = broadcastPaused;
  const mediaUnavailable = refreshingPlayback || broadcastPaused || broadcastEnded || streamEnded;
  const mediaUnavailableRef = useRef(mediaUnavailable);
  mediaUnavailableRef.current = mediaUnavailable;
  // The room says it is over: show the ended state now, not on the next refetch.
  useEffect(() => { if (broadcastEnded) setStreamEnded(true); }, [broadcastEnded]);
  const replayTokenId = stream.tokenId;
  // Paid and locked streams keep their gate: only a viewer who already holds
  // access asks for the record, and the record answers as that viewer.
  const replayAllowed = (!stream.isPPV && !stream.isLocked) || !!stream.isUnlocked || !!stream.isOwner;
  const replay = useLiveReplay({
    tokenId: replayAllowed ? replayTokenId : undefined,
    stream: stream.replayRecord,
    ended: streamEnded && !stream.replayUrl,
    liveUrls: stream.playbackUrls ?? [stream.playbackUrl],
  });
  useEffect(() => {
    if (replay?.phase === 'ready' && replay.url) setLateReplay({ url: replay.url, truncated: replay.truncated });
  }, [replay?.phase, replay?.url, replay?.truncated]);
  // The viewer's own thumb, played on tap rather than on the echo — see
  // LiveReactionFlow's `self`. The room still gets theirs off the broadcast.
  const [selfReaction, setSelfReaction] = useState<SelfReaction | null>(null);
  const liveTapCount = useLiveLikes(stream.streamId);
  const selfReactionNonce = useRef(0);
  const liveReactionWeight = useEngagementWeight();
  const sendLiveReaction = useCallback((reaction: PostReaction) => {
    if (!stream.isLive || streamEnded) return;
    selfReactionNonce.current += 1;
    setSelfReaction({ type: reaction, weight: liveReactionWeight, nonce: selfReactionNonce.current });
    // A missing stream id only costs the room its copy, never the sender theirs.
    if (!stream.streamId) return;
    bumpLiveLikes(stream.streamId, liveReactionWeight);
    void import('@/lib/api/dehub/stream-presence').then(({ sendStreamReaction }) => {
      sendStreamReaction(stream.streamId!, reaction);
    }).catch(() => undefined);
  }, [stream.streamId, stream.isLive, streamEnded, liveReactionWeight]);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [error, setError] = useState<PlaybackError | null>(null);
  const playbackStatusUp = Boolean(isBuffering || error || broadcastPaused);
  const [giftAmount, setGiftAmount] = useSurfaceDraft("components/app/cards/LiveStreamCard.tsx:giftAmount", '', draftIdentity(stream));
  const [giftMessage, setGiftMessage] = useSurfaceDraft("components/app/cards/LiveStreamCard.tsx:giftMessage", '', draftIdentity(stream));
  // The line said by the sender instead of typed. Held here until the gift is paid.
  const [giftVoice, setGiftVoice] = useState<TipVoiceClip | null>(null);
  const clearGiftVoice = () => setGiftVoice((clip) => {
    if (clip) URL.revokeObjectURL(clip.url);
    return null;
  });
  // USDC/USDT to pay the gift with, sent straight to the creator. The gift is
  // still picked in DHB tiers; it costs those DHB at the sale peg in dollars.
  const [giftPayWith, setGiftPayWith] = useState<TipFundingSource | null>(null);
  const giftDirect = giftPayWith?.direct ?? null;
  // The token of the gift on its way, read when it is submitted (the payment
  // reports the stablecoin amount; the room counts the DHB it stands for).
  const sendingGiftToken = useRef<DirectTipToken | null>(null);
  const [fundingGift, setFundingGift] = useState(false);
  const [dhbBalance, setDhbBalance] = useState<number | null>(null);
  const minimumGift = giftDirect ? Math.max(MIN_TIP_DHB, Math.ceil(MIN_DIRECT_TIP / DHB_PRELISTING_USD)) : MIN_TIP_DHB;
  // In-app Tokens: the gift is a tip from the Tokens balance. The server picks
  // the streamer from the post and moves it; nothing goes on chain.
  const appTokens = useAppTokensEnabled();
  const { data: appGiftAccount } = useAppTokens(appTokens && showGiftDrawer);
  const appGiftBalance = appTokens && appGiftAccount ? Math.floor(Number(appGiftAccount.balance) * 100) / 100 : null;
  // Until the server says which balance pays, neither is shown: a wallet's 0
  // stood here for people with Tokens and refused their gift.
  const payerUnknown = useAppTokensConfig(showGiftDrawer).isLoading;
  const heldTokens = payerUnknown ? null : appTokens ? appGiftBalance : dhbBalance;
  const displayedGiftBalance = giftPayWith ? Number(fromWei(giftPayWith.balance, giftPayWith.decimals)) : heldTokens;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [liveRatio, setLiveRatio] = useState(0);
  const [soundOnly, setSoundOnly] = useState(false);
  const checkLiveAudio = immersive && liveNow && !streamEnded && isPlaying && !playbackStatusUp && !liveRatio;
  useEffect(() => {
    setSoundOnly(false);
    const video = videoRef.current;
    if (!checkLiveAudio || !video || video.videoWidth) return;
    const start = video.currentTime;
    // A live audio playlist advances normally without a picture. Leave
    // stalled streams and WebRTC tracks awaiting a keyframe to recovery.
    const timer = window.setTimeout(() => {
      if (video !== videoRef.current || video.paused || video.ended || video.videoWidth ||
          video.readyState < 2 || video.currentTime <= start) return;
      if (video.srcObject && (typeof MediaStream === 'undefined' || !(video.srcObject instanceof MediaStream) ||
          video.srcObject.getVideoTracks().length || !video.srcObject.getAudioTracks().length)) return;
      setSoundOnly(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [checkLiveAudio, stream.streamId]);
  // The room opens in the shape already known for the broadcast and follows
  // the picture from there, so nothing moves when the video starts.
  const liveShape = useLiveShape(stream, (immersive || (!!postPage && !!chatSlot)) && !!stream.isLive && !streamEnded);
  const shownRatio = liveRatio || liveShape || 0;
  const portraitLive = shownRatio > 0 && shownRatio < 1;
  const updatePortrait = useCallback(() => {
    const video = videoRef.current;
    const ratio = video && hasRealPicture(video) ? video.videoWidth / video.videoHeight : 0;
    if (ratio && stream.streamId) rememberLiveAspect(stream.streamId, ratio);
    setLiveRatio(ratio);
  }, [stream.streamId]);
  const setLiveVideoRef = useCallback((video: HTMLVideoElement | null) => {
    videoRef.current?.removeEventListener('resize', updatePortrait);
    videoRef.current = video;
    if (immersive || postPage) video?.addEventListener('resize', updatePortrait);
  }, [immersive, postPage, updatePortrait]);
  const playbackAllowed = useFeedPlaybackAllowed();
  // The live itself keeps playing with the tab in the background or the
  // window unfocused (see lib/live-background); a call, publishing or leaving the
  // page stops it. The replay below is a normal video and keeps the feed rule.
  const livePlaybackAllowed = useLivePlaybackAllowed();
  useEffect(() => {
    if (!livePlaybackAllowed && (!isVideoInPictureInPicture(videoRef.current) || !visualActivity.isLivePlaybackAllowed())) videoRef.current?.pause();
  }, [livePlaybackAllowed]);
  // Keep the open picture clear across room switches, if the viewer cleared it.
  const { state: routeState } = useLocation();
  const [chromeHidden, setChromeHidden] = useState(() =>
    immersive && !swipeFeed && routeState?.liveControlsHidden === true,
  );
  // One tap on the picture pauses or plays, a double tap on a side jumps
  // (useLiveTapGestures, wired up once the playback actions exist below).
  const liveTapRef = useRef<((x: number, y: number, width: number, height: number) => void) | null>(null);
  // A phone, not the desktop overlay, which keeps its own chat button.
  const phoneRoom = immersive;
  // Holding the picture opens the options drawer, where Clear screen lives.
  const [holdMenuOpen, setHoldMenuOpen] = useState(false);
  const pictureHold = usePictureHold(phoneRoom && !roomPreview && !keyboardOpen, () => {
    if (Date.now() - heartTappedAt.current < HEART_SAFE_MS) return;
    setHoldMenuOpen(true);
  });
  // The click that follows the touch which cleared the chrome would land on
  // the restore layer and bring it straight back.
  const chromeToggledAt = useRef(0);
  const setHidden = useCallback((hidden: boolean) => {
    if (Date.now() - chromeToggledAt.current < 400) return;
    chromeToggledAt.current = Date.now();
    setChromeHidden(hidden);
  }, []);
  const clearScreen = useCallback(() => setHidden(true), [setHidden]);
  // A thumb hammering the heart drifts up off the button. A tap in the band
  // just above the action row, or right after a tap on it, is a missed heart,
  // not a request to clear the screen.
  const heartRowRef = useRef<HTMLDivElement | null>(null);
  const heartTappedAt = useRef(0);
  const onPictureClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pictureHold.held() || keyboardOpen || Date.now() - chromeToggledAt.current < 400) return;
    if (!chromeHidden) {
      if (Date.now() - heartTappedAt.current < HEART_SAFE_MS) return;
      const row = heartRowRef.current?.getBoundingClientRect();
      if (row && row.height > 0 && e.clientY >= row.top - HEART_SAFE_ZONE && e.clientY <= row.bottom) return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    liveTapRef.current?.(e.clientX - box.left, e.clientY - box.top, box.width, box.height);
  };
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const onSwipeStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches.length === 1 ? e.touches[0] : null;
    swipeStart.current = touch ? { id: touch.identifier, x: touch.clientX, y: touch.clientY } : null;
  }, []);
  const onSwipeCancel = useCallback(() => {
    swipeStart.current = null;
  }, []);
  // Landscape: the real screen lock where the browser has one (Android
  // Chrome, in fullscreen), else the picture is turned a quarter in CSS
  // (iPhone Safari has no orientation lock).
  const [rotation, setRotation] = useState<'none' | 'native' | 'css'>('none');
  // In the Shorts swipe a landscape stream fills the phone, cropped to the box
  // the creator chose. Turned to landscape it is the whole picture again.
  const cropToVertical = immersive && rotation === 'none' && swipeFeed?.verticalCrop?.enabled ? swipeFeed.verticalCrop : null;
  const coverPortrait = immersive && !swipeFeed && rotation === 'none' && portraitLive;
  const unrotate = useCallback(() => {
    setRotation((current) => {
      if (current === 'native') {
        try { (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.(); } catch { /* not locked */ }
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }
      return 'none';
    });
  }, []);
  const toggleRotation = useCallback(async () => {
    if (rotation !== 'none') { unrotate(); return; }
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      await (screen.orientation as ScreenOrientation & { lock: (o: string) => Promise<void> }).lock('landscape');
      setRotation('native');
    } catch {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setRotation('css');
    }
  }, [rotation, unrotate]);
  useEffect(() => { if (!chromeHidden) unrotate(); }, [chromeHidden, unrotate]);
  useEffect(() => { if (!chromeHidden) setClearedChat(false); }, [chromeHidden]);
  useEffect(() => () => unrotate(), [unrotate]);
  /**
   * The replay timeline, for the scrub line the chrome draws.
   *
   * Only a recording has one. A broadcast on air has nothing behind the
   * live edge to move to, so only a recording supplies a playback clock.
   */
  const replayKey = streamEnded && stream.replayUrl ? `replay:${stream.replayUrl}` : undefined;
  const [replaySize, setReplaySize] = useState<{ key: string; ratio: number }>();
  const measuredReplayAspect = useMediaAspect(replayKey ? stream.thumbnail : undefined,
    replaySize && replaySize.key === replayKey ? replaySize.ratio : undefined, THIN_MIN_RATIO, replayKey, stream.replayAspect);
  const replayRef = useRef<HTMLVideoElement>(null);
  const replayFrameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const video = replayRef.current;
    if (!video) return;
    return () => releaseAfterPictureInPicture(video, () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    });
  }, [streamEnded, stream.replayUrl]);
  useEffect(() => {
    if (!playbackAllowed && (!isVideoInPictureInPicture(replayRef.current) || visualActivity.isCallBusy())) replayRef.current?.pause();
  }, [playbackAllowed]);
  const [replayClock, setReplayClock] = useState<{ position: number; duration: number } | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replayBuffering, setReplayBuffering] = useState(false);
  useEffect(() => {
    setReplayBuffering(false);
    setReplayPlaying(false);
    setReplayClock(null);
  }, [streamEnded, stream.replayUrl]);
  // Scrolled to, a replay starts by itself, muted, the way the next live does.
  // Opened any other way it waits for Play.
  const scrolledTo = !!swipeFeed || routeState?.liveScrolled === true;
  const autoStarted = useRef<string | undefined>(undefined);
  useEffect(() => {
    const video = replayRef.current;
    if (!scrolledTo || !replayKey || !playbackAllowed || !video || autoStarted.current === replayKey) return;
    autoStarted.current = replayKey;
    void video.play().catch(() => setReplayBuffering(false));
  }, [scrolledTo, replayKey, playbackAllowed]);
  const toggleReplay = useCallback(() => {
    if (!visualActivity.isFeedPlaybackAllowed()) return;
    const el = replayRef.current;
    if (!el) return;
    if (el.paused || el.ended) {
      rewindEndedVideo(el);
      void el.play().catch(() => setReplayBuffering(false));
    } else el.pause();
  }, []);
  const syncReplayClock = useCallback((video: HTMLVideoElement) => {
    const { currentTime, duration } = video;
    if (!Number.isFinite(duration) || duration <= 0) {
      setReplayClock(null);
      return;
    }
    const position = immersive ? currentTime : Math.floor(currentTime);
    setReplayClock(previous => previous && previous.position === position && previous.duration === duration
      ? previous
      : { position, duration });
  }, [immersive]);
  const seekReplay = useCallback((ratio: number) => {
    const video = replayRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    video.currentTime = Math.max(0, Math.min(video.duration, ratio * video.duration));
    syncReplayClock(video);
  }, [syncReplayClock]);
  const jumpReplay = useCallback((direction: -1 | 1) => {
    const video = replayRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    seekReplay((video.currentTime + direction * SEEK_JUMP_SECONDS) / video.duration);
  }, [seekReplay]);
  /**
   * Clip: on air, or on a replay that exists. Never on a stream sold per view
   * or locked — a free Short of it would give the paid part away. The server
   * refuses those too; this only keeps the button off them.
   */
  // Clips are keyed by the post's number. On the /api/live path `id` is the
  // stream's own 24-hex id and the number is in `tokenId`.
  const clipTokenId = [stream.tokenId, stream.id].map(String).find(id => /^\d+$/.test(id)) ?? '';
  const clippable = !!clipTokenId && !externalUrl && !stream.privateLive && !stream.isPPV && !stream.isLocked && (streamEnded ? !!stream.replayUrl : !!stream.isLive);
  const clipMomentRef = useRef<() => ClipMoment>(() => ({}));
  const liveClip = useLiveClip(clipTokenId, () => clipMomentRef.current());
  const containerRef = useRef<HTMLDivElement>(null);
  const { isFullscreen, toggleFullscreen } = useVideoFullscreen(videoRef, containerRef, { escapeAncestors: true });
  const desktop = useIsDesktopViewport();
  const inlineReplay = desktop && !!replayKey && !postPage && !immersive && !isFullscreen;
  const replayAspect = useFeedFrameAspect(`replay:${stream.id}`, measuredReplayAspect, containerRef, inlineReplay);
  // Fullscreen chat open: the picture steps left to sit beside the chat
  // column instead of running under it.
  const chatBeside = !immersive && isFullscreen && fullscreenChat && !!chatSlot;
  const watchRoom = !!postPage && !immersive && !!chatSlot;
  const pinnedChat = watchRoom && desktop && !!stream.isLive && !streamEnded && !portraitLive;
  const roomOpen = watchRoom && (pinnedChat || showComments) && !chatBeside;
  const roomMediaKey = replayKey ?? (stream.isLive && !streamEnded ? `live:${stream.streamId ?? stream.id}` : undefined);
  const toggleRoom = () => {
    if (!pinnedChat) return setShowComments(open => !open);
    containerRef.current?.closest('[data-watch-body]')?.querySelector<HTMLTextAreaElement>(
      '[data-watch-discussion] textarea'
    )?.focus({ preventScroll: true });
  };
  const caption = stream.title?.trim();
  const displayTitle = watchRoom && isAutoLiveTitle(caption, stream.creatorUsername, stream.streamer) ? '' : caption;
  // Records the view once the player has been on screen long enough to mean it.
  const viewRef = useFeedViewTracking(stream.tokenId || stream.id);
  // Read here rather than below the presence hook: whether this viewer is the
  // creator decides whether presence runs at all.
  const { isAuthenticated, isLoading: authLoading, walletAddress, openLoginModal, user } = useAuth();
  useEffect(() => { setGiftPayWith(null); }, [walletAddress, showGiftDrawer]);
  const isOwnStream = Boolean(
    walletAddress &&
      stream.creatorId &&
      walletAddress.toLowerCase() === stream.creatorId.toLowerCase()
  );
  const [editOpen, setEditOpen] = useState(false);
  // The post's id: on the /api/live path `id` is the stream's ObjectId.
  const editTokenId = stream.tokenId || (/^\d+$/.test(String(stream.id)) ? String(stream.id) : undefined);
  const { canSwitchRoom, switchRoom, hasNextRoom } = useLiveRoomSwipe(
    // Replays too. Only your own broadcast on air stays put.
    (immersive || !!postPage) && !swipeFeed && !(isOwnStream && stream.isLive && !streamEnded),
    stream.streamId,
    isAuthenticated,
  );
  // Nothing above or below: the picture gives a short bounce instead of wrapping round.
  const bounceAtEdge = useCallback((direction: 1 | -1) => {
    const frame = containerRef.current;
    if (!frame?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    frame.animate(
      [{ transform: 'translateY(0)' }, { transform: `translateY(${direction * -28}px)` }, { transform: 'translateY(0)' }],
      { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }, []);
  // Close the full-screen viewer the way Back does: to where it was opened from.
  const closeLiveViewer = useCallback(() => {
    if (swipeFeed?.onClose) return swipeFeed.onClose();
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/app');
  }, [navigate, swipeFeed]);
  const onSwipeEnd = useCallback((e: React.TouchEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch || start.id !== touch.identifier || e.touches.length !== 0 || keyboardOpen) return;
    const direction = liveSwipeDirection(touch.clientX - start.x, touch.clientY - start.y);
    if (!direction) return;
    if (canSwitchRoom && rotation === 'none') {
      const moved = switchRoom(direction, chromeHidden);
      // Pulling down on the first live (nothing above it) closes the viewer.
      if (moved === 'edge' && direction === -1 && immersive) closeLiveViewer();
      else if (moved === 'edge') bounceAtEdge(direction);
    } else if (direction === -1 && immersive && !chromeHidden && rotation === 'none' && stream.isLive && !streamEnded) {
      // A single live closes on a pull down too.
      closeLiveViewer();
    } else if (direction === (chromeHidden ? 1 : -1)) {
      setHidden(!chromeHidden);
    }
  }, [bounceAtEdge, canSwitchRoom, chromeHidden, closeLiveViewer, immersive, keyboardOpen, rotation, setHidden, stream.isLive, streamEnded, switchRoom]);
  // Desktop: the wheel and the up/down arrows move between lives and replays
  // in the same order. One step per gesture, never while typing. Off the
  // picture the chat and the page scroll first; only a wheel with nothing left
  // to scroll moves on.
  useEffect(() => {
    const frame = containerRef.current;
    if (!frame || immersive || !postPage || !canSwitchRoom) return;
    let lastStep = 0;
    let travel = 0;
    const step = (direction: 1 | -1) => {
      lastStep = Date.now();
      travel = 0;
      if (switchRoom(direction, false) === 'edge') bounceAtEdge(direction);
    };
    const page = frame.closest<HTMLElement>('[data-post-page]') ?? frame;
    let scrolledAt = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const target = e.target as HTMLElement;
      if (target.closest('[data-live-fullscreen-chat]')) return;
      if (!frame.contains(target)) {
        if (target.closest(LIVE_WHEEL_KEEP)) return;
        const root = document.scrollingElement ?? document.documentElement;
        const room = e.deltaY > 0 ? root.scrollHeight - root.clientHeight - root.scrollTop : root.scrollTop;
        // The tail of the scroll that reached the end is not a new gesture.
        if (room > 1 || Date.now() - scrolledAt < 400) {
          scrolledAt = Date.now();
          travel = 0;
          return;
        }
      }
      e.preventDefault();
      if (Date.now() - lastStep < 700) return;
      travel += e.deltaY;
      if (Math.abs(travel) >= 60) step(travel > 0 ? 1 : -1);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')) return;
      if (!frame.matches(':hover') && !frame.contains(document.activeElement)) return;
      e.preventDefault();
      step(e.key === 'ArrowDown' ? 1 : -1);
    };
    page.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      page.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [bounceAtEdge, canSwitchRoom, immersive, postPage, switchRoom]);
  // A one-time pointer to the swipe, on phones, the first time there is a next live.
  const [swipeHint, setSwipeHint] = useState(false);
  useEffect(() => {
    if (!immersive || !hasNextRoom || rotation !== 'none' || keyboardOpen) return;
    try {
      if (localStorage.getItem(LIVE_SWIPE_HINT_KEY)) return;
      localStorage.setItem(LIVE_SWIPE_HINT_KEY, '1');
    } catch { return; }
    setSwipeHint(true);
    const timer = window.setTimeout(() => setSwipeHint(false), 3500);
    return () => window.clearTimeout(timer);
  }, [hasNextRoom, immersive, keyboardOpen, rotation]);
  // Ask to join sits in the live's own controls (not on the picture); it
  // hides itself unless the host takes requests.
  const canAskToJoin = !!stream.streamId && !!stream.isLive && !streamEnded && !isOwnStream;
  /*
   * Counts this tab among the viewers (web was never counted before) and
   * reads the live number back, falling back to the stored total. The
   * creator is never counted in their own audience.
   */
  const livePresence = useStreamPresence(
    stream.streamId,
    // Following the viewer's intent, not the element: a tab switch or a
    // stall paused the <video> and walked them out of the room ("left" in
    // chat, the count dropping) while they were still watching.
    !!stream.isLive && !streamEnded && playbackWanted && !isOwnStream,
    true,
  );

  /*
   * Gift celebrations: the sender's own plays at submit, everyone else's off
   * `streamer.tip`, whose echo of the sender's own is dropped below.
   */
  const { items: giftCelebrations, enqueue: enqueueGift } = useGiftAnimations({ durationMs: coinFlightDuration });
  // Whether a tip plays its full gift here depends on the creator's own alert (built-in.ts).
  // A replay draws the overlay too, from the stream's own log (ReplayOverlayLayer).
  const { data: streamOverlay } = useStreamOverlay(stream.streamId, (!!stream.isLive && !streamEnded) || (streamEnded && !!stream.replayUrl));
  const [showChatOverlay, setShowChatOverlay] = useState(true);
  // The creator's chat box joins the picture only where the live chat is out of
  // sight: full screen without its chat column. A phone's live room already has
  // the chat on the picture, and a second copy shows behind it.
  const chatOnPicture = isFullscreen && !immersive && !chatBeside;
  const canToggleChatOverlay = chatOnPicture && !!stream.isLive && !streamEnded && !!stream.streamId && !!streamOverlay &&
    streamOverlay.version > 0 &&
    streamOverlay.widgets.some((widget) => widget.enabled && widget.kind === 'chat_box');
  const streamEffects = useStreamEffects();
  // Drawn into the video they are part of the picture, and there is nothing here to switch off.
  const canToggleEffects = !!stream.streamId && !!streamOverlay && streamOverlay.version > 0 && streamOverlay.renderIn === 'app' &&
    usesFx(streamOverlay.widgets) && (streamEnded ? !!stream.replayUrl : !!stream.isLive);
  const overlayRef = useRef(streamOverlay);
  overlayRef.current = streamOverlay;
  const queryClient = useQueryClient();
  // The total on the picture. A tip is added to what the viewer is looking at,
  // so it always moves, also when the room's own total is ahead of the records.
  const { data: tipCount } = usePostTipCount(stream.id, stream.totalTips);
  const tipCountRef = useRef(tipCount);
  tipCountRef.current = tipCount;
  const addToTipTotal = useCallback((amount: number) => {
    queryClient.setQueryData(['post-tip-count', stream.id], (old: number | undefined) => addTipAmount(Math.max(Number(old) || 0, tipCountRef.current), amount));
  }, [queryClient, stream.id]);
  /** Tips waiting to be paid, for a creator who only wants paid ones on screen. */
  const unpaidGifts = useRef(new Map<string, IncomingGift>());
  const playGift = useCallback((gift: IncomingGift, own = false) => {
    const overlay = overlayRef.current;
    if (!playsGift(overlay, Number(gift.amount) || 0, own)) return;
    enqueueGift(!own && hidesTipMessage(overlay) ? { ...gift, message: undefined } : gift);
  }, [enqueueGift]);
  // A gift to this live paid from somewhere else in the tab (the tip sheet behind the
  // post's menu) plays on this player, where the room sees it, not over the whole window.
  useEffect(() => {
    if (!stream.isLive || streamEnded) return;
    return openLiveVideoStage(stream.creatorId, {
      play: (gift) => { addToTipTotal(Number(gift.amount) || 0); playGift(gift, true); },
      shown: () => shownShare(containerRef.current),
    });
  }, [stream.isLive, streamEnded, stream.creatorId, addToTipTotal, playGift]);
  /**
   * Hashes of the gifts this card itself submitted. The broadcast carries
   * the hash back, and that alone says "already played here". Never the
   * wallet: the same person tipping from the feed, or from another device,
   * has seen nothing on this player yet.
   */
  const ownGiftHashes = useRef<Set<string>>(new Set());
  const isOwnGift = (gift: { transactionHash?: string }) =>
    !!gift.transactionHash && (ownGiftHashes.current.has(gift.transactionHash) || sentFromHere(gift.transactionHash));
  useStreamGifts(
    stream.streamId,
    !!stream.isLive,
    (gift) => {
      if (isOwnGift(gift)) return;
      // Someone else's gift: the tip counter moves with its celebration,
      // not on the next fetch. The sender's own is added when it is sent.
      addToTipTotal(Number(gift.amount));
      if (showsPaidTipsOnly(overlayRef.current) && gift.transactionHash) {
        unpaidGifts.current.set(gift.transactionHash, gift);
        return;
      }
      playGift(gift);
    },
    // Read aloud only once PAID: the unpaid broadcast carries whatever any
    // client posted. The sender's own copy is spoken at submit time below.
    (paid) => {
      if (isOwnGift(paid)) return;
      const waiting = paid.transactionHash ? unpaidGifts.current.get(paid.transactionHash) : undefined;
      if (waiting) {
        unpaidGifts.current.delete(paid.transactionHash!);
        // What was paid, not what was claimed, and the gift that amount buys.
        playGift({ ...waiting, amount: paid.paidAmount, selectedTier: undefined });
      }
      if (streamOverlay?.controls?.readAloudMuted) return;
      speakTipMessage(paid.message, paid.voice);
    },
  );

  // Get the device voices ready while the viewer is watching rather than when
  // the first gift lands, so the first message of a stream is read on the beat
  // of its celebration. Only for a stream actually live.
  useEffect(() => {
    if (stream.isLive && !streamEnded) warmTipTts();
  }, [stream.isLive, streamEnded]);
  // The gift drawings too, for someone who opened the live (not a card passing
  // in the feed), a moment after the picture has had its start.
  useEffect(() => {
    if (!stream.isLive || streamEnded || !(immersive || postPage)) return;
    const timer = window.setTimeout(warmGiftEngine, 2500);
    return () => window.clearTimeout(timer);
  }, [stream.isLive, streamEnded, immersive, postPage]);
  const hlsRef = useRef<Hls | null>(null);
  const incidents = useMemo(() => liveIncidents((event, detail) => {
    void logToBackend({
      component: 'LiveStreamCard',
      message: 'Live playback ' + event,
      level: event === 'recovered' ? 'info' : 'warn',
      metadata: { ...detail, streamId: stream.streamId },
    }, true);
  }), [stream.streamId]);
  useEffect(() => () => incidents.close(), [incidents, streamEnded]);
  // How long this viewer waited for a live's first picture, from the player
  // being asked for to the first frame: reported once per opened stream.
  // The clock starts over if the broadcast only comes on air later, and
  // counts opens and exits before a picture too (lib/live/start-clock.ts).
  const startClockRef = useRef<LiveStartClock | null>(null);
  startClockRef.current = liveStartClock(startClockRef.current, stream.id, liveNow, performance.now());
  const startSurface = swipeFeed ? 'swipe' : postPage ? 'post' : 'card';
  useEffect(() => {
    const clock = startClockRef.current;
    // A card in the feed is not a viewer asking for the live; the post page
    // and the swipe view are.
    if (!clock || !liveNow || startSurface === 'card') return;
    if (!clock.opened) {
      clock.opened = true;
      trackEvent('live_open', { surface: startSurface });
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden' && !clock.sent) clock.hidden = true;
    };
    // Left with no picture: by navigating away (the cleanup) or by closing
    // the tab (pagehide).
    const quit = () => {
      if (clock.sent || clock.hidden) return;
      const ms = waitedMs(clock, performance.now());
      if (ms == null || ms < MIN_QUIT_MS) return;
      clock.sent = true;
      trackEvent('live_quit', { ms, surface: startSurface, hls_reason: hlsReasonRef.current ?? undefined });
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', quit);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', quit);
      quit();
    };
  }, [stream.id, liveNow, startSurface]);
  // After the first picture: how long it moved and how long it sat buffering
  // (lib/live/watch-meter.ts). The <video> handlers below feed the meter.
  const watchMeterRef = useRef<WatchMeter | null>(null);
  useEffect(() => {
    if (!liveNow) return;
    const meter = watchMeter();
    watchMeterRef.current = meter;
    let sent = false;
    const report = () => {
      if (sent) return;
      const totals = meter.totals(performance.now());
      if (!totals) return;
      sent = true;
      trackEvent('live_watch', {
        ...totals,
        surface: startSurface,
        transport: transportRef.current === 'whep' ? 'webrtc' : 'hls',
        light: lightOnRef.current || undefined,
      });
    };
    // The browser holds a background tab's video back: not a stall.
    const onVisibility = () => {
      const video = videoRef.current;
      if (document.visibilityState === 'hidden' || !video || video.paused || video.readyState < 3) meter.idle(performance.now());
      else meter.playing(performance.now());
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', report);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', report);
      report();
      if (watchMeterRef.current === meter) watchMeterRef.current = null;
    };
  }, [stream.id, liveNow, startSurface]);
  /** The WebRTC session on screen, and the one handed to the corner window. */
  const whepSessionRef = useRef<WhepSubscription | null>(null);
  const handedToMiniRef = useRef<WhepSubscription | null>(null);
  /** One WebRTC attempt per card: once it fails, HLS keeps the element. */
  const whepFailedRef = useRef(false);
  /** Why this viewer is on HLS instead of WebRTC, reported with the first picture. */
  const hlsReasonRef = useRef<string | null>(
    transport === 'whep' ? null
      : bigEvent ? 'big event'
      : !whepPlaybackId || typeof RTCPeerConnection === 'undefined' ? 'no webrtc'
      : preferAndroidHls() ? 'android'
      : whepRecentlySilent(whepPlaybackId) ? 'remembered silent'
      : 'remembered blocked',
  );
  /** The WebRTC route the picture on screen came by, for the network memory. */
  const whepRouteRef = useRef<WhepRoute>('direct');
  const videoId = `live-${stream.id}`;

  const isStreamOwner = isOwnStream;
  const notifyWhenLive = useNotifyWhenLive();
  const { gift, end, isEnding } = useStreamActions();
  const { blockAuthor } = useBlockAuthor();
  // Every /api/live/{id}/* interaction route takes the Mongo ObjectId, never
  // the NFT tokenId — a tokenId there is a guaranteed CastError 500.
  const apiStreamId = stream.streamId || null;
  const { activities, isLoading: activitiesLoading } = useStreamActivities(
    showActivityLog && apiStreamId ? apiStreamId : null
  );

  // stream.isLive routinely flips true AFTER mount: LivePostWithStatus merges
  // the Supabase live flag in asynchronously, and the platform marks streams
  // live before any ingest connects. The ended latch must follow the flip or
  // a viewer landing in that window is stuck on "Stream ended" for a stream
  // that is live — with the <video> never mounted, so playback can't recover.
  useEffect(() => {
    setStreamEnded(!liveNow);
  }, [liveNow]);

  // Same flip, second consequence: the WebRTC id only exists once the card
  // knows the stream is live, which is usually a beat after mount. Take the
  // fast path when it appears — unless it has already been tried and failed.
  // A handed-over session also overrides the Android HLS preference, since it
  // is already delivering frames.
  useEffect(() => {
    if (!bigEvent && whepPlaybackId && (handoff || (!preferAndroidHls() && !whepRecentlySilent(whepPlaybackId) && firstWhepRoute(whepSource?.provider === 'mediamtx') !== null)) && !whepFailedRef.current && !timeshiftRef.current.active && !lightOnRef.current) setTransport('whep');
  }, [whepPlaybackId, whepSource?.provider, handoff, bigEvent]);

  // Fetch DHB balance when gift drawer opens
  useEffect(() => {
    setDhbBalance(null);
    if (!showGiftDrawer || !walletAddress || payerUnknown || appTokens) return;
    let cancelled = false;
    import('@/lib/contracts/stream-controller')
      .then(m => m.getDHBBalance(walletAddress))
      .then((bal) => {
        if (!cancelled) {
          const formatted = fromWei(bal);
          setDhbBalance(Number(formatted));
        }
      })
      .catch(() => {
        if (!cancelled) setDhbBalance(null);
      });


  return () => { cancelled = true; };
  }, [showGiftDrawer, walletAddress, giftBalanceVersion, payerUnknown, appTokens]);

  /**
   * WebRTC first (about a second behind), HLS second (a few seconds). HLS is
   * made ready in the background the moment WebRTC starts, so whichever way
   * WebRTC fails, the picture comes from something already loaded.
   */
  useEffect(() => {
    if (transport !== 'whep' || mediaUnavailable || !whepPlaybackId) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let pendingWhep: AbortController | null = null;
    let session: WhepSubscription | null = null;
    let stopWatch: (() => void) | undefined;

    const fallBack = (reason: string) => {
      if (cancelled) return;
      logger.info('Falling back to HLS', { reason, streamId: stream.id });
      // Latched: without it the promote-on-live effect below would flip the
      // transport straight back and the two would trade the element forever.
      whepFailedRef.current = true;
      hlsReasonRef.current = reason;
      // The stream itself cannot be shown over WebRTC in time (silent, refused
      // by the server, or keyframes far apart): next open goes straight to HLS.
      if (reason === 'no frames' || reason === 'refused' || reason === 'slow keyframes') rememberWhepSilent(whepPlaybackId);
      setTransport('hls');
    };

    // A session that negotiates but never delivers media is the worst case:
    // no error to catch and nothing on screen. Each stage gets its own wait.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = (ms: number, reason: string) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!cancelled && !hasRealPicture(video)) void failOver(reason);
      }, ms);
    };

    const selfHosted = whepSource?.provider === 'mediamtx';
    let route: WhepRoute = 'direct';
    let attempts = 0;
    let triedRelay = false;
    let connected = false;
    /** The direct attempt never connected, so a relay that does says why. */
    let directDead = false;

    // A self-hosted stream has a second WebRTC route before HLS: signaling
    // via the api.dehub.io edge with TURN carrying the media. It is for a
    // network that cannot reach the ingest host at all, where the HLS
    // "fallback" below is on the same unreachable host and saves nothing,
    // and for a picture that froze mid-watch. Livepeer streams skip straight
    // to the ladder as before.
    const failOver = async (reason: string) => {
      if (cancelled) return;
      if (hasRealPicture(video) && playbackRequestedRef.current && !broadcastPausedRef.current) {
        incidents.interrupt({ transport: 'webrtc', reason: reason === 'frozen picture' ? reason : 'connection lost' });
        if (!bigEventRef.current) frozenToLightRef.current();
      }
      stopWatch?.();
      // Whatever this attempt still has on the way is no longer wanted.
      const failedAttempt = ++attempts;
      clearTimeout(timer);
      pendingWhep?.abort();
      // Answered, and still no way through for the media: that is this
      // network, not this stream. The next live opens on the route after.
      const blocked = reason === 'no media route' || (route === 'relay' && (reason === 'no answer' || reason === NO_RELAY_CANDIDATE));
      if (selfHosted && blocked) rememberWhepRouteBlocked(route);
      if (route === 'direct' && !connected) directDead = true;
      // The host answered, so HLS will too: show that picture now rather
      // than sit through a second connect. A session that connected and sent
      // nothing is the stream itself, and the relay would only repeat it.
      // The same goes for a stream the server refused, or one HLS will show
      // sooner: neither is the network's doing.
      const streamsOwn = reason === 'refused' || reason === 'not on air' || reason === 'slow keyframes';
      const relayNext = !triedRelay && selfHosted && !streamsOwn && reason !== 'no media route' && !(reason === 'no frames' && connected) && !whepRouteBlocked('relay');
      if (relayNext) {
        triedRelay = true;
        const relay = await fetchTurnServers();
        if (cancelled || failedAttempt !== attempts) return;
        if (relay.length) {
          logger.info('WHEP direct failed; retrying via the signaling edge', {
            reason,
            streamId: stream.id,
          });
          const old = session;
          session = null;
          void old?.stop();
          if (!cancelled) await start('relay', relay);
          return;
        }
      }
      fallBack(reason);
    };

    const start = async (which: WhepRoute, iceServers?: RTCIceServer[]) => {
      const attempt = ++attempts;
      route = which;
      whepRouteRef.current = which;
      if (which === 'relay') triedRelay = true;
      connected = false;
      setIsBuffering(playbackRequestedRef.current);
      arm(WHEP_ANSWER_TIMEOUT_MS, 'no answer');
      const onStateChange = (state: WhepState, detail?: string) => {
        if (cancelled || attempt !== attempts) return;
        if (state === 'playing') {
          connected = true;
          setError(null);
          // The relay carried what the direct route could not: start the
          // next live on it instead of waiting the direct one out again.
          if (which === 'relay' && directDead && selfHosted) rememberWhepRouteBlocked('direct');
          if (!hasRealPicture(video)) arm(WHEP_FRAME_TIMEOUT_MS, 'no frames');
        }
        else if (state === 'reconnecting') setError('reconnecting');
        else if (state === 'failed') void failOver(detail || 'connection failed');
      };
      try {
        // The feed card's session, still running: adopt it instead of
        // negotiating a second one, so the picture never drops.
        const handed = which === 'direct' ? takeLiveSession(whepPlaybackId) : null;
        let opened: WhepSubscription;
        if (handed) {
          handed.setStateListener(onStateChange);
          opened = handed;
          connected = true;
        } else {
          const { subscribeToWhep } = await import('@/lib/livepeer/whep');
          if (cancelled || attempt !== attempts) return;
          const controller = new AbortController();
          pendingWhep = controller;
          try {
            opened = await subscribeToWhep({
              playbackId: whepPlaybackId,
              endpoint: (which === 'relay' ? edgeWhepEndpointFor : whepEndpointFor)({
                provider: whepSource?.provider,
                playbackId: whepPlaybackId,
              }),
              iceServers,
              signal: controller.signal,
              onStateChange,
            });
          } finally {
            if (pendingWhep === controller) pendingWhep = null;
          }
        }
        // Given up on while its answer was on the way: hang it up, or it
        // would take the element back from whatever replaced it.
        if (cancelled || attempt !== attempts) {
          await opened.stop();
          return;
        }
        session = opened;
        whepSessionRef.current = opened;
        video.srcObject = opened.stream;
        stopWatch = watchLiveProgress(video, {
          stallMs: 3500,
          preferVideoFrames: () => true,
          watchInPictureInPicture: true,
          watchWhilePaused: true,
          onProgress: incidents.progress,
          shouldWatch: () => playbackRequestedRef.current && !broadcastPausedRef.current &&
            visualActivity.isLivePlaybackAllowed() && video.videoWidth > 0,
          onStall: () => void failOver('frozen picture'),
        });
        if (!hasRealPicture(video)) {
          if (connected) arm(WHEP_FRAME_TIMEOUT_MS, 'no frames');
          else arm(WHEP_CONNECT_TIMEOUT_MS, 'no media route');
        }
        if (playbackRequestedRef.current && visualActivity.isLivePlaybackAllowed()) {
          await video.play().catch(() => {
            if (!cancelled && attempt === attempts) setIsBuffering(false);
          });
        }
        if (cancelled || attempt !== attempts) return;
        videoPlaybackManager.register(videoId, () => {
          setPlaybackWanted(false);
          video.pause();
          setIsPlaying(false);
        }, undefined, undefined, () => video, true);
      } catch (e) {
        if (cancelled || attempt !== attempts) return;
        // Answered with a refusal: no other route changes that. A 404 is a
        // stream between two broadcasts, which says nothing about the next
        // one, so only the other refusals are remembered.
        if ((e as Error)?.name === 'WhepRefusedError') {
          void failOver((e as { status?: number }).status === 404 ? 'not on air' : 'refused');
        } else void failOver((e as Error)?.message || 'subscribe failed');
      }
    };

    // A network already seen to drop direct media starts on the relay. A
    // session handed over by the feed card is direct and already running.
    const open = async () => {
      if (firstWhepRoute(selfHosted) === 'relay' && !peekLiveSession(whepPlaybackId)) {
        const relay = await fetchTurnServers();
        if (cancelled) return;
        if (relay.length) await start('relay', relay);
        else fallBack('relay unavailable');
        return;
      }
      await start('direct');
    };

    // HLS, loaded in the background while WebRTC tries. Its first playlist
    // also says how far apart this stream's keyframes are: WebRTC can only
    // start on one, so when they are seconds apart HLS shows a picture first.
    // Not for a session handed over by the feed card: its picture is up.
    const standbyUrl = urlsToTry[0];
    let stopNativeStandby: (() => void) | undefined;
    if (!peekLiveSession(whepPlaybackId)) {
      if (playsNativeHls(video, standbyUrl)) {
        stopNativeStandby = warmNativeLiveHls(standbyUrl);
      } else {
        warmLiveHls(standbyUrl, LIVE_HLS_CONFIG, (segmentSeconds) => {
          if (cancelled || segmentSeconds < SLOW_KEYFRAME_SEC || hasRealPicture(video)) return;
          void failOver('slow keyframes');
        });
      }
    }
    // Stop waiting for signalling or a keyframe once HLS has actual media.
    const headStart = setTimeout(() => {
      if (!cancelled && playbackRequestedRef.current && !hasRealPicture(video) && hasWarmFragment(standbyUrl)) {
        fallBack('HLS ready');
      }
    }, 2200);
    const onPicture = () => {
      if (!video.srcObject || !hasRealPicture(video)) return;
      clearTimeout(headStart);
      stopNativeStandby?.();
      dropWarmLiveHls(standbyUrl);
    };
    video.addEventListener('resize', onPicture);
    video.addEventListener('loadeddata', onPicture);
    const stopFollowing = timeshiftControlRef.current?.follow(video);

    void open();

    return () => {
      cancelled = true;
      pendingWhep?.abort();
      clearTimeout(headStart);
      clearTimeout(timer);
      stopWatch?.();
      stopNativeStandby?.();
      if (mediaUnavailableRef.current) dropWarmLiveHls(standbyUrl);
      video.removeEventListener('resize', onPicture);
      video.removeEventListener('loadeddata', onPicture);
      stopFollowing?.();
      videoPlaybackManager.unregister(videoId);
      if (whepSessionRef.current === session) whepSessionRef.current = null;
      // Minimised: the corner window owns the session now.
      if (session && handedToMiniRef.current === session) {
        if (video.srcObject === session.stream) video.srcObject = null;
        return;
      }
      const releaseSession = () => {
        void session?.stop();
        // Leaving a dead srcObject attached stops the HLS path from ever
        // getting a picture onto this element.
        if (session && video.srcObject === session.stream) video.srcObject = null;
      };
      if (mediaUnavailableRef.current) releaseSession();
      else releaseAfterPictureInPicture(video, releaseSession);
    };
    // urlsToTry is read for the standby only; a new list for the same stream
    // must not restart a WebRTC session that is playing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transport, whepPlaybackId, whepSource?.provider, mediaUnavailable, videoId, stream.id, setPlaybackWanted, incidents]);

  const autoQuality = useAutoLight(
    lightPick === 'auto' && liveNow && !streamEnded && (startSurface !== 'card' || immersive || isFullscreen)
      ? lightUrl : null,
    lightOn,
    () => {
      const video = videoRef.current;
      return !!video && !video.paused && !video.seeking && video.readyState >= 3 &&
        !timeshiftRef.current.active && !broadcastPausedRef.current && !document.hidden;
    },
    () => {
      const video = videoRef.current;
      return !!video && playbackWanted && (video.readyState < 2 || !hasRealPicture(video)) && !broadcastPausedRef.current && !document.hidden;
    },
  );
  frozenToLightRef.current = () => {
    if (!broadcastPausedRef.current && !timeshiftRef.current.active && !document.hidden) autoQuality.stall();
  };
  const wantLight = lightPick === 'light' || autoQuality.wanted;
  // Swap to the light copy once it is up; back to the full stream when it
  // is no longer wanted (the viewer picked it). Nothing waits on the server:
  // a copy that does not come up in time just leaves the full stream playing.
  useEffect(() => {
    if (!wantLight || !lightUrl || streamEnded) {
      lightRetryRef.current.reset();
      setReadyLight(null);
      return;
    }
    if (lightRetryRef.current.blocked() || lightOn || !playbackWanted || broadcastPaused || timeshiftRef.current.active) return;
    const controller = new AbortController();
    void waitForLightCopy(lightUrl, controller.signal).then((ready) => {
      if (!ready && !controller.signal.aborted) lightRetryRef.current.failed();
      if (!ready || controller.signal.aborted || timeshiftRef.current.active || document.hidden) return;
      logger.info('Switching to the light copy', { streamId: stream.id });
      lightRetryRef.current.started();
      setReadyLight(lightUrl);
      setTransport('hls');
    });
    return () => controller.abort();
  }, [wantLight, lightUrl, streamEnded, lightOn, stream.id, playbackWanted, broadcastPaused, lightAttempt]);
  // The server runs the copy only while someone keeps asking for it.
  useEffect(() => (lightOn && lightUrl && !broadcastPaused && !streamEnded ? keepLightCopy(lightUrl) : undefined), [lightOn, lightUrl, broadcastPaused, streamEnded]);

  useEffect(() => {
    // The room survives a publisher disconnect but its HLS session does not.
    // Re-enter through the master playlist when the room resumes.
    if (transport !== 'hls' || mediaUnavailable) return;
    const video = videoRef.current;
    const shouldAttemptPlayback = stream.isLive || hasPlaybackUrl;
    if (!video || !shouldAttemptPlayback || hlsUrls.length === 0) return;

    let urlIndex = 0;
    const currentUrl = () => hlsUrls[urlIndex];
    let disposed = false;
    const wanted = () => !disposed && playbackRequestedRef.current && !broadcastPausedRef.current &&
      visualActivity.isLivePlaybackAllowed();
    const canRetry = () => wanted() && navigator.onLine !== false;
    // A moment the viewer just picked is still downloading. Starting over
    // after four seconds threw that away, for ever on a slow connection.
    const stuckCounts = () => canRetry() && !timeshiftRef.current.aim;
    const retry = liveRetry(canRetry);
    const allowWarning = limitLiveWarnings();
    const attachedAt = Date.now();
    let started = false;
    const onProgress = () => {
      started = true;
      if (retry.failures) setError(null);
      retry.progress();
      incidents.progress();
    };
    const resumePlayback = () => {
      if (!wanted()) return;
      setIsBuffering(true);
      void video.play().catch((error: unknown) => {
        if (disposed) return;
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          setPlaybackWanted(false);
          setError(null);
        }
        setIsBuffering(false);
      });
    };
    // Only restore an intentional rewind. At the edge the old segment may
    // have disappeared while the network was down.
    let hlsForEdge: Hls | null = null;
    const applyResume = () => {
      const want = timeshiftRef.current.resume;
      if (!want) return;
      const edge = liveEdgeOf(video, hlsForEdge);
      if (edge == null) return;
      timeshiftRef.current.resume = null;
      const behind = want.behind + (Date.now() - want.at) / 1000;
      const time = timeForBehind(edge, seekStartOf(video, hlsForEdge), behind);
      const { aim } = timeshiftRef.current;
      if (aim && !aim.live) aim.time = time;
      video.currentTime = time;
    };
    video.addEventListener('loadedmetadata', applyResume);
    video.addEventListener('loadeddata', applyResume);
    video.addEventListener('canplay', applyResume);
    const stopFollowing = timeshiftControlRef.current?.follow(video);
    const stopResumeListeners = () => {
      stopFollowing?.();
      video.removeEventListener('loadedmetadata', applyResume);
      video.removeEventListener('loadeddata', applyResume);
      video.removeEventListener('canplay', applyResume);
    };
    /** Remember the spot before a reload, so the reload carries on from it. */
    const holdPlace = () => {
      if (!timeshiftRef.current.active || timeshiftRef.current.resume) return;
      const edge = liveEdgeOf(video, hlsForEdge);
      if (edge == null) return;
      timeshiftRef.current.resume = { behind: Math.max(0, edge - video.currentTime), at: Date.now() };
    };

    // Native HLS where the browser has it (Safari, iOS): cooler than hls.js
    // and skips its download. Not for a self-hosted ladder carrying Opus,
    // which a positive native probe does not promise to play — the server's
    // AAC copy, which is what such a browser is handed, is fine.
    if (playsNativeHls(video, currentUrl())) {
      const loadCurrent = () => {
        holdPlace();
        video.src = currentUrl();
        video.load();
        resumePlayback();
      };
      const retryNative = (reason: string) => {
        if (!wanted() || retry.pending) return;
        incidents.interrupt({ transport: 'native_hls', reason });
        if (lightOn && !urlIndex) {
          lightRetryRef.current.failed();
          setReadyLight(null);
          return;
        }
        const next = (urlIndex + 1) % hlsUrls.length;
        setError(next ? 'alternateSource' : 'reconnecting');
        retry.schedule(() => {
          urlIndex = next;
          loadCurrent();
        }, next ? 0 : Math.min(500 * 2 ** Math.min(retry.failures, 3), 3000));
      };
      const onNativeError = () => retryNative('media-error-' + (video.error?.code ?? 0));
      const onNativeEnded = () => retryNative('playlist-ended');
      const onOnline = () => {
        if (!canRetry()) return;
        if (retry.pending) retry.run();
        else if (video.error || video.ended || retry.failures) loadCurrent();
      };
      window.addEventListener('online', onOnline);
      // A viewer who paused or rewound goes back to their own place.
      const stopSteady = openNativeLiveSteady(video, () => timeshiftRef.current.active);
      const stopWatch = watchLiveProgress(video, {
        stallMs: bigEvent ? 8000 : 4000,
        watchInPictureInPicture: true,
        watchWhilePaused: true,
        preferVideoFrames: () => hasRealPicture(video),
        shouldWatch: stuckCounts,
        onProgress,
        onStall: (count) => {
          if (retry.pending || (!started && Date.now() - attachedAt < 12_000)) return;
          if (started && !bigEvent) frozenToLightRef.current();
          if (count === 1 && !video.error && !video.ended && started) {
            incidents.interrupt({ transport: 'native_hls', reason: 'frozen picture' });
            const edge = nativeLiveEdge(video);
            if (!timeshiftRef.current.active && edge != null && edge > video.currentTime + 1) video.currentTime = edge;
            resumePlayback();
          } else retryNative('frozen picture');
        },
      });
      video.addEventListener('error', onNativeError);
      video.addEventListener('ended', onNativeEnded);
      video.src = hlsUrls[0];
      resumePlayback();
      videoPlaybackManager.register(videoId, () => {
        setPlaybackWanted(false);
        video.pause();
        setIsPlaying(false);
      }, undefined, undefined, () => video, true);
      return () => {
        disposed = true;
        retry.cancel();
        stopWatch();
        stopSteady();
        stopResumeListeners();
        video.removeEventListener('error', onNativeError);
        window.removeEventListener('online', onOnline);
        video.removeEventListener('ended', onNativeEnded);
        if (mediaUnavailableRef.current) {
          video.removeAttribute('src');
          video.load();
        }
        videoPlaybackManager.unregister(videoId);
      };
    }

    let stopHlsWatch: (() => void) | undefined;
    let removeHlsListeners: (() => void) | undefined;
    (async () => {
    // Made ready while WebRTC was trying: playlists and the first piece of
    // video are already here, so attaching the element is all that is left.
    const warmed = await (takeWarmLiveHls(currentUrl()) ?? null);
    if (disposed) {
      warmed?.hls.destroy();
      return;
    }
    const { default: Hls } = warmed ? { default: warmed.Hls } : await import('hls.js');
    if (disposed) return;
    if (Hls.isSupported()) {
      const hls = warmed?.hls ?? createLiveHls(Hls, {
        ...LIVE_HLS_CONFIG,
        ...(bigEvent ? BIG_EVENT_HLS_CONFIG : {}),
      });

      hlsForEdge = hls;
      const reload = () => {
        if (!canRetry()) return;
        holdPlace();
        hls.loadSource(currentUrl());
        resumePlayback();
      };
      const retryHls = (reason: string, httpStatus?: number, media = false) => {
        if (!wanted() || retry.pending) return;
        incidents.interrupt({ transport: 'hls', reason, httpStatus });
        if (lightOn && !urlIndex) {
          lightRetryRef.current.failed();
          setReadyLight(null);
          return;
        }
        const failures = retry.failures;
        const alternate = startupFailover(!!stream.isLive, started, hlsUrls.length, failures + 1);
        setError(started ? 'reconnecting' : 'connecting');
        retry.schedule(() => {
          if (media && failures === 0) {
            hls.recoverMediaError();
            resumePlayback();
            return;
          }
          // A dead audio track needs a new playlist too. After startup try
          // the current source once, then rotate without a 20-retry wait.
          if (alternate) urlIndex = alternate.next;
          else if (failures > 0) urlIndex = (urlIndex + 1) % hlsUrls.length;
          reload();
        }, alternate?.delay);
      };
      const onEnded = () => retryHls('playlist-ended');
      const onOnline = () => {
        if (!canRetry()) return;
        if (retry.pending) retry.run();
        else if (video.error || video.ended || retry.failures) reload();
      };
      video.addEventListener('ended', onEnded);
      window.addEventListener('online', onOnline);
      removeHlsListeners = () => {
        video.removeEventListener('ended', onEnded);
        window.removeEventListener('online', onOnline);
      };
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (disposed) return;
        if (data.fatal) {
          if (wanted() && allowWarning('fatal:' + data.details)) {
            logger.error('HLS Fatal Error', { type: data.type, details: data.details, httpStatus: data.response?.code });
          }
          retryHls(data.details, data.response?.code, data.type === Hls.ErrorTypes.MEDIA_ERROR);
        } else if (allowWarning(data.details)) {
          logger.warn('HLS Non-fatal error', { type: data.type, details: data.details, httpStatus: data.response?.code });
        }
      });
      if (!warmed) hls.loadSource(currentUrl());
      if (timeshiftRef.current.resume) {
        // Looking back from WebRTC: open on that moment. Opening on live and
        // stepping back from there downloads two moments to show one.
        setIsBuffering(playbackRequestedRef.current);
        openLiveAt(hls, Hls.Events, video, () => timeshiftControlRef.current?.takeMoment(hls) ?? null, () => {
          if (disposed) return;
          hls.on(Hls.Events.LEVEL_LOADED, applyResume);
          resumePlayback();
        });
      } else {
        hls.on(Hls.Events.LEVEL_LOADED, applyResume);
        hls.attachMedia(video);
        resumePlayback();
      }

      stopHlsWatch = watchLiveProgress(video, {
        stallMs: bigEvent ? 10000 : 4000,
        watchInPictureInPicture: true,
        watchWhilePaused: true,
        preferVideoFrames: () => hasRealPicture(video),
        shouldWatch: stuckCounts,
        onProgress,
        onStall: (count) => {
          if (retry.pending || (!started && Date.now() - attachedAt < 12_000)) return;
          if (started && !bigEvent) frozenToLightRef.current();
          if (count === 1 && started && !video.error && !video.ended && !retry.failures) {
            incidents.interrupt({ transport: 'hls', reason: 'frozen picture' });
            const sync = hls.liveSyncPosition;
            if (!timeshiftRef.current.active && sync != null && sync > video.currentTime + 1) video.currentTime = sync;
            hls.startLoad(video.currentTime);
            resumePlayback();
          } else retryHls('frozen picture');
        },
      });

      hlsRef.current = hls;
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = currentUrl();
    }
    })().catch(() => {
      // hls.js chunk failed to load (flaky network / deploy skew)
      if (!disposed) setError('unavailable');
    });

    videoPlaybackManager.register(videoId, () => {
      setPlaybackWanted(false);
      video.pause();
      setIsPlaying(false);
    }, undefined, undefined, () => video, true);

    return () => {
      disposed = true;
      removeHlsListeners?.();
      stopHlsWatch?.();
      stopResumeListeners();
      retry.cancel();
      const hls = hlsForEdge;
      if (hlsRef.current === hls) hlsRef.current = null;
      if (mediaUnavailableRef.current) {
        hls?.destroy();
        video.removeAttribute('src');
        video.load();
      } else releaseAfterPictureInPicture(video, () => hls?.destroy());
      videoPlaybackManager.unregister(videoId);
    };
    // Include the end latch in mediaUnavailable so a late live update runs
    // this effect again once the video element has actually mounted.
  }, [stream.isLive, videoId, hasPlaybackUrl, hlsUrls, mediaUnavailable, transport, bigEvent, lightOn, lightUrl, incidents, setPlaybackWanted]);

  const togglePlay = useCallback(() => {
    if (!visualActivity.isLivePlaybackAllowed()) return;
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying || isBuffering) {
      setPlaybackWanted(false);
      setError(null);
      setIsBuffering(false);
      // A pause is a place to come back to. WebRTC keeps nothing behind the
      // edge, so the paused frame stays up while the HLS copy loads under it
      // and Play carries on from here instead of from live.
      if (!streamEnded && stream.isLive && hasPlaybackUrl) {
        const onWhep = transportRef.current === 'whep';
        timeshiftRef.current = {
          active: true,
          fromWhep: onWhep || timeshiftRef.current.fromWhep,
          // Paused on the way to a place just picked: still headed there.
          resume: onWhep ? { behind: 0, at: Date.now() } : timeshiftRef.current.resume,
          aim: onWhep || timeshiftRef.current.aim?.live ? null : timeshiftRef.current.aim,
        };
        if (onWhep) {
          holdPicture(video);
          setTransport('hls');
        }
      }
      video.pause();
      videoPlaybackManager.stop(videoId);
    } else {
      setPlaybackWanted(true);
      setError(null);
      setIsBuffering(true);
      videoPlaybackManager.play(videoId);
      video.play().catch(() => {
        setIsBuffering(false);
        setIsPlaying(false);
        setError('playFailed');
      });
    }
  }, [isPlaying, isBuffering, videoId, streamEnded, stream.isLive, hasPlaybackUrl, setPlaybackWanted]);

  /**
   * Pause, rewind and back-to-live, for the timeline and the LIVE tag. Built
   * once: the controls read `snapshot` themselves, so moving along the
   * timeline never re-renders this card around the playing video.
   */
  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;
  const timeshiftLiveRef = useRef(false);
  timeshiftLiveRef.current = !!stream.isLive && !streamEnded && hasPlaybackUrl;
  const startedAtRef = useRef(stream.startedAt);
  startedAtRef.current = stream.startedAt;
  const hlsUrlRef = useRef(urlsToTry[0]);
  hlsUrlRef.current = urlsToTry[0];
  const whepProviderRef = useRef(whepSource?.provider);
  whepProviderRef.current = whepSource?.provider;
  const timeshift = useMemo(() => createTimeshiftControl({
    state: timeshiftRef,
    video: () => (timeshiftLiveRef.current ? videoRef.current : null),
    hls: () => hlsRef.current,
    transport: () => transportRef.current,
    wanted: () => playbackRequestedRef.current,
    windowSec: () => windowForAge(startedAtRef.current ? (Date.now() - new Date(startedAtRef.current).getTime()) / 1000 : null),
    toHls: (video) => {
      holdPicture(video);
      setTransport('hls');
    },
    play: (video) => {
      setPlaybackWanted(true);
      setError(null);
      videoPlaybackManager.play(videoId);
      void video.play().catch((error: unknown) => {
        // Cut short by the next jump, which plays by itself.
        if (!(error instanceof DOMException && error.name === 'AbortError')) setIsBuffering(false);
      });
    },
    togglePlay: () => togglePlayRef.current(),
    // On WebRTC there is no HLS yet: its playlists and headers are fetched
    // while the finger is still on the line.
    prepare: () => {
      const url = hlsUrlRef.current;
      const video = videoRef.current;
      if (!url || !video?.srcObject || bigEventRef.current) return;
      if (playsNativeHls(video, url)) {
        warmNativeLiveHls(url);
        return;
      }
      const known = peekWarmLiveHls(url);
      warmLiveHls(url, { ...LIVE_HLS_CONFIG, startFragPrefetch: false });
      if (known) return;
      void peekWarmLiveHls(url)?.then((standby) => {
        if (!standby) return;
        const headers = () => fetchPiecesAhead(standby.hls);
        standby.hls.once(standby.Hls.Events.LEVEL_LOADED, headers);
        standby.hls.once(standby.Hls.Events.AUDIO_TRACK_LOADED, headers);
      });
    },
    lookAt: (behind) => {
      const fetchAt = (hls: Hls) => {
        const edge = hls.liveSyncPosition;
        const video = videoRef.current;
        if (edge == null || !video) return;
        const time = timeForBehind(edge, seekStartOf(video, hls), behind);
        for (let i = 0; i < video.buffered.length; i++) {
          if (!video.srcObject && video.buffered.start(i) <= time && video.buffered.end(i) > time) return;
        }
        fetchPiecesAhead(hls, time);
      };
      if (hlsRef.current) fetchAt(hlsRef.current);
      else void peekWarmLiveHls(hlsUrlRef.current)?.then((standby) => { if (standby) fetchAt(standby.hls); });
    },
    // Back to live from HLS is on screen already. WebRTC, a second behind
    // instead of a few, takes over once it has a picture of its own.
    rejoinWhep: async (signal) => {
      const playbackId = whepPlaybackIdRef.current;
      const provider = whepProviderRef.current;
      if (!playbackId || !provider || whepFailedRef.current || bigEventRef.current || lightOnRef.current) return;
      if (firstWhepRoute(provider === 'mediamtx') !== 'direct') return;
      const session = await openReadyWhep({ playbackId, provider, signal });
      if (!session) return;
      const video = videoRef.current;
      if (!video || !timeshiftLiveRef.current || timeshiftRef.current.active || transportRef.current !== 'hls' || !playbackRequestedRef.current) {
        void session.stop();
        return;
      }
      holdPicture(video);
      stashLiveSession(playbackId, session, video);
      timeshiftRef.current = freshTimeshift();
      setTransport('whep');
    },
  }), [videoId, setPlaybackWanted]);
  timeshiftControlRef.current = timeshift;
  useEffect(() => () => {
    timeshift.dispose();
    dropPiecesAhead();
  }, [timeshift]);
  const behindLive = useCallback(() => timeshift.snapshot()?.behind ?? 0, [timeshift]);
  // A viewer who paused or rewound clips what they are looking at, not the edge.
  clipMomentRef.current = () => {
    if (streamEnded) return replayRef.current ? { at: replayRef.current.currentTime } : {};
    const behind = timeshift.snapshot()?.behind ?? 0;
    return behind > BEHIND_LIVE_SEC ? { behind: Math.round(behind) } : {};
  };

  /**
   * Back from another tab or app: still the same player and the same room,
   * so carry on from the live edge — no reload, no spinner. Also covers a
   * browser that paused the element on its own while hidden, and a bfcache
   * restore after `pagehide` stopped every player on the page.
   */
  useEffect(() => {
    if (streamEnded) return;
    const resume = () => {
      const video = videoRef.current;
      if (!video || !playbackRequestedRef.current || broadcastPausedRef.current || !visualActivity.isLivePlaybackAllowed()) return;
      // Behind on purpose (rewound along the timeline): stay there.
      if (!timeshiftRef.current.active) catchUpToLiveEdge(video, hlsRef.current);
      if (video.paused) void video.play().catch(() => undefined);
    };
    const stopListening = onReturnToTab(resume);
    return stopListening;
  }, [streamEnded]);
  useEffect(() => {
    if (!livePlaybackAllowed || streamEnded) return;
    const video = videoRef.current;
    if (video?.paused && playbackRequestedRef.current && (video.srcObject || video.currentSrc)) {
      void video.play().catch(() => undefined);
    }
  }, [livePlaybackAllowed, streamEnded]);

  // Switching tabs drops the live into a floating window where the browser
  // can (Chrome/Edge/Safari); the button below does it by hand anywhere.
  useAutoPictureInPicture(videoRef, isPlaying && !streamEnded);
  const inPictureInPicture = usePictureInPicture(videoRef);
  const [pipAvailable, setPipAvailable] = useState(false);
  useEffect(() => { setPipAvailable(canPictureInPicture(videoRef.current)); }, [streamEnded, transport]);
  const togglePip = useCallback(() => { void togglePictureInPicture(videoRef.current); }, []);

  /*
   * Minimise: keep the live playing in a corner window (or as a listen bar)
   * while the viewer browses. The running WebRTC session and an audience
   * seat go with it, so the picture never drops and the creator never sees
   * a leave and a join.
   */
  const canHandOffLive = !!stream.streamId && !!stream.isLive && !streamEnded && hasPlaybackUrl;
  const canMinimise = !swipeFeed && canHandOffLive;
  const closeSwipeFeed = swipeFeed?.onClose;
  const minimisingRef = useRef(false);
  const navigateToAudienceProfile = useCallback((path: string) => {
    closeSwipeFeed?.();
    navigate(path);
  }, [closeSwipeFeed, navigate]);

  const minimiseLive = useCallback(async (mode: LiveMiniMode = 'video', profile?: string) => {
    if (minimisingRef.current) return;
    const streamId = stream.streamId;
    const video = videoRef.current;
    // GatedMedia only mounts the video after the viewer has access. The
    // audience sheet can still open a profile when no video can be handed off.
    if (!(profile ? canHandOffLive : canMinimise) || !streamId || !video) {
      if (profile) navigateToAudienceProfile(profile);
      return;
    }
    minimisingRef.current = true;
    const currentPath = `${window.location.pathname}${window.location.search}`;
    const path = closeSwipeFeed ? `/app/post/${stream.tokenId ?? stream.id}` : currentPath;
    let seat: { leave: () => void } | null = null;
    if (!isOwnStream) {
      const presence = await import('@/lib/api/dehub/stream-presence').catch(() => null);
      if (currentPath !== `${window.location.pathname}${window.location.search}` || !containerRef.current) {
        minimisingRef.current = false;
        return;
      }
      if (videoRef.current !== video) {
        minimisingRef.current = false;
        if (profile) navigateToAudienceProfile(profile);
        return;
      }
      try {
        seat = presence?.joinStreamPresence(streamId) ?? null;
      } catch {
        // A temporary presence failure does not stop the media handoff.
      }
    }
    const session = transportRef.current === 'whep' ? whepSessionRef.current : null;
    const playingUrl = hlsRef.current?.url ?? video.currentSrc;
    // The light copy goes along: a line that needed it here needs it there.
    const urls = playingUrl && hlsUrls.includes(playingUrl)
      ? [playingUrl, ...hlsUrls.filter((url) => url !== playingUrl)]
      : hlsUrls;
    if (session) handedToMiniRef.current = session;
    openLiveMini({
      streamId,
      playbackId: whepPlaybackId,
      muted: video.muted || video.volume === 0,
      paused: !playbackRequestedRef.current,
      urls,
      title: stream.title,
      host: stream.creatorUsername ? `@${stream.creatorUsername}` : stream.streamer,
      avatar: stream.avatar,
      path,
      session,
      poster: snapshotLiveFrame(video),
      seat,
      mode,
    });
    if (isFullscreen) toggleFullscreen();
    if (profile) navigateToAudienceProfile(profile);
    else if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/app');
  }, [canHandOffLive, canMinimise, stream.streamId, stream.tokenId, stream.id, stream.title, stream.creatorUsername, stream.streamer, stream.avatar, isOwnStream, whepPlaybackId, hlsUrls, isFullscreen, toggleFullscreen, navigate, closeSwipeFeed, navigateToAudienceProfile]);

  // A second live next to this one: offered while somebody else is on air.
  const canPair = !!postPage && canMinimise && !isOwnStream && canPairLive(stream);
  const { lives: otherLives } = useOtherLives([stream.streamId], { enabled: canPair });
  const [pickingSecond, setPickingSecond] = useState<boolean | null>(null);
  useEffect(() => {
    if (!canPair || !stream.streamId) return;
    return offerDuoHandover(stream.streamId, () => {
      const video = videoRef.current;
      if (!video) return { muted: false };
      const session = transportRef.current === 'whep' ? whepSessionRef.current : null;
      const poster = snapshotLiveFrame(video);
      const { left, top, width, height } = video.getBoundingClientRect();
      const ratio = video.videoWidth / video.videoHeight || width / height;
      const w = Math.min(width, height * ratio);
      const h = w / ratio;
      if (session && whepPlaybackId) {
        handedToMiniRef.current = session;
        stashLiveSession(whepPlaybackId, session, video);
      }
      return { poster, muted: video.muted || video.volume === 0, rect: { x: left + (width - w) / 2, y: top + (height - h) / 2, w, h } };
    });
  }, [canPair, stream.streamId, whepPlaybackId]);
  const secondLiveRow = (Item: typeof DropdownMenuItem | typeof LiveHoldRow) => canPair && otherLives.length > 0 && (
    <Item
      onClick={() => setPickingSecond(true)}
      className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
    >
      <Columns2 className="w-4 h-4" /> {t('live.duoOpen', { defaultValue: 'Watch two lives' })}
    </Item>
  );

  const openAudienceProfile = useCallback((path: string) => {
    void minimiseLive('video', path);
  }, [minimiseLive]);
  // Someone in a ranking on the picture: their profile, with the stream kept playing.
  const openRanked = useCallback((user: { username?: string; address?: string }) => {
    const path = personPath(user);
    if (path) void minimiseLive('video', path);
  }, [minimiseLive]);

  /**
   * Hold the OS media session while this stream is audible, keyed on the
   * same `videoId` the playback manager uses. No seek handlers: live has
   * nowhere to scrub to.
   */
  useEffect(() => {
    if (!isPlaying || isMuted || streamEnded) {
      releaseMediaSession(videoId);
      return;
    }
    claimMediaSession(
      videoId,
      {
        title: stream.title || _copy("copy.fe1ed8de5976", { defaultValue: "Riftn live" }),
        artist: stream.streamer,
        artwork: stream.thumbnail || null,
      },
      {
        play: togglePlay,
        pause: togglePlay,
        stop: togglePlay,
      },
    );
    setMediaSessionPlaying(videoId, true);
  }, [isPlaying, isMuted, streamEnded, videoId, stream.title, stream.streamer, stream.thumbnail, togglePlay, _copy]);

  // A card scrolled out of the virtualised feed, or a route change, must not
  // leave the OS holding a session for a player that is gone.
  useEffect(() => () => releaseMediaSession(videoId), [videoId]);

  // On screen as a guest: the broadcast runs seconds behind, so letting it
  // play would hand the guest their own voice back. Silence it while the
  // guest room is open; they unmute themselves after, as with any stream.
  const quietForGuestRoom = useCallback((open: boolean) => {
    if (!open) return;
    const video = videoRef.current;
    if (video) video.muted = true;
    setIsMuted(true);
  }, []);

  // The speaker's own level (the same saved level every video uses). Hover the
  // speaker on a desktop and a slider comes up; click still mutes.
  const volume = useMediaVolume();
  // Gifts are heard as loud as the stream, and not at all while it is muted.
  const giftVolumeRef = useRef(0);
  giftVolumeRef.current = isMuted ? 0 : volume;
  const giftVolume = useCallback(() => giftVolumeRef.current, []);
  const [volumeOpen, setVolumeOpen] = useState(false);
  useEffect(() => {
    for (const el of [videoRef.current, replayRef.current]) if (el) el.volume = volume;
  }, [volume, isPlaying, streamEnded]);
  /** Dragging to zero mutes and dragging off zero unmutes, so the icon and slider agree. */
  const setVolumeTo = useCallback((next: number) => {
    const level = Math.max(0, Math.min(1, next));
    vpSetVolume(level);
    const video = videoRef.current ?? replayRef.current;
    if (video) video.volume = level;
    const shouldMute = level === 0;
    if (shouldMute !== isMuted) {
      if (video) video.muted = shouldMute;
      setIsMuted(shouldMute);
      videoPlaybackManager.globalMuted = shouldMute;
    }
  }, [isMuted]);

  const toggleMute = useCallback(() => {
    // Whichever video is on screen. An ended stream with a recording plays
    // through `replayRef` and never mounts the live element at all, so this
    // used to return on the first line and the mute button did nothing at
    // all on a replay — which is most of what anyone opens after the fact.
    const video = videoRef.current ?? replayRef.current;
    if (!video) return;

    video.muted = !isMuted;
    setIsMuted(!isMuted);
    videoPlaybackManager.globalMuted = !isMuted;
    rememberVisitorMute(!isMuted);
  }, [isMuted]);

  // A shared live opened without an account is heard as well as seen.
  const tapForSound = useVisitorLiveSound(
    startSurface !== 'card' && !authLoading && !isAuthenticated && !!stream.isLive && !streamEnded && isPlaying && !roomPreview,
    isMuted,
    toggleMute,
  );


  // Muting the stream mutes the tip readings with it, and cuts one already
  // mid-sentence. They are synthesised locally, so nothing about the player's
  // own volume would otherwise touch them — a viewer who muted a stream in a
  // quiet room would otherwise have had tip messages read out loud at them.
  useEffect(() => {
    setTipTtsEnabled(!isMuted);
  }, [isMuted]);
  // Leaving the live also ends the tip being read. A minimised live plays on,
  // so its reading may finish.
  useEffect(() => () => { if (!minimisingRef.current) stopTipTts(); }, []);


  // The on-chain tip path encodes the tokenId with BigInt(), so it must be
  // the numeric NFT tokenId — the livestream-API fallback route can hand this
  // card a 24-hex Mongo _id as stream.id, which would throw mid-flow (after
  // a possible approval tx). Gate gifting on it instead.
  const numericTokenId = /^\d+$/.test(stream.id) ? stream.id : undefined;
  // The post the action row works on. On the /api/live path stream.id is the
  // stream's ObjectId, and parseInt of a hex id like "6b23..." reads 6, so
  // reactions and reposts went to someone else's post (or nowhere).
  const postTokenId = /^[1-9]\d*$/.test(stream.tokenId ?? '') ? Number(stream.tokenId) : numericTokenId ? Number(numericTokenId) : undefined;

  // Repost from the live action row, same call a video post makes. Without
  // it the share button's Repost said "not available" on every stream.
  const handleRepost = useCallback(async () => {
    if (!walletAddress) { openLoginModal(); throw new Error('signed out'); }
    if (!postTokenId) throw new Error('no post');
    try {
      await repostPost(postTokenId);
      queryClient.invalidateQueries({ queryKey: ['unified-feed'], refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: ['user-reposts'], refetchType: 'none' });
    } catch (err) {
      toast.error(_copy("copy.7527dc6722fc", { defaultValue: "Couldn't repost" }));
      throw err;
    }
  }, [postTokenId, walletAddress, openLoginModal, queryClient, _copy]);

  // The real payment: an on-chain DHB tip to the streamer on Base, recorded
  // in tip_records under the NFT tokenId (feeding the post tip counter and
  // the backend's receivedTips crediting). onSubmitted then records it on the
  // stream itself so the activity log and GiftSent broadcast fire.
  const { tip: sendGiftTip, isTipping: isSendingGift } = useTipPayment({
    creatorAddress: stream.creatorId,
    tokenId: numericTokenId,
    onSubmitted: (txHash, paid) => {
      ownGiftHashes.current.add(String(txHash).toLowerCase());
      const paidToken = sendingGiftToken.current;
      sendingGiftToken.current = null;
      // Tiers, celebrations and the stream total are all in DHB.
      const amount = paidToken ? Math.round(paid / DHB_PRELISTING_USD) : paid;
      if (!paidToken) addToTipTotal(amount);
      if (!apiStreamId || !stream.creatorId) return;
      // Play the celebration the sender paid for straight away, before the
      // record round-trips.
      const spokenMessage = giftMessage.trim().slice(0, MAX_TTS_CHARS);
      playGift({
        amount,
        selectedTier: tierFromAmount(amount).name,
        username: t('liveGift.you', 'You'),
        avatarImageUrl: user?.avatarImageUrl,
        address: walletAddress ?? undefined,
        faceName: user?.displayName || user?.username,
        message: spokenMessage || undefined,
      }, true);
      // The sender hears their own message on the same beat as the celebration
      // they paid for. Their echo off `streamer.tip` is dropped on the wallet
      // address, so this is the only place it is spoken for them.
      const ownVoice = giftVoice;
      if (!ownVoice) speakTipMessage(spokenMessage);
      const payload: SendGiftData = {
        transactionHash: txHash,
        tokenId: stream.id,
        amount,
        recipient: stream.creatorId,
        tokenAddress: paidToken?.address ?? DHB_TOKEN.address,
        // The tier the amount bought, by its English name. Mobile's viewer
        // reads exactly this field to choose which celebration to play, so a
        // web gift without it was downgraded to the bottom tier on every
        // phone in the room.
        selectedTier: tierFromAmount(amount).name,
        // The line the room hears read out. The backend already carries it
        // through to `gift.meta.message` on the `streamer.tip` broadcast, so
        // filling it in is the whole of the wire work for tip-to-speech.
        message: spokenMessage || undefined,
        timestamp: Date.now(),
      };
      // The backend accepts gift records only while ITS status is LIVE or
      // PAUSED, which flips on the Livepeer ingest webhook — often seconds
      // after this card already renders live (the platform flags streams
      // live before ingest connects). Retry with backoff so a gift sent in
      // that window still lands in the activity feed. The DHB itself already
      // moved on-chain either way.
      const record = (attempt: number) => {
        gift(apiStreamId, payload).catch((err) => {
          if (attempt < 3) {
            setTimeout(() => record(attempt + 1), attempt === 1 ? 8000 : 20000);
          } else {
            logger.warn('Gift activity record failed after retries', err);
          }
        });
      };
      if (!ownVoice) {
        record(1);
        return;
      }
      // The payment is already on its way, so a recording that will not
      // store falls back to the typed line rather than holding the gift.
      uploadTipVoice(ownVoice.blob)
        .then((voice) => {
          payload.voice = voice;
          speakTipMessage(spokenMessage, voice);
        })
        .catch(() => speakTipMessage(spokenMessage))
        .finally(() => record(1));
    },
    onSuccess: () => {
      setGiftAmount.complete(giftAmount, '');
      setGiftMessage.complete(giftMessage, '');
      clearGiftVoice();
    },
  });

  /** One key per gift attempt, kept across a retry so a gift can't be paid twice. */
  const appGiftKey = useRef<string | null>(null);
  const [sendingAppGift, setSendingAppGift] = useState(false);
  const sendAppGift = async (amount: number) => {
    if (!numericTokenId || !stream.creatorId) return;
    if (!appGiftKey.current) appGiftKey.current = newAppTokenKey();
    noteSentGift(appGiftKey.current);
    setSendingAppGift(true);
    try {
      // The recording is stored before anything is paid: a gift is never
      // charged for a voice the room then would not hear.
      let voice: string | undefined;
      if (giftVoice) {
        try {
          voice = await uploadTipVoice(giftVoice.blob);
        } catch {
          toast.error(t('liveGift.voiceFailed', 'Your recording was not sent. Try again, or remove it.'));
          setShowGiftDrawer(true);
          return;
        }
      }
      const res = await tipWithAppTokens({
        tokenId: numericTokenId,
        to: stream.creatorId,
        amount: toTokenAmount(amount),
        key: appGiftKey.current,
        selectedTier: tierFromAmount(amount).name,
        message: giftMessage.trim().slice(0, MAX_TTS_CHARS) || undefined,
        voice,
      });
      appGiftKey.current = null;
      const paid = Number(res.amount) || amount;
      addToTipTotal(paid);
      queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
      const spokenMessage = giftMessage.trim().slice(0, MAX_TTS_CHARS);
      playGift({
        amount: paid,
        selectedTier: tierFromAmount(paid).name,
        username: t('liveGift.you', 'You'),
        avatarImageUrl: user?.avatarImageUrl,
        address: walletAddress ?? undefined,
        faceName: user?.displayName || user?.username,
        message: spokenMessage || undefined,
      }, true);
      speakTipMessage(spokenMessage, voice);
      toast.success(t('tip.appSent', 'Tip of {{amount}} tokens sent', { amount: paid.toLocaleString() }));
      // The server puts a paid tip in the room itself. This second record is
      // for the window where the stream is on air but the server has not
      // marked it so yet; a receipt already recorded changes nothing.
      if (res.receipt && apiStreamId) {
        ownGiftHashes.current.add(res.receipt.toLowerCase());
        const payload = {
          transactionHash: res.receipt,
          tokenId: stream.id,
          amount: paid,
          recipient: stream.creatorId,
          tokenAddress: 'app-dhb',
          selectedTier: tierFromAmount(paid).name,
          message: spokenMessage || undefined,
          voice,
          timestamp: Date.now(),
        };
        const record = (attempt: number) => {
          gift(apiStreamId, payload).catch((err) => {
            if (attempt < 3) setTimeout(() => record(attempt + 1), attempt === 1 ? 8000 : 20000);
            else logger.warn('Token gift activity record failed after retries', err);
          });
        };
        record(1);
      }
      setGiftAmount.complete(giftAmount, '');
      setGiftMessage.complete(giftMessage, '');
      clearGiftVoice();
    } catch (err: any) {
      // The server answered (not enough Tokens, tips off...): that attempt is
      // over. A dropped connection keeps the key, so the next tap finishes
      // the same gift instead of paying twice.
      if (refused(err)) appGiftKey.current = null;
      toast.error(err?.message || t('tip.appFailed', 'Your tip was not sent. Try again.'));
    } finally {
      setSendingAppGift(false);
    }
  };

  const handleSendGift = useCallback(() => {
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    if (streamEnded) {
      toast.info(_copy("copy.05f74cfe05cd", { defaultValue: "Stream ended, tune in live to engage" }));
      return;
    }
    if (!numericTokenId) {
      toast.error(_copy("copy.e1d1843963c8", { defaultValue: "Gifting is unavailable for this stream" }));
      return;
    }
    const amount = Number(giftAmount);
    if (!Number.isFinite(amount) || amount < minimumGift) {
      toast.error(dhbText(_copy("copy.645b3cac6cc1", { defaultValue: "Minimum gift is {{value1}} tokens", value1: minimumGift })));
      return;
    }
    if (appTokens) {
      if (appGiftBalance != null && amount > appGiftBalance) {
        toast.error(t('liveGift.notEnoughTokens', 'Not enough tokens for this gift'));
        return;
      }
      setShowGiftDrawer(false);
      void sendAppGift(amount);
      return;
    }
    // The drawer goes away on the tap. The chain work runs behind it with
    // its own progress and error toasts, and the celebration plays over the
    // stream the moment the operation is submitted — nobody should sit in a
    // sheet watching a spinner for a payment that is already on its way. The
    // amount and message stay in state until it succeeds, so a failed send
    // reopens with everything still filled in.
    if (giftDirect) {
      const cost = giftCostIn(amount);
      const balance = giftPayWith ? Number(giftPayWith.balance) / 10 ** giftPayWith.decimals : 0;
      if (cost > balance) {
        toast.error(t('liveGift.notEnoughToken', { symbol: giftDirect.symbol, defaultValue: 'Not enough {{symbol}} for this gift' }));
        return;
      }
      setShowGiftDrawer(false);
      sendingGiftToken.current = giftDirect;
      void sendGiftTip(cost, giftDirect).finally(() => { sendingGiftToken.current = null; });
      return;
    }
    setShowGiftDrawer(false);
    if (!giftPayWith || !walletAddress) {
      void sendGiftTip(amount);
      return;
    }
    setFundingGift(true);
    void fundTipFromSource(giftPayWith, amount, walletAddress, t)
      .then(ready => { if (ready) return sendGiftTip(amount); })
      .finally(() => setFundingGift(false));
  }, [isAuthenticated, openLoginModal, streamEnded, numericTokenId, giftAmount, sendGiftTip, giftPayWith, giftDirect, minimumGift, walletAddress, t, _copy, appTokens, appGiftBalance, sendAppGift]);

  const handleEndStream = useCallback(async () => {
    if (!isAuthenticated) return;
    // PATCH /api/live/{id}/settings requires the Mongo ObjectId. Without it
    // the old code fell back to the tokenId, which endLiveStream silently
    // skips — the UI said "Stream ended" while every other surface kept the
    // stream live. Note the PATCH plants the client-honored settings marker;
    // the backend's own status only transitions once ingest stops and the
    // Livepeer idle webhook fires.
    if (!apiStreamId) {
      toast.error(_copy("copy.7318cd73d9bd", { defaultValue: "Could not end the stream from here. Use the Go Live panel" }));
      return;
    }
    try {
      await end(apiStreamId);
      // Also clear the Supabase live-session row: it is what keeps this post
      // rendering as live for viewers whenever the API status lags or fails.
      const token = getAuthToken();
      const addr = walletAddress?.toLowerCase();
      if (token && addr) {
        supabase.functions.invoke('end-stream-session', {
          body: { tokenId: stream.id },
          headers: { 'x-wallet-address': addr, 'x-dehub-token': token },
        }).then(({ error: fnError }) => {
          if (fnError) logger.warn('end-stream-session failed (non-blocking)', fnError);
        }).catch((e) => logger.warn('end-stream-session failed (non-blocking)', e));
      }
      setStreamEnded(true);
      toast.success(_copy("copy.a5813ef6159a", { defaultValue: "Stream ended" }));
    } catch (err) {
      console.error('[LiveStream] End failed:', err);
      toast.error(_copy("copy.567c78188a0c", { defaultValue: "Couldn't end stream" }));
    }
  }, [stream.id, apiStreamId, isAuthenticated, end, walletAddress, _copy]);

  const playbackErrorText = (code: PlaybackError) => {
    switch (code) {
      case 'reconnecting': return _copy("copy.27b80374e115", { defaultValue: "Reconnecting…" });
      case 'alternateSource': return _copy("copy.664926fff019", { defaultValue: "Trying alternate source…" });
      case 'connecting': return _copy("copy.fcdb7e76af21", { defaultValue: "Connecting to stream…" });
      case 'unavailable': return _copy("copy.a018e81b341d", { defaultValue: "Stream unavailable" });
      case 'playFailed': return _copy("copy.1b8ea5833a26", { defaultValue: "Couldn't play stream" });
    }
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'like': return <Heart className="w-3 h-3 text-red-400" />;
      case 'gift': return <Gem className="w-3 h-3 text-zinc-200" />;
      case 'join': return <Activity className="w-3 h-3 text-zinc-200" />;
      case 'leave': return <Activity className="w-3 h-3 text-zinc-500" />;
      default: return <Activity className="w-3 h-3 text-zinc-400" />;
    }
  };

  // Above the full-bleed viewer (z-[55]) on phones.
  const optionsClassName = cn("bg-zinc-800 border-zinc-700", immersive && "z-[60]");
  const qualityLabels = {
    auto: t('liveQuality.auto', 'Auto'),
    light: t('liveQuality.saver', 'Data saver'),
    source: t('liveQuality.source', 'Highest quality'),
  };
  const lightOption = lightUrl && !streamEnded ? (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="text-white focus:bg-zinc-700 data-[state=open]:bg-zinc-700 cursor-pointer gap-2">
        <VideoIcon className="w-4 h-4" />
        <span>{t('music.quality', 'Quality')}</span>
        <span className="text-zinc-300">{qualityLabels[lightPick]}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuPortal>
        <DropdownMenuSubContent className={optionsClassName}>
          <DropdownMenuRadioGroup value={lightPick}>
            {(['auto', 'light', 'source'] as const).map((quality) => (
              <DropdownMenuRadioItem
                key={quality}
                value={quality}
                onSelect={() => setLightChoice(quality)}
                className="text-white focus:bg-zinc-700 focus:text-white cursor-pointer"
              >
                {qualityLabels[quality]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  ) : null;

  const clearScreenRow = (Item: typeof DropdownMenuItem | typeof LiveHoldRow) => phoneRoom ? (
    <Item
      data-live-clear-screen
      onSelect={() => { chromeToggledAt.current = 0; setHidden(!chromeHidden); }}
      className="text-white hover:bg-zinc-700 focus:bg-zinc-700 focus:text-white cursor-pointer gap-2"
    >
      {chromeHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
      {chromeHidden ? t('liveAudience.showControls', 'Show controls') : t('liveAudience.clearScreen', 'Clear screen')}
    </Item>
  ) : null;

  const chatOverlayRow = (Item: typeof DropdownMenuItem | typeof LiveHoldRow) => canToggleChatOverlay ? (
    <Item
      role="menuitemcheckbox"
      aria-checked={showChatOverlay}
      onSelect={(e) => { e.preventDefault(); setShowChatOverlay(!showChatOverlay); }}
      className="text-white hover:bg-zinc-700 focus:bg-zinc-700 focus:text-white cursor-pointer gap-2"
    >
      <MessageSquare className="w-4 h-4" />
      <span className="flex-1">{t('liveOverlay.showCreatorChat', 'Show creator’s chat overlay')}</span>
      {showChatOverlay && <CheckIcon className="w-4 h-4" />}
    </Item>
  ) : null;

  const effectsRow = (Item: typeof DropdownMenuItem | typeof LiveHoldRow) => canToggleEffects ? (
    <Item
      role="menuitemcheckbox"
      aria-checked={streamEffects}
      onSelect={(e) => { e.preventDefault(); setStreamEffects(!streamEffects); }}
      className="text-white hover:bg-zinc-700 focus:bg-zinc-700 focus:text-white cursor-pointer gap-2"
    >
      <EffectsIcon className="w-4 h-4" />
      <span className="flex-1">{t('liveOverlay.fx.streamEffects', 'Stream effects')}</span>
      {streamEffects && <CheckIcon className="w-4 h-4" />}
    </Item>
  ) : null;

  const onOptionsClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!walletAddress && !canToggleChatOverlay && !canToggleEffects && !lightOption && !phoneRoom) {
      event.preventDefault();
      event.stopPropagation();
      openLoginModal();
    }
  };
  const optionsTrigger = (
    <DropdownMenuTrigger asChild>
      {watchRoom ? (
        <PostHeaderOptionsButton onClick={onOptionsClick} />
      ) : (
        <button type="button" data-post-options onClick={onOptionsClick} aria-label={_copy("copy.2545613b2ba8", { defaultValue: "Post options" })} className={immersive ? "flex h-10 w-10 items-center justify-center text-white [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.7))]"
          : "w-8 h-[37.5px] rounded-xl flex items-start justify-center pt-[6.25px] text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"}>
          <MoreVertical className="w-[23.5px] h-[23.5px]" />
        </button>
      )}
    </DropdownMenuTrigger>
  );

  // The same rows in the three-dot menu and in the drawer a hold opens on a phone.
  const optionRows = (Item: typeof DropdownMenuItem | typeof LiveHoldRow) => (
    <>
      {/* The host renames the live, while it runs or on the saved replay. */}
      {isOwnStream && editTokenId && (
        <Item
          onClick={() => setEditOpen(true)}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <Pencil className="w-4 h-4" /> {t('postOptions.editPost')}
        </Item>
      )}
      {/* Bookmark / Post info. Also on the action bar as icons on desktop —
          the menu carries them at every width so there is one
          reliable place to look. */}
      <Item
        onClick={() => { if (!walletAddress) { openLoginModal(); return; } setShowAIChat(true); }}
        className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
      >
        <AssistantNavIcon className="w-4 h-4" /> {t("postOptions.aiOverview", "AI overview")}
      </Item>
      <Item
        onClick={() => toggleBookmark()}
        disabled={isBookmarkLoading}
        className={cn(
          "hover:bg-zinc-700 cursor-pointer gap-2",
          isBookmarked ? "text-yellow-500" : "text-white"
        )}
      >
        <Bookmark className={cn("w-4 h-4", isBookmarked && "fill-current")} />
        {isBookmarked ? t("postOptions.removeBookmark", "Remove bookmark") : t("postOptions.bookmark", "Bookmark")}
      </Item>
      <Item
        onClick={openPostInfoPage}
        className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
      >
        <Info className="w-4 h-4" /> {t("postInfo.title", "Post info")}
      </Item>
      {pipAvailable && !streamEnded && (
        <Item
          onClick={togglePip}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <PictureInPicture2 className="w-4 h-4" />
          {_copy("copy.c49677dc5ccd", { defaultValue: "Picture in picture" })}
        </Item>
      )}
      {canMinimise && (
        <Item
          onClick={() => { void minimiseLive('video'); }}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <ChevronDown className="w-4 h-4" /> {t('liveMini.minimiseHint', 'Keep watching while you browse')}
        </Item>
      )}
      {canMinimise && (
        <Item
          onClick={() => { void minimiseLive('listen'); }}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <Headphones className="w-4 h-4" /> {t('liveMini.soundOnly', 'Sound only')}
        </Item>
      )}
      {clippable && (
        <Item
          onClick={() => { void liveClip.start(); }}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <Scissors className="w-4 h-4" /> {t('liveClips.button', 'Clip this moment')}
        </Item>
      )}
      <Item
        onClick={() => setShowActivityLog(true)}
        className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
      >
        <Activity className="w-4 h-4" /> {t('postOptions.activityLog')}
      </Item>
      {!isStreamOwner && (
        <Item
          onClick={() => { void notifyWhenLive(stream.creatorId, stream.streamer); }}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <Bell className="w-4 h-4" /> {t('postOptions.notifyWhenLive')}
        </Item>
      )}
      <Item
        onClick={() => setShowReportModal(true)}
        className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
      >
        <Flag className="w-4 h-4" /> {t('postOptions.report')}
      </Item>
      {!isStreamOwner && (
        <Item
          onClick={() => {
            if (!walletAddress) { openLoginModal(); return; }
            if (!stream.creatorId) return;
            blockAuthor(stream.creatorId, stream.streamer || undefined);
          }}
          className="text-white hover:bg-zinc-700 cursor-pointer gap-2"
        >
          <Ban className="w-4 h-4" /> {t('postOptions.blockCreator')}
        </Item>
      )}
      {/* End stream - only for the stream creator while live */}
      {!streamEnded && isAuthenticated && isStreamOwner && (
        <Item
          onSelect={(e) => {
            // Keep the menu's own close from unmounting the dialog it
            // opens — Radix closes the content on select by default.
            e.preventDefault();
            setHoldMenuOpen(false);
            setConfirmEnd(true);
          }}
          disabled={isEnding}
          className="text-red-400 hover:bg-zinc-700 cursor-pointer gap-2"
        >
          {isEnding ? <Loader2 className="w-4 h-4 animate-spin" /> : <StopCircle className="w-4 h-4" />}
          {t('postOptions.endStream')}
        </Item>
      )}
    </>
  );
  const signInRow = (Item: typeof DropdownMenuItem | typeof LiveHoldRow) => (
    <Item
      onSelect={() => openLoginModal()}
      className="cursor-pointer text-white focus:bg-zinc-700 focus:text-white"
    >
      {t('auth.signIn', 'Sign in')}
    </Item>
  );

  const optionsMenu = (
    <DropdownMenu>
      {optionsTrigger}
      <DropdownMenuContent align="end" className={optionsClassName}>
        {clearScreenRow(DropdownMenuItem)}
        {secondLiveRow(DropdownMenuItem)}
        {chatOverlayRow(DropdownMenuItem)}
        {effectsRow(DropdownMenuItem)}
        {lightOption}
        {!walletAddress && (canToggleChatOverlay || canToggleEffects || lightOption || phoneRoom) ? signInRow(DropdownMenuItem) : optionRows(DropdownMenuItem)}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const playing = streamEnded ? replayPlaying : isPlaying;
  const jumpPlayback = (direction: -1 | 1): boolean => {
    if (streamEnded) {
      if (!replayClock) return false;
      jumpReplay(direction);
      return true;
    }
    return timeshift.jump(direction * SEEK_JUMP_SECONDS);
  };
  // No pause or skip buttons on the picture: one tap pauses or plays, a
  // double tap on the left or right of the middle jumps back or forward.
  const canTransport = streamEnded ? !!stream.replayUrl : hasPlaybackUrl && !broadcastPaused;
  const togglePlayback = () => {
    if (!canTransport) return;
    if (streamEnded) toggleReplay();
    else timeshift.togglePlay();
  };
  const jumpIfAble = (side: -1 | 1) => canTransport && jumpPlayback(side);
  const liveLikeRef = useRef<(() => void) | null>(null);
  // Subtitles are for someone watching: the phone viewer, the post page or fullscreen.
  const captionsHere = !!stream.isLive && !streamEnded && canTransport && !roomPreview && (immersive || !!postPage || isFullscreen);
  const liveLike = stream.streamId && stream.isLive && !streamEnded && canTransport && !roomPreview
    && !(immersive && (!chatSlot || (chromeHidden && clearedChat)))
    ? { streamId: stream.streamId, like: () => liveLikeRef.current?.() }
    : undefined;
  const roomTaps = useLiveTapGestures({ liveLike, toggle: togglePlayback, jump: jumpIfAble, onOutside: () => setHidden(!chromeHidden) });
  liveTapRef.current = roomTaps.tap;
  const cardTaps = useLiveTapGestures({ liveLike, toggle: togglePlayback, jump: jumpIfAble, onOutside: togglePlayback });
  const pausedLook = streamEnded
    ? !!stream.replayUrl && !replayPlaying && !replayBuffering
    : !isPlaying && !isBuffering && !error && !broadcastPaused && hasPlaybackUrl;
  const pausedGlyph = (
    <div
      aria-hidden
      data-live-paused-glyph
      data-media-icon
      data-on-media
      className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-white"
    >
      <MediaControlIcon icon={Play} size={36} plain />
    </div>
  );
  const seekFlashFor = (flash: LiveSeekFlash | null) => flash && (
    <span
      key={flash.run}
      aria-hidden
      data-live-seek-flash
      className={cn(
        'pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 text-xl font-bold text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.45)] animate-out fade-out fill-mode-forwards delay-300 duration-500',
        flash.side < 0 ? 'left-[10%]' : 'right-[10%]',
      )}
    >
      {flash.side < 0 ? '\u2212' : '+'}{flash.total}s
    </span>
  );

  const onPostContextMenu = usePostMenuContext(() => ({
    id: String(stream.tokenId ?? stream.id),
    authorId: stream.creatorId,
    authorName: stream.streamer,
    authorHandle: stream.creatorUsername,
    text: displayTitle,
    title: stream.title,
    isLivePost: true,
    onAir: !!stream.isLive && !streamEnded,
    visibility: stream.visibility,
  }));

  // A contained landscape picture leaves half the spare height below it.
  // Limit the whole conversation, including the composer, to that band.
  const pictureRatio = streamEnded ? (replaySize?.key === replayKey ? replaySize?.ratio : stream.replayAspect) : shownRatio;
  const replayMeasured = !!replaySize && replaySize.key === replayKey;
  const coverAspect = watchRoom && replayKey && !replayMeasured ? streamPostAspect(replayKey, stream.replayAspect) : measuredReplayAspect;
  const cover = (immersive && stream.thumbnail ? livePhonePicture(stream.thumbnail) : stream.thumbnail) || undefined;
  const fillReplayPoster = stream.thumbnail && !isFullscreen && fitReplayPoster(coverAspect, replayPlaying, replayClock?.position);
  const roomLimit = pictureRatio && pictureRatio > 1 && !cropToVertical && rotation === 'none'
    ? `clamp(7.5rem, calc(50% - ${50 / pictureRatio}vw - 6px), 45%)`
    : undefined;
  const titleFirst = desktop && postPage && stream.isLive && !streamEnded && !!displayTitle;
  /** Your own private live, watched back from another screen (an encoder, say). */
  const privatePill = (className?: string) => stream.privateLive?.status === 'host' && stream.streamId && !streamEnded ? (
    <Suspense fallback={null}>
      <PrivateLiveRequestsButton streamId={stream.streamId} className={className} />
    </Suspense>
  ) : null;
  const titleRow = (displayTitle || canAskToJoin || stream.privateLive?.status === 'host') && (
    <div data-live-title className={cn("flex items-start justify-end gap-3", titleFirst ? "mb-2" : "mt-1")}>
      {displayTitle && <h3 className="min-w-0 flex-1 text-white text-sm">{displayTitle}</h3>}
      {canAskToJoin && (
        <Suspense fallback={null}>
          <CoStreamAskButton streamId={stream.streamId} owner={stream.creatorId} className="-mt-1.5" />
        </Suspense>
      )}
      {!immersive && privatePill('-mt-1.5')}
    </div>
  );
  const card = (
    <div
      onContextMenu={onPostContextMenu}
      style={keyboardFit}
      data-live-frame={immersive ? '' : undefined}
      data-live-card={immersive ? undefined : ''}
      data-watch-body={watchRoom || undefined}
      data-discussion-open={roomOpen || undefined}
      className={cn(
        immersive
          ? // The picture is the screen. `fixed` rather than a tall block in
            // the page: the post page still scrolls under it, and a stream
            // is not a thing you scroll past on a phone.
            'fixed inset-0 z-[55] bg-black isolate overscroll-contain'
          // No box of its own: the post page's bento already frames the
          // live post, and a second border inside it read as a card in a card.
          : 'isolate'
      )}
    >
      {/* Header with AI and menu buttons. Full-bleed has its own, drawn
          over the picture — see ImmersiveLiveChrome below. */}
      <div data-live-streamer className={cn('flex justify-between', watchRoom ? 'items-start' : 'items-center', immersive && 'hidden')}>
        <CardHeader
          postPage={postPage}
          username={stream.streamer}
          handle={stream.creatorUsername}
          avatarSeed={stream.avatar}
          contentType="live"
          isLive={stream.isLive && !streamEnded}
          creatorId={stream.creatorId}
          creatorUsername={stream.creatorUsername}
          badgeBalance={stream.creatorBadgeBalance}
        />
        {!immersive && (watchRoom ? optionsMenu : (
          <div className="flex items-center pr-3">
            {!postPage && <PostFollowIcon creatorId={stream.creatorId} name={stream.streamer} rowGap={8} beforeDots corner={false} />}
            {optionsMenu}
          </div>
        ))}
      </div>

      {/* Video Player or Stream Ended State */}
      <div
        ref={containerRef}
        data-live-fullscreen={isFullscreen || undefined}
        data-media-frame-key={inlineReplay ? `replay:${stream.id}` : undefined}
        data-media-full
        className={cn(
          'bg-black overflow-hidden',
          isFullscreen
            ? 'fixed inset-0 z-[9999] w-screen h-[100dvh]'
            : immersive
              ? // Fills the fixed root above rather than holding a 16:9 box:
                // a portrait broadcast on a phone is the whole frame, and a
                // landscape one letterboxes inside it as object-contain.
                'absolute inset-0'
              : 'relative aspect-video rounded-lg'
        )}
        style={
          immersive && rotation === 'css'
            ? {
                position: 'fixed', top: '50%', left: '50%', width: '100dvh', height: '100vw', zIndex: 60,
                transform: 'translate(-50%, -50%) rotate(90deg)',
              }
            // On post pages the picture and chat share the same layout.
            // The feed keeps its independent replay aspect.
            : watchRoom && replayKey && !replayMeasured && !isFullscreen
              ? { aspectRatio: coverAspect }
            : inlineReplay && replayAspect < 1
              ? { aspectRatio: replayAspect, width: `min(100%, calc(75svh * ${replayAspect}))` }
              : replayKey && !watchRoom && !immersive && !isFullscreen ? { aspectRatio: replayAspect } : undefined
        }
      >

        {/* The paywall. It wraps the player rather than covering it, so a
            gated stream never mounts the <video> at all — no WHEP subscription
            and no HLS ladder for a broadcast the viewer has not paid for. The
            replay is behind the same gate: a stream sold per view is not free
            the day after. */}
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
            canBypass: !!isStreamOwner || stream.isOwner || stream.isUnlocked,
          }}
          preview={stream.thumbnail || undefined}
        >
        {isPrivateLiveShut(stream.privateLive) && <div className="absolute inset-0 z-30"><PrivateLiveCover view={stream.privateLive} cover={stream.thumbnail || undefined} ended={!stream.isLive} /></div>}
        {externalUrl && trustedUrl !== externalUrl && stream.isLive && !streamEnded && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 p-6 text-center text-white">
            <div className="max-w-xs">
              <p className="text-sm break-words">This video connects directly to {new URL(externalUrl).hostname}. The provider can see your IP address.</p>
              <button type="button" className="mt-4 rounded-[10px] bg-white px-5 py-2 text-sm font-semibold text-black"
                onClick={event => { event.stopPropagation(); setTrustedUrl(externalUrl); }}>Watch stream</button>
            </div>
          </div>
        )}
        {/* A live stream recorded no view at all. Every other post type tracks
            one — VideoCard by watch progress, PostCard and ImageCard by dwell —
            but nothing on the live surfaces ever called it, and the viewer
            bounty is decided from exactly those rows. So a creator who switched
            Watch2Earn on locked their DHB in escrow at mint against a reward no
            viewer could ever become eligible for.

            Inside GatedMedia on purpose: it renders its children only once the
            viewer is through the paywall, so a locked stream cannot bank a view
            for a broadcast nobody watched. */}
        <div ref={viewRef} aria-hidden className="absolute inset-0 pointer-events-none" />
        {streamEnded && stream.replayUrl ? (
          <div ref={replayFrameRef} className="group/replay absolute inset-0"
            onClick={immersive ? undefined : (event) => {
              // The picture plays and pauses, like every other video post.
              event.stopPropagation();
              toggleReplay();
            }}>
            <video
              key={stream.replayUrl}
              ref={replayRef}
              className={cn("w-full h-full", fillReplayPoster ? "object-cover" : "object-contain")}
              style={chatBeside ? CHAT_BESIDE_STYLE : undefined}
              src={stream.replayUrl}
              /* Controlled, like the live element beside it. Without this the
                 button could flip `isMuted` all day and the recording would
                 keep playing at whatever it started at. */
              muted={isMuted}
              poster={cover}
              /* Never the browser's bar: the card gets the house transport
                 below, full-bleed draws its own scrub line. */
              controls={false}
              onLoadedMetadata={(e) => {
                const video = e.currentTarget;
                if (replayKey && video.videoWidth && video.videoHeight) {
                  const ratio = video.videoWidth / video.videoHeight;
                  rememberVideoAspect(replayKey, ratio);
                  setReplaySize({ key: replayKey, ratio });
                }
                syncReplayClock(video);
              }}
              onDurationChange={(e) => syncReplayClock(e.currentTarget)}
              onTimeUpdate={(e) => syncReplayClock(e.currentTarget)}
              onPlay={(e) => {
                if (!visualActivity.isFeedPlaybackAllowed() && !isVideoInPictureInPicture(e.currentTarget)) { e.currentTarget.pause(); return; }
                setReplayPlaying(true);
                setReplayBuffering(e.currentTarget.readyState < 3);
              }}
              onPause={() => { setReplayPlaying(false); setReplayBuffering(false); }}
              onEnded={() => { setReplayPlaying(false); setReplayBuffering(false); }}
              onWaiting={(e) => setReplayBuffering(!e.currentTarget.paused)}
              onSeeking={(e) => setReplayBuffering(!e.currentTarget.paused)}
              onPlaying={() => setReplayBuffering(false)}
              onCanPlay={() => setReplayBuffering(false)}
              onError={() => setReplayBuffering(false)}
              playsInline
              preload="metadata"
              {...{"webkit-playsinline": ""}}
            />
            {!immersive && (
              <ReplayTransport
                videoRef={replayRef}
                frameRef={replayFrameRef}
                onTogglePlay={toggleReplay}
                playing={replayPlaying}
                position={replayClock?.position ?? 0}
                duration={replayClock?.duration ?? 0}
                muted={isMuted}
                volume={volume}
                volumeOpen={volumeOpen}
                onVolumeOpenChange={setVolumeOpen}
                onToggleMute={toggleMute}
                onVolume={setVolumeTo}
                fullscreen={isFullscreen}
                onToggleFullscreen={toggleFullscreen}
              />
            )}
            {immersive && (
              <div role={replayBuffering ? 'status' : undefined} aria-label={replayBuffering ? t('common.loading', 'Loading') : undefined} className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
                <LiveBufferRing show={replayBuffering} />
              </div>
            )}

            {/* PARTIAL when the capture was cut to the creator's daily
                allowance — presenting the opening stretch as the whole
                broadcast would be a lie viewers notice mid-video. */}
            <span
              className={cn(
                'rounded bg-black/70 px-2 py-0.5 text-xs font-semibold text-white',
                // Full-bleed drops it: top-3 left-3 is the creator capsule's
                // corner, and a tag saying a finished stream is a recording is
                // not worth a line of a phone screen. The card keeps it.
                immersive ? 'hidden' : 'absolute top-3 left-3'
              )}
              title={
                stream.replayTruncated
                  ? _copy("copy.da42fb903b0e", { defaultValue: "Only the start of this stream was kept. The replay hit the creator’s daily limit" })
                  : undefined
              }
            >
              {stream.replayTruncated ? _copy("copy.7874ebc95c83", { defaultValue: "Partial replay" }) : _copy("copy.92d23f5381ea", { defaultValue: "Replay" })}
            </span>
          </div>
        ) : streamEnded ? (
          /* Past live with nothing recorded: show the stream's cover image if
             there is one, otherwise its drawn banner, never an empty black
             frame. */
          <LiveEndedMedia
            thumbnail={stream.thumbnail}
            live={{ id: stream.streamId, title: stream.title, host: stream.creatorUsername }}
            coverVariant={immersive ? 'art' : undefined}
            replay={replay?.phase}
            // A status that is not live but not ended either (the post is out
            // before ingest connects, or the broadcaster is reconnecting) is
            // re-read every few seconds and flips back on its own; calling it
            // ended there told viewers to leave a stream that was about to play.
            label={!stream.liveStatus || hasStreamEnded({ status: stream.liveStatus })
              ? _copy("copy.a5813ef6159a", { defaultValue: "Stream ended" })
              : t('stages.startingSoon', 'Starting soon')}
            rounded="rounded-none"
            hideBadge={immersive}
          />
        ) : (
          <>
            {/* The crop wrappers stay mounted (display: contents when not
                cropping) so toggling the crop never remounts the player. */}
            <div style={cropToVertical ? VERTICAL_FRAME_STYLE : PASS_THROUGH_STYLE}>
            <div style={cropToVertical ? VERTICAL_WINDOW_STYLE : PASS_THROUGH_STYLE}>
            <video
              ref={setLiveVideoRef}
              className={cropToVertical ? 'object-cover' : cn('w-full h-full', coverPortrait ? 'object-cover' : 'object-contain')}
              style={cropToVertical ? verticalCropStyle(cropToVertical) : chatBeside ? CHAT_BESIDE_STYLE : undefined}
              onLoadedMetadata={immersive || postPage ? updatePortrait : undefined}
              autoPlay
              playsInline
              {...{"webkit-playsinline": ""}}
              muted={isMuted}
              poster={handoff?.poster || lastFrame || cover}
              onPlay={(e) => {
                if (!playbackRequestedRef.current || visualActivity.isPublishingLive() || (!visualActivity.isLivePlaybackAllowed() && !isVideoInPictureInPicture(e.currentTarget))) { e.currentTarget.pause(); return; }
                setIsPlaying(true); setIsBuffering(true);
              }}
              onPlaying={(e) => {
                if (!playbackRequestedRef.current || visualActivity.isPublishingLive() || (!visualActivity.isLivePlaybackAllowed() && !isVideoInPictureInPicture(e.currentTarget))) { e.currentTarget.pause(); return; }
                setIsPlaying(true); setIsBuffering(false); setError(null);
                if (e.currentTarget.srcObject && hasRealPicture(e.currentTarget)) { forgetWhepSilent(whepPlaybackId); forgetWhepRouteBlocked(whepRouteRef.current); }
                const clock = startClockRef.current;
                const waited = clock && !clock.sent && liveNow && hasRealPicture(e.currentTarget) ? waitedMs(clock, performance.now()) : null;
                if (clock && waited != null) {
                  clock.sent = true;
                  // A tab that sat in the background was held back by the
                  // browser, not by the player.
                  if (!clock.hidden) trackEvent('live_start', {
                    ms: waited,
                    page_ms: coldLandingMs(performance.now()),
                    transport: e.currentTarget.srcObject ? 'webrtc' : hlsRef.current ? 'hls' : 'native_hls',
                    hls_reason: e.currentTarget.srcObject ? undefined : hlsReasonRef.current ?? undefined,
                    surface: startSurface,
                    light: lightOnRef.current || undefined,
                    handed_over: !!handoff,
                  });
                }
                if (liveNow && hasRealPicture(e.currentTarget) && document.visibilityState !== 'hidden') watchMeterRef.current?.playing(performance.now());
              }}
              onWaiting={(e) => {
                if (e.currentTarget.paused) return;
                setIsBuffering(true);
                // A seek buffers too, but the viewer asked for that one.
                if (e.currentTarget.seeking) watchMeterRef.current?.idle(performance.now());
                else {
                  watchMeterRef.current?.stalled(performance.now());
                  const video = e.currentTarget;
                  if (liveNow && !bigEvent && !broadcastPaused && !document.hidden && !timeshiftRef.current.active && !timeshiftRef.current.aim &&
                      playbackWanted && video.currentTime > 0 && video.videoWidth > 0) {
                    autoQuality.stall();
                    const hls = hlsRef.current;
                    if (hls && transport === 'hls') {
                      // Retain the delay gained during a stall instead of racing back to the edge.
                      hls.config.liveSyncDuration = Math.min(9, (hls.config.liveSyncDuration ?? 3) + 3);
                    }
                  }
                }
              }}
              onPause={() => { setIsPlaying(false); setIsBuffering(false); watchMeterRef.current?.idle(performance.now()); }}
              /* A live element "ends" whenever its source does: a WebRTC
                 session closed during failover, or a playlist Safari gave up
                 on. Only a finished broadcast latches the ended screen; the
                 live status flip (liveNow) is what says a live one stopped. */
              onEnded={() => { if (!liveNow) setStreamEnded(true); }}
            />
            </div>
            </div>
            {/* No separate "Unmute" pill: the speaker in the control bar is
                the one sound control, and it showed muted already. */}
            {/* Playback feedback stays visible even when the controls are hidden. */}
            {checkLiveAudio && soundOnly && (
              <div role="status" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-black/65 p-5 text-base font-semibold text-white">
                  <Headphones className="size-10" aria-hidden />
                  {t('liveMini.soundOnly', 'Sound only')}
                </div>
              </div>
            )}
            {/* Always mounted, so the buffering ring can leave with motion. */}
            <div role={playbackStatusUp ? 'status' : undefined} aria-label={playbackStatusUp ? (error ? playbackErrorText(error) : t('common.loading', 'Loading')) : undefined} className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-center px-4">
                <LiveBufferRing show={playbackStatusUp && !broadcastPaused && !waitingTooLong && error !== 'unavailable' && error !== 'playFailed'} />
                {playbackStatusUp && (broadcastPaused || waitingTooLong || error) && <p className="text-white/80 text-sm bg-black/60 rounded px-2 py-1">{broadcastPaused ? _copy("copy.91b75d1b48f9", { defaultValue: "Live paused" }) : waitingTooLong ? _copy("copy.510db6ad26be", { defaultValue: "Waiting for live video" }) : error && playbackErrorText(error)}</p>}
              </div>
            </div>
            
            {/* No play or skip buttons: one tap pauses or plays, a double tap
                on the left or right of the middle jumps back or forward. A
                paused live shows a Play mark (never over the spinner). */}
            {/* Desktop: the same on the open post (feed cards still open it). */}
            {(desktop ? postPage : !immersive) && (
              <div
                data-no-navigate
                data-live-tap-layer
                className="absolute inset-0"
                onClick={(e) => { e.stopPropagation(); cardTaps.onClick(e); }}
              >
                {pausedLook && <div aria-hidden className="absolute inset-0 bg-black/30" />}
                {pausedLook && pausedGlyph}
                {seekFlashFor(cardTaps.seekFlash)}
              </div>
            )}

            {/* The card's own control bar. Full-bleed replaces all of it:
                the state moved to a pill, the audience to the header, and
                mute to a chrome circle beside it. */}
            <div data-video-controls className={cn('absolute bottom-0 left-0 right-0 px-2 pt-8 bg-gradient-to-t from-black/60 to-transparent', immersive && 'hidden', isFullscreen && fullscreenChat && chatSlot && 'right-[min(380px,40%)]')}>
              <div className="flex items-center justify-between">
                {/* Pause and the LIVE tag: behind live the tag goes white, and
                    a click on it (or the red end of the line) is back to live. */}
                {!immersive && <LiveTimelineBar timeshift={timeshift} className="mr-3" />}
                <div data-video-inline-tools className="flex items-center gap-1">
                  {/* Like (tap again and again, every tap floats one), the
                      emoji tray (hover or hold) and share, on the picture only
                      in fullscreen: the action row under the player has the
                      same buttons, so inline they were a second copy. In
                      fullscreen the share sheet can't draw over the player,
                      so share reposts straight away there. */}
                  {isFullscreen && (
                  <div
                    data-no-navigate
                    data-live-player-actions
                    onClick={(e) => e.stopPropagation()}
                    // The bar's own size: the composer-sized 46px squares read as
                    // a second, heavier control row next to mute and fullscreen.
                    className="[&>div>button]:!h-9 [&>div>button]:!w-9 [&>div>span>button]:!h-9 [&>div>span>button]:!w-9"
                  >
                    <ActionBar
                      liveLikeRef={immersive ? undefined : liveLikeRef}
                      compact
                      liveShare
                      articleSlug={stream.articleSlug}
                      visibility={stream.visibility}
                      quotePolicy={stream.quotePolicy}
                      isOwnPost={isOwnStream}
                      quickRepost={isFullscreen}
                      onLiveReaction={stream.isLive && !streamEnded ? sendLiveReaction : undefined}
                      postId={postTokenId != null ? String(postTokenId) : stream.id}
                      tokenId={postTokenId}
                      onRepost={postTokenId ? handleRepost : undefined}
                      isLiked={stream.isLiked}
                      isDisliked={stream.isDisliked}
                      myReaction={stream.myReaction}
                      reactionCounts={stream.reactionCounts}
                      likeCount={stream.likeCount}
                      dislikeCount={stream.dislikeCount}
                      commentCount={stream.commentCount}
                      tipCount={tipCount}
                      // The gift sheet cannot draw over a fullscreen player, so
                      // tipping steps out of fullscreen first.
                      onTip={() => { if (isFullscreen) toggleFullscreen(); setShowGiftDrawer(true); }}
                      nativeShare={{ title: stream.title }}
                      streamMomentTokenId={streamMomentTokenId}
                      canScreenshot={canScreenshotPost(stream)}
                    />
                  </div>
                  )}
                  {isFullscreen && canAskToJoin && (
                    <Suspense fallback={null}>
                      <CoStreamAskButton streamId={stream.streamId} owner={stream.creatorId} variant="square" />
                    </Suspense>
                  )}
                  {isFullscreen && chatSlot && (
                    <button
                      type="button"
                      data-live-fullscreen-chat-toggle
                      onClick={(e) => { e.stopPropagation(); setFullscreenChat(open => !open); }}
                      aria-pressed={fullscreenChat}
                      aria-label={fullscreenChat ? t('stages.hideChat', 'Hide chat') : t('stages.showChat', 'Show chat')}
                      data-video-bare
                      className="flex h-8 w-8 shrink-0 items-center justify-center text-white"
                    >
                      <MediaControlIcon icon={MessageSquare} active={fullscreenChat} />
                    </button>
                  )}
                  <LiveCaptionsButton streamId={stream.streamId} />
                  <VideoVolumeControl
                    layout="above"
                    volume={volume}
                    muted={isMuted || volume === 0}
                    onToggleMute={() => { if (volume === 0) setVolumeTo(0.8); else toggleMute(); }}
                    onVolume={setVolumeTo}
                    open={volumeOpen}
                    onOpenChange={setVolumeOpen}
                    label={isMuted || volume === 0 ? t('stages.unmute', 'Unmute') : t('stages.mute', 'Mute')}
                    sliderLabel={t('videoPlayer.volume')}
                    wrapperData={{ 'data-live-volume': true }}
                    className={stream.isLive && !streamEnded ? 'lg:mx-1' : undefined}
                    buttonData={{ 'data-video-bare': true }}
                    buttonClassName="flex h-8 w-8 shrink-0 items-center justify-center text-white"
                  >
                    <MediaControlIcon icon={isMuted || volume === 0 ? VolumeX : Volume2} />
                  </VideoVolumeControl>
                  {canMinimise && !immersive && (
                    <button
                      type="button"
                      data-live-minimise
                      onClick={(e) => { e.stopPropagation(); void minimiseLive('video'); }}
                      aria-label={t('liveMini.minimiseHint', 'Keep watching while you browse')}
                      title={t('liveMini.minimiseHint', 'Keep watching while you browse')}
                      data-video-bare
                      className="flex h-8 w-8 shrink-0 items-center justify-center text-white"
                    >
                      <MediaControlIcon icon={ChevronDown} />
                    </button>
                  )}
                  <button
                    onClick={toggleFullscreen}
                    aria-label={isFullscreen ? t('stages.exitFullscreen', 'Exit fullscreen') : t('stages.fullscreen', 'Fullscreen')}
                    data-video-bare
                      className="flex h-8 w-8 shrink-0 items-center justify-center text-white"
                  >
                    <MediaControlIcon icon={isFullscreen ? Minimize : Maximize} />
                  </button>
                </div>
              </div>
              {/* The width of the picture, under the buttons, where a recorded
                  video has its line too. */}
              {!immersive && <LiveTimelineTrack timeshift={timeshift} className="-mx-2" />}
            </div>

            {/* The product the host has put "on air". Sits inside the player
                container so it survives fullscreen, and above the control bar
                so it never covers play/mute. Renders nothing until something
                is pinned. */}
            <StreamShopPinnedCard tokenId={stream.id} />

            {/* The creator's affiliate board. Inside the player container for
                the same reason as the pinned card — it has to survive
                fullscreen — and anchored bottom-left, clear of the mute and
                fullscreen controls on the right. */}
            <ShopBoardLazy tokenId={stream.tokenId || stream.id} links={stream.shopLinks} listingCount={stream.shopListingCount} />
          </>
        )}
        {immersive && !roomPreview && !keyboardOpen && pausedLook && pausedGlyph}
        {immersive && !roomPreview && seekFlashFor(roomTaps.seekFlash)}
        </GatedMedia>

        {/* A tip plays as a card in the lower left with coins flying to the
            streamer. Sits OUTSIDE GatedMedia so it still plays over a paywalled
            stream the viewer has not unlocked (they can see the room tipping)
            and INSIDE the fullscreen container so it follows the player into
            fullscreen. */}
        <GiftShow items={giftCelebrations} sound={giftVolume} />
        <TipCoinFlight items={giftCelebrations} lift={immersive ? 'calc(45% + 0.75rem)' : '3.5rem'} />
        {/* Only once the creator has saved an overlay (version > 0). */}
        {streamOverlay && streamOverlay.version > 0 && stream.streamId && stream.isLive && !streamEnded && (
          <Suspense fallback={null}>
            <LiveOverlayLayer
              streamId={stream.streamId}
              tokenId={stream.id}
              overlay={streamOverlay}
              showChatOverlay={showChatOverlay && chatOnPicture}
              videoRef={videoRef}
              initialViewers={Number(livePresence) || 0}
              creator={stream.creatorId}
              effects={streamEffects}
              onPerson={openRanked}
            />
          </Suspense>
        )}
        {streamOverlay && streamOverlay.version > 0 && streamEnded && stream.replayUrl && stream.streamId && (
          <Suspense fallback={null}>
            <ReplayOverlayLayer streamId={stream.streamId} overlay={streamOverlay} videoRef={replayRef} effects={streamEffects} />
          </Suspense>
        )}
        {/* A hype train is the room's, whatever overlay the creator has: drawn
            for anyone watching, top-centre, clear of the close button. */}
        {stream.streamId && stream.isLive && !streamEnded && isPlaying && (
          <Suspense fallback={null}>
            <HypeTrainBar
              streamId={stream.streamId}
              className={cn('absolute left-1/2 z-20 w-[min(92%,26rem)] -translate-x-1/2', immersive ? 'top-[max(3.25rem,calc(env(safe-area-inset-top)+3.25rem))]' : 'top-3')}
            />
          </Suspense>
        )}
        {/* The creator's stream pet, bottom-right above the room, for everyone
            watching. A tap opens its card, where viewers can buy it a snack
            with their channel points. */}
        {stream.streamId && stream.isLive && !streamEnded && (
          <Suspense fallback={null}>
            <StreamPetCorner
              streamId={stream.streamId}
              own={isOwnStream}
              signedIn={!!isAuthenticated}
              onSignIn={openLoginModal}
              clearTop={immersive ? 104 : undefined}
              className={cn(
                'absolute right-3 z-20 transition-opacity duration-300',
                immersive ? 'bottom-[calc(56%+0.75rem)]' : 'bottom-16',
                chromeHidden && 'invisible pointer-events-none opacity-0',
              )}
            />
          </Suspense>
        )}
        {/* StreamWich: your own live earns Arcade coins each minute; the meter
            sits bottom-left, opposite the pet, and only you see it. */}
        {stream.streamId && stream.isLive && !streamEnded && isOwnStream && isAuthenticated && (
          <Suspense fallback={null}>
            <StreamWichMeterChip
              className={cn(
                'absolute left-3 z-20 transition-opacity duration-300',
                immersive ? 'bottom-[calc(56%+0.75rem)]' : 'bottom-16',
                chromeHidden && 'invisible pointer-events-none opacity-0',
              )}
            />
          </Suspense>
        )}
        {/* React live: the Riftn video on screen, credited and one tap away. */}
        <ReactingToChip
          streamTokenId={stream.tokenId || stream.id}
          live={!!stream.isLive && !streamEnded}
          className={cn('absolute left-3 z-20 max-w-[70%]', immersive ? 'top-[max(6.5rem,calc(env(safe-area-inset-top)+6.5rem))]' : 'top-14')}
        />
        {captionsHere && stream.streamId && (
          <LiveCaptionsLayer
            streamId={stream.streamId}
            behind={behindLive}
            fullscreen={isFullscreen}
            className={immersive
              ? cn('z-[42]', chromeHidden ? 'bottom-[calc(env(safe-area-inset-bottom)+5.5rem)]' : 'bottom-[calc(45%+0.75rem)]')
              : cn('bottom-14 z-20', isFullscreen && fullscreenChat && chatSlot && 'right-[min(380px,40%)]')}
          />
        )}
        <LiveReactionFlow streamId={stream.streamId} enabled={!!stream.isLive && !streamEnded} bottom={immersive ? 100 : 56} self={selfReaction} />
        {/* Fullscreen chat, YouTube style: a column down the right edge. The
            chat under the card steps aside while this one is open, so the
            room is only ever joined once. */}
        {!immersive && isFullscreen && fullscreenChat && chatSlot && (
          <div
            data-no-navigate
            data-live-fullscreen-chat
            data-keep-dark
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-y-0 right-0 z-30 flex w-[min(380px,40%)] flex-col justify-end overflow-y-auto overscroll-contain border-l border-white/10 bg-black/75 p-3 backdrop-blur-xl"
          >
            {chatSlot}
          </div>
        )}
        {stream.streamId && stream.isLive && !streamEnded && !isOwnStream && (
          <Suspense fallback={null}>
            <CoStreamViewerLayer streamId={stream.streamId} owner={stream.creatorId} hostAvatar={stream.avatar?.startsWith('http') ? stream.avatar : null} onRoomChange={quietForGuestRoom} />
          </Suspense>
        )}

        {/* Full-bleed chrome. Inside the media container so it travels with
            the picture, and after the overlays so nothing is drawn on top
            of the close button. */}
        {/* The open picture handles room swipes and the tap to clear or
            restore controls. Chat and playback controls sit above it. */}
        {immersive && !roomPreview && !chromeHidden && (
          <div
            aria-hidden
            data-no-navigate
            data-live-swipe-zone
            className="absolute inset-0 z-[15] touch-pan-x"
            onTouchStart={swipeFeed ? undefined : onSwipeStart}
            onTouchEnd={swipeFeed ? undefined : onSwipeEnd}
            onTouchCancel={swipeFeed ? undefined : onSwipeCancel}
            onClick={onPictureClick}
            {...pictureHold.bind}
          />
        )}
        {tapForSound && (
          <div data-keep-dark className={cn('pointer-events-none absolute inset-x-0 z-[41] flex justify-center px-6', immersive ? 'top-[30%]' : 'top-4')}>
            <span role="status" className="flex items-center gap-2 rounded-full bg-black/65 px-4 py-2 text-sm font-medium text-white backdrop-blur-md">
              <VolumeX className="h-4 w-4 shrink-0" aria-hidden />
              {t('live.tapForSound')}
            </span>
          </div>
        )}
        {immersive && swipeHint && !tapForSound && (
          <div data-live-swipe-hint className="pointer-events-none absolute inset-x-0 top-[40%] z-[16] flex justify-center px-6">
            <span className="rounded-full bg-black/65 px-4 py-2 text-sm font-medium text-white backdrop-blur-md">
              {t('live.swipeHint')}
            </span>
          </div>
        )}
        {immersive && chromeHidden && (
          <LiveClearedLayer
            holdBind={pictureHold.bind}
            onToggleChat={!phoneRoom && chatSlot && rotation !== 'css' ? () => setClearedChat(open => !open) : undefined}
            chatOpen={clearedChat}
            onRestore={() => setHidden(false)}
            onPictureClick={onPictureClick}
            onRotate={() => void toggleRotation()}
            onTouchStart={swipeFeed ? undefined : onSwipeStart}
            onTouchEnd={swipeFeed ? undefined : onSwipeEnd}
            onTouchCancel={swipeFeed ? undefined : onSwipeCancel}
            swipeRooms={canSwitchRoom && rotation === 'none'}
          />
        )}
        {immersive && !roomPreview && chromeHidden && !clearedChat && chatSlot && (
          <div
            ref={setClearedLineSlot}
            className="pointer-events-none absolute left-3 right-16 z-[41] bottom-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))]"
          />
        )}
        {immersive && !roomPreview && (
          <div aria-hidden className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1/2 bg-gradient-to-t from-black/60 via-black/20 to-transparent',
            chromeHidden && !clearedChat && 'invisible'
          )} />
        )}
        {immersive && !roomPreview && (
          <ImmersiveLiveChrome
            streamerName={stream.streamer}
            creatorUsername={stream.creatorUsername}
            creatorId={stream.creatorId}
            badgeBalance={stream.creatorBadgeBalance}
            avatar={stream.avatar}
            title={stream.title?.trim() || undefined}
            privateSlot={privatePill('h-7 rounded-[10px] px-2.5')}
            quotedPost={stream.quoteRevoked ? null : stream.quotedPost}
            isLive={!!stream.isLive && !streamEnded}
            isEnded={streamEnded}
            viewers={livePresence}
            giftTotal={tipCount}
            tapCount={liveTapCount}
            startedAt={stream.startedAt ?? null}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            optionsSlot={optionsMenu}
            likeCount={stream.likeCount}
            progress={streamEnded && replayClock ? replayClock.position / replayClock.duration : undefined}
            replayDuration={streamEnded ? replayClock?.duration : undefined}
            onSeek={!keyboardOpen && streamEnded && replayClock ? seekReplay : undefined}
            hidden={chromeHidden}
            streamId={stream.streamId}
            onClose={swipeFeed?.onClose}
            onMinimise={canMinimise ? () => { void minimiseLive('video'); } : undefined}
            timeshift={keyboardOpen ? undefined : timeshift}
          />
        )}
      </div>

      {/* Info & Actions.

          Full-bleed has neither. The engagement bar was a strip of seven
          icons and their counts laid across someone's broadcast; what is
          left is three controls in the bottom-right corner — gift, share,
          and the thumb that holds open the reaction tray — with the room
          along the foot. The title and the audience line are gone too:
          they are a pill and a header chip now, and repeating them here is
          how the phone layout ended up with three copies of "LIVE". */}
      {immersive ? (
        /* The room, over the picture — no panel and no fill of its own, and
           the gift/share/thumb buttons ride the composer's own row through
           the provider rather than floating over the messages. */
        <div
          data-no-navigate
          style={{ maxHeight: roomLimit }}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            // The message box and rewards count towards this, so it is taller
            // than the 42vh the chat list itself may take.
            'absolute inset-x-3 bottom-0 z-20 flex max-h-[56%] flex-col justify-end transition-opacity duration-300',
            keyboardOpen ? 'max-h-[45%] pb-2' : streamEnded && replayClock
              ? 'pb-[var(--replay-room-pb)]'
              : 'pb-[var(--live-room-pb)]',
            (roomPreview || (chromeHidden && !(clearedChat && rotation !== 'css'))) && 'invisible pointer-events-none opacity-0',
            chromeHidden && clearedChat && rotation !== 'css' && 'z-[45] right-16'
          )}
        >
          <ChatShade />
          <LiveViewerActionsProvider
            value={
              // Chat opened over a cleared screen sits beside the round chat and
              // rotate buttons: the gift/share/thumb row would squeeze the
              // message box to a few letters there, so it is left out.
              chromeHidden && clearedChat ? null : (
              <div ref={heartRowRef} onPointerDown={() => { heartTappedAt.current = Date.now(); }} className="flex items-center gap-2">
              <ActionBar
                liveLikeRef={liveLikeRef}
                compact
                onShareToPublicChat={shareToPublicChat}
                liveShare
                articleSlug={stream.articleSlug}
                visibility={stream.visibility}
                quotePolicy={stream.quotePolicy}
                isOwnPost={isOwnStream}
                onLiveReaction={stream.isLive && !streamEnded ? sendLiveReaction : undefined}
                postId={postTokenId != null ? String(postTokenId) : stream.id}
                tokenId={postTokenId}
                onRepost={postTokenId ? handleRepost : undefined}
                isLiked={stream.isLiked}
                isDisliked={stream.isDisliked}
                myReaction={stream.myReaction}
                reactionCounts={stream.reactionCounts}
                likeCount={stream.likeCount}
                dislikeCount={stream.dislikeCount}
                commentCount={stream.commentCount}
                tipCount={tipCount}
                onTip={streamEnded ? undefined : () => setShowGiftDrawer(true)}
                nativeShare={{ title: stream.title }}
                streamMomentTokenId={streamMomentTokenId}
                canScreenshot={canScreenshotPost(stream)}
              />
              {canAskToJoin && (
                <Suspense fallback={null}>
                  <CoStreamAskButton streamId={stream.streamId} owner={stream.creatorId} variant="square" />
                </Suspense>
              )}
              </div>
              )
            }
          >
            <ReplayChatOverlayContext.Provider value={!!replayKey && !phoneRoom}>
              <LiveClearedLineContext.Provider value={clearedLineSlot}>
                <LiveClearScreenContext.Provider value={chromeHidden || roomPreview ? null : clearScreen}>
                  {chatSlot}
                </LiveClearScreenContext.Provider>
              </LiveClearedLineContext.Provider>
            </ReplayChatOverlayContext.Provider>
          </LiveViewerActionsProvider>
        </div>
      ) : (
        <div className="min-w-0 pt-3" data-live-details>
          {titleFirst && titleRow}
          <ActionBar
            liveLikeRef={isFullscreen ? undefined : liveLikeRef}
            liveLikeTotal={desktop && stream.isLive && !streamEnded ? liveTapCount : undefined}
            liveShare
            articleSlug={stream.articleSlug}
            visibility={stream.visibility}
            quotePolicy={stream.quotePolicy}
            isOwnPost={isOwnStream}
            onLiveReaction={stream.isLive && !streamEnded ? sendLiveReaction : undefined}
            onShareToPublicChat={shareToPublicChat}
            postId={postTokenId != null ? String(postTokenId) : stream.id}
            tokenId={postTokenId}
            onRepost={postTokenId ? handleRepost : undefined}
            isLiked={stream.isLiked}
            isDisliked={stream.isDisliked}
            myReaction={stream.myReaction}
            reactionCounts={stream.reactionCounts}
            likeCount={stream.likeCount}
            dislikeCount={stream.dislikeCount}
            commentCount={stream.commentCount}
            tipCount={tipCount}
            onTip={() => setShowGiftDrawer(true)}
            nativeShare={{ title: stream.title }}
            streamMomentTokenId={streamMomentTokenId}
            canScreenshot={canScreenshotPost(stream)}
            utilityDesktopAnchor
            onComment={toggleRoom}
            className="p-0 mb-2"
          />
          {!titleFirst && titleRow}
          {stream.game && (!watchRoom || stream.game !== caption) && <p className="text-zinc-500 text-xs mt-1">{stream.game}</p>}
          {stream.isQuotePost && (stream.quoteRevoked || !stream.quotedPost
            ? <RemovedQuoteNotice className="mt-2" />
            : <QuotedPostEmbed quotedPost={stream.quotedPost} quoteTokenId={stream.id} className="mt-2" />)}
        </div>
      )}

      {/* One room per stream. The fullscreen and phone viewers own the
          same slot while they are on screen. The player stays mounted. */}
      {watchRoom ? (
        !chatBeside && (
          <WatchDiscussion open={roomOpen} streamKey={roomMediaKey} streamAspect={streamEnded ? stream.replayAspect : liveShape} label={t('live.streamChat', 'Stream chat')}>
            <LiveWatchPanelContext.Provider value={true}>
              {chatSlot}
            </LiveWatchPanelContext.Provider>
          </WatchDiscussion>
        )
      ) : chatSlot ? (
        !immersive && showComments && !chatBeside && (
          <div className="mt-3" data-no-navigate onClick={(e) => e.stopPropagation()}>
            {chatSlot}
          </div>
        )
      ) : (
        <CommentsWrapper
          open={showComments}
          onOpenChange={setShowComments}
          tokenId={stream.id}
        />
      )}

      {phoneRoom && (
        <LiveHoldDrawer open={holdMenuOpen} onOpenChange={setHoldMenuOpen} title={t('postOptions.options')}>
          {clearScreenRow(LiveHoldRow)}
          {secondLiveRow(LiveHoldRow)}
          {swipeFeed?.onFilters && (
            <LiveHoldRow onSelect={swipeFeed.onFilters}>
              <ReelFilter className="w-4 h-4" /> {t('explorePage.filters')}
            </LiveHoldRow>
          )}
          {chatOverlayRow(LiveHoldRow)}
          {effectsRow(LiveHoldRow)}
          {lightUrl && !streamEnded && (['auto', 'light', 'source'] as const).map((quality) => (
            <LiveHoldRow key={quality} role="menuitemradio" aria-checked={lightPick === quality} onSelect={() => setLightChoice(quality)}>
              <VideoIcon className="w-4 h-4" />
              <span className="flex-1">{t('music.quality', 'Quality')}: {qualityLabels[quality]}</span>
              {lightPick === quality && <CheckIcon className="w-4 h-4" />}
            </LiveHoldRow>
          ))}
          {walletAddress ? optionRows(LiveHoldRow) : signInRow(LiveHoldRow)}
        </LiveHoldDrawer>
      )}

      {pickingSecond !== null && stream.streamId && (
        <Suspense fallback={null}>
          <LiveDuoPicker current={stream.streamId} open={pickingSecond} onOpenChange={setPickingSecond} />
        </Suspense>
      )}

      {/* Gift Drawer */}
      <Drawer open={showGiftDrawer} onOpenChange={(next) => { if (!giftSubsBusy) setShowGiftDrawer(next); }}>
        <DrawerContent column glass hideClose scrollable data-tip-sheet className="max-h-[85dvh]">
          <div className="mx-auto w-full max-w-[520px] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <TipFlow
              stage={giftStage}
              onStage={setGiftStage}
              face={(size) => <TipFace name={stream.streamer || stream.creatorUsername} address={stream.creatorId} avatarUrl={stream.avatar} className={size} />}
              heading={
                <BadgedName address={stream.creatorId} badgeBalance={stream.creatorBadgeBalance} lookupId={stream.creatorUsername || stream.creatorId} username={stream.creatorUsername} className="text-white">
                  {t('tip.toCreator', 'Tip {{name}}', { name: stream.streamer || stream.creatorUsername })}
                </BadgedName>
              }
              /* Gifts move real tokens, so the line shows what the sender really holds. */
              line={displayedGiftBalance != null
                  ? t('tip.youHave', 'You have {{amount}} {{unit}}', {
                    amount: displayedGiftBalance.toLocaleString(undefined, { maximumFractionDigits: giftPayWith ? 2 : 0 }),
                    unit: giftPayWith?.symbol ?? tokenLabel(),
                  })
                  : undefined}
              busy={isSendingGift || fundingGift || sendingAppGift || giftSubsBusy}
              /* The ladder. Tapping a gift picks the amount rather than sending
                 anything: the gift is still one tip, and the tier is what that
                 amount buys on screen. Cheapest first: the picker opens on what
                 most viewers will actually send. */
              gifts={{
                tiers: GIFT_LADDER,
                nameOf: (tier) => t(tier.labelKey, tier.name),
                amountOf: (tier) => tier.min,
                tierOf: (value) => tierFromAmount(value),
                plays: (tier) => t('liveGift.plays', 'Plays {{tier}} on the stream', { tier: t(tier.labelKey, tier.name) }),
              }}
              amounts={GIFT_LADDER.map((tier) => tier.min)}
              amount={giftAmount}
              onAmount={setGiftAmount}
              parsed={giftAmount.trim() === '' ? NaN : Number(giftAmount)}
              min={minimumGift}
              short={Number(giftAmount) > 0 && (giftDirect
                ? displayedGiftBalance != null && giftCostIn(Number(giftAmount)) > displayedGiftBalance
                : !giftPayWith && displayedGiftBalance != null && Number(giftAmount) > displayedGiftBalance)}
              buyWhenShort={!giftPayWith}
              unitIcon={dehubCoin}
              unitWord={tokenLabel()}
              /* Tip-to-speech. Optional: a gift with an empty box is exactly the
                 gift it was before, and nothing is spoken. The cap is the
                 synthesiser's, not a style choice: past it a single tip holds
                 the stream's audio for too long. */
              note={{
                id: `gift-tts-${stream.id}`,
                value: giftMessage,
                onChange: (next) => setGiftMessage(next.slice(0, MAX_TTS_CHARS)),
                placeholder: t('liveGift.ttsLabel', 'Say something out loud'),
                hint: t('liveGift.ttsHint', 'Read aloud to everyone watching when your gift lands.'),
                maxLength: MAX_TTS_CHARS,
                voice: { clip: giftVoice, onClip: setGiftVoice, maxSeconds: TIP_VOICE_SECONDS },
                trailing: giftMessage ? <CharCount length={giftMessage.length} max={MAX_TTS_CHARS} className="text-xs text-white/45" /> : null,
              }}
              pay={{
                busyLabel: t('tip.sending', 'Sending…'),
                disabled: !(Number(giftAmount) > 0),
                onClick: handleSendGift,
                label: Number(giftAmount) > 0
                  ? giftDirect
                    ? t('tip.payAmount', 'Send {{amount}} {{unit}}', { amount: giftCostIn(Number(giftAmount)).toLocaleString(), unit: giftDirect.symbol })
                    : t('tip.payAmount', 'Send {{amount}} {{unit}}', { amount: Number(giftAmount).toLocaleString(), unit: tokenLabel() })
                  : t('tip.send', 'Send'),
              }}
              /* The other coins, kept quiet under the button that pays in Tokens. */
              payWith={showGiftDrawer && walletAddress ? (
                <Suspense fallback={null}>
                  <TipPayWith
                    quiet
                    amountDhb={0}
                    value={giftPayWith}
                    onChange={setGiftPayWith}
                    direct
                    recipientName={stream.streamer || stream.creatorUsername}
                    tokenBalance={appGiftBalance ?? undefined}
                  />
                </Suspense>
              ) : undefined}
              links={[
                { key: 'buy', label: _copy("copy.1dffe3aad33c", { defaultValue: "Buy tokens" }), stage: 'buy' as const },
                ...(giftSubsReady && stream.creatorId && !isOwnStream
                  ? [{ key: 'subs', label: t('liveHype.gift.open'), stage: 'subs' as const }]
                  : []),
              ]}
              panels={{
                buy: {
                  title: _copy("copy.1dffe3aad33c", { defaultValue: "Buy tokens" }),
                  body: ({ done }) => (
                    <Suspense fallback={<TipPanelLoading />}>
                      <LiveGiftBuyPanel
                        inFlow
                        open={showGiftDrawer && giftStage === 'buy'}
                        onClose={done}
                        onFunded={() => { setGiftBalanceVersion(v => v + 1); done(); }}
                      />
                    </Suspense>
                  ),
                },
                subs: stream.creatorId ? {
                  title: t('liveHype.gift.title'),
                  body: ({ go }) => (
                    <Suspense fallback={<TipPanelLoading />}>
                      <GiftSubsPanel
                        inFlow
                        open={showGiftDrawer && giftStage === 'subs'}
                        onClose={() => setShowGiftDrawer(false)}
                        onBusy={setGiftSubsBusy}
                        onBuyTokens={() => go('buy')}
                        creatorAddress={stream.creatorId!}
                        creatorName={stream.streamer || stream.creatorUsername}
                        streamId={stream.isLive && !streamEnded ? stream.streamId : null}
                      />
                    </Suspense>
                  ),
                } : undefined,
              }}
            />
          </div>
        </DrawerContent>
      </Drawer>

      {editOpen && editTokenId && (
        <Suspense fallback={null}>
          <EditPostModal
            open={editOpen}
            onOpenChange={setEditOpen}
            tokenId={editTokenId!}
            canReplaceVideo={false}
            currentTitle={stream.title}
            currentDescription={stream.game ?? ''}
            onSuccess={(edited) => applyOptimisticEdit(queryClient, editTokenId!, edited)}
          />
        </Suspense>
      )}

      {/* Activity Log Drawer */}
      <Drawer open={showActivityLog} onOpenChange={setShowActivityLog}>
        <DrawerContent column glass className="px-4 pb-8 max-h-[70dvh]">
          <DrawerHeader className="pl-0 mb-4">
            <DrawerTitle className="text-white flex items-center gap-2">{_copy("copy.5c69a7dca8ac", { defaultValue: "Stream activity" })}</DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto space-y-1">
            {activitiesLoading ? (
              <PageRowsLoading rows={3} round className="py-3" />
            ) : activities.length === 0 ? (
              <AppState icon="live" title={_copy("copy.0a12b92ce789", { defaultValue: "No activity yet" })} size="compact" />
            ) : (
              activities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center gap-3 py-2 px-3 rounded-xl hover:bg-zinc-800/50 transition-colors"
                >
                  {getActivityIcon(activity.type)}
                  <div className="flex-1 min-w-0">
                    <span className="text-sm text-white font-medium">
                      <PersonName address={activity.address} person={{ displayName: activity.username }} />
                    </span>
                    <span className="text-sm text-zinc-400 ml-1.5">
                      {activity.type === 'gift'
                        ? (
                          <>{_copy("copy.7afbb3347fb7", { defaultValue: "sent" })}<DhbAmount
                              amount={activity.giftAmount}
                              currency={activity.giftCurrency}
                              iconClassName="h-3.5 w-3.5"
                            />
                          </>
                        )
                        : activity.type === 'like'
                        ? _copy("copy.a180411d503d", { defaultValue: "liked the stream" })
                        : activity.type === 'join'
                        ? _copy("copy.6b963cc1c2d7", { defaultValue: "joined" })
                        : activity.type === 'leave'
                        ? _copy("copy.360f84035942", { defaultValue: "left" })
                        : activity.message || activity.type}
                    </span>
                  </div>
                  <span className="text-xs text-zinc-400 flex-shrink-0">
                    {activity.timestamp && !Number.isNaN(new Date(activity.timestamp).getTime())
                      ? timeAgo(activity.timestamp)
                      : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </DrawerContent>
      </Drawer>

      {/* AI Chat */}
      <PostAIChatLazy
        isOpen={showAIChat}
        onClose={() => setShowAIChat(false)}
        postContext={{
          tokenId: stream.tokenId,
          type: 'live',
          author: stream.streamer,
          title: stream.title,
          caption: `${streamEnded ? 'Ended stream' : 'Playing'} ${stream.game}${!streamEnded ? ` with ${formatCount(stream.viewers)} viewers` : ''}`,
          imageUrl: stream.thumbnail
        }}
      />

      {clippable && liveClip.sheet}

      {/* Report Modal */}
      <ReportModal
        open={showReportModal}
        onOpenChange={setShowReportModal}
        tokenId={stream.id}
        contentType="video"
      />

      <EndStreamConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        onConfirm={() => {
          setConfirmEnd(false);
          void handleEndStream();
        }}
      />
    </div>
  );
  return (
    <LiveAudienceProfileContext.Provider value={openAudienceProfile}>
      <LiveRoomOfflineContext.Provider value={streamEnded}>{card}</LiveRoomOfflineContext.Provider>
    </LiveAudienceProfileContext.Provider>
  );
}
