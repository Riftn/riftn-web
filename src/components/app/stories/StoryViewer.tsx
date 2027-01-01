/**
 * The full-screen story viewer.
 *
 * One person's moments play in order: a photo for 5 s, a video for its
 * length. Each moment has a track above the header that fills as it plays.
 * Tap the right side for the next one, the left for
 * the one before, hold to pause, swipe down (or Esc) to close, swipe sideways
 * (or the arrows on desktop) for the next person.
 *
 * Watching is counted once per signed-in person. Replies go to the owner as a
 * direct message; likes and views show only to the owner. Your own moments
 * show who watched instead of a reply bar.
 */
import { MessageField } from '@/components/ui/growing-field';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { suspendPageMediaSessions } from '@/lib/media-session';
import { pauseMediaOutside } from '@/lib/pause-media-in';
import { type InfiniteData, type UseInfiniteQueryResult, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { NameBadgeStill } from '@/components/app/NameBadgeStill';
import { toast } from 'sonner';
import { ArrowRight, Ban, ChevronLeft, ChevronRight, Eye, EyeOff, Flag, Gamepad2, Heart, Link2, Loader2, Mic, Play, Repeat2, Star, Trash2, UserMinus, UserRound, Volume2, VolumeX, Wand2 } from 'lucide-react';
import Close from '@/components/ui/cut-icons/close';
import MoreVertical from '@/components/ui/cut-icons/morevertical';
import Plus from '@/components/ui/cut-icons/add';
import Send from '@/components/ui/cut-icons/send';
import ShareIcon from '@/components/ui/cut-icons/feedshare';
import DownloadIcon from '@/components/ui/cut-icons/download';
import { SharedMomentCard } from './SharedMomentCard';
import { getPostMomentDetails } from './post-moment';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import Music from '@/components/ui/cut-icons/music';
import { useAuth } from '@/contexts/AuthContext';
import { isContentModerator } from '@/lib/content-moderator';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl, deviceWidth } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { useStoriesStore } from '@/store/storiesStore';
import {
  deleteStory,
  modDeleteStory,
  getStory,
  getStoryViewers,
  likeStory,
  markStoryViewed,
  reportStory,
  type ShelfEntry,
  type StoryItem,
} from '@/lib/api/dehub/stories';
import { useRefreshStoryShelf } from '@/hooks/use-story-shelf';
import { ageDays, ageLabel, localAge, nameOf, startIndex } from './story-utils';
import { rowFace, StoryLoading } from './StoryLoading';
import { sendStoryReply } from './story-reply';
import { HidePersonPanel } from '@/components/app/hide/HidePersonPanel';
import { unfollowUser } from '@/lib/api/dehub/social';
import { StoryComments } from './StoryComments';
import { MomentCaption } from './MomentCaption';
import { translateMoment, type MomentTranslation } from './moment-translate';
import { ImageTranslationSheet } from '@/components/app/cards/ImageTranslationSheet';
import { useUserLanguage } from '@/hooks/use-user-language';
import Languages from '@/components/ui/cut-icons/language';
import { setFollowOverride, toggleFollowFor, useFollow } from '@/hooks/use-follow';
import { useFollowStatuses } from '@/hooks/use-follow-status';
import '@/styles/live-audience.css';
import { MomentComment, MomentHeart } from './moment-icons';
import { pullOf, turnsOver, yearTurn } from './year/year-turn';
import { ActivityPage, PeekPicture } from './ActivityPage';
import { CardMelt, CardTag, CardWords } from './CardWords';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import { TipGemIcon } from '@/components/app/cards/TipGemIcon';
import { storyGem, useGiftInAir, usePostGift } from '@/lib/post-gift';
import { ActivityControls, HeartKey, type ActivityFocus } from './ActivityControls';
import { markActivityViewed } from '@/lib/activity-viewed';
import { hideLabel, peekTitle, viewedKey } from './activity-play';
import { setActivityBarHidden, setActivityItemsHidden } from '@/lib/activity-shelf-preferences';
import { useBlockAuthor } from '@/hooks/use-block-author';
import '@/styles/stories.css';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
import { personName, initialOf } from '@/lib/person-name';
import { setMediaMuted, useMediaMuted } from '@/lib/video-preferences';
import { useYearSong } from './year/year-song';
import { YearShareSheet } from './year/YearShareSheet';
import { type Cube, cubeFace, holdCube, turnCube } from './story-cube';

interface Props {
  entries: ShelfEntry[];
  startAuthor: number;
  startItem: number;
  openComments?: boolean;
  /** The Moment's shared post is open over it: hidden and held where it is until Back. */
  covered?: boolean;
  onClose: () => void;
}

const HOLD_MS = 220;
/** Taps this close to the left or right edge skip Moments, even on a shared post. */
const POST_EDGE = 0.18;

/**
 * Fill the frame edge to edge when that crops only a little; otherwise keep
 * the whole moment (text and stickers near the sides stay readable on tall
 * phones, landscape moments stay whole).
 */
function fitFor(width: number | null | undefined, height: number | null | undefined, frame: { w: number; h: number } | null): 'cover' | 'contain' {
  const ratio = width && height ? width / height : 9 / 16;
  if (ratio > 1) return 'contain';
  if (!frame || !frame.w || !frame.h) return 'cover';
  const screen = frame.w / frame.h;
  return Math.abs(ratio - screen) / screen <= 0.1 ? 'cover' : 'contain';
}

function useFrameSize() {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') return;
    ro.current = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      setSize(prev => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.current.observe(el);
  }, []);
  return [ref, size] as const;
}

/** Desktop: the people before and after peek at both sides of the viewer. */
function useDocked(): boolean {
  const query = '(min-width: 1024px)';
  const [docked, setDocked] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setDocked(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return docked;
}
const ShareToDmModal = lazy(() => import('@/components/app/modals/ShareToDmModal').then(m => ({ default: m.ShareToDmModal })));
const REPORT_REASONS = [
  ['spam_misleading', 'Spam'],
  ['harassment_bullying', 'Bullying or harassment'],
  ['sexual_content', 'Nudity or sexual content'],
  ['violent_content', 'Violence'],
  ['hateful_content', 'Hate'],
  ['other', 'Something else'],
] as const;

/** The post a story shares: whose it is and what it says. */
const sharedPostQuery = (tokenId: number | null | undefined, me: string | undefined) => ({
  queryKey: ['story-source-post', tokenId, me],
  queryFn: () => getPostMomentDetails(tokenId!),
  staleTime: 60_000,
  retry: false,
});

export function StoryViewer({ entries: initial, startAuthor, startItem, openComments = false, covered = false, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const refreshShelf = useRefreshStoryShelf();
  const me = walletAddress?.toLowerCase() ?? null;

  const [entries, setEntries] = useState(initial);
  const [authorIdx, setAuthorIdx] = useState(startAuthor);
  const [itemIdx, setItemIdx] = useState(() => (startItem >= 0 ? startItem : startIndex(initial[startAuthor])));
  const [videoSize, setVideoSize] = useState<{ id: string; width: number; height: number } | null>(null);
  // Only the bar itself redraws as it fills, not this whole page 60 times a second.
  const bar = useRef<((p: number) => void) | null>(null);
  const setProgress = useCallback((p: number) => bar.current?.(p), []);
  const [held, setHeld] = useState(false);
  const [typing, setTyping] = useState(false);
  // What the reader is doing with an activity's own controls at the foot.
  const [focus, setFocus] = useState<ActivityFocus>(null);
  const [sheet, setSheet] = useState<null | 'viewers' | 'comments' | 'more' | 'report' | 'delete' | 'share' | 'share-dm' | 'translate' | 'tip' | 'year' | 'hide'>(openComments ? 'comments' : null);
  const { language } = useUserLanguage();
  const [translation, setTranslation] = useState<{ id: string; loading: boolean; error: string | null; result: MomentTranslation | null } | null>(null);
  // The same sound switch as feed and post videos: a viewer who turned video
  // sound off there gets silent Moments too, until they unmute one, and that
  // choice carries back. Nobody who never touched it starts muted. A browser
  // that refuses sound on autoplay mutes this viewer only (autoMuted).
  const sharedMuted = useMediaMuted();
  const [autoMuted, setAutoMuted] = useState(false);
  const muted = sharedMuted || autoMuted;
  const toggleMuted = () => {
    if (item?.activity?.year) return yearSong.toggle();
    setAutoMuted(false);
    setMediaMuted(!muted);
  };
  const refuseSound = useCallback(() => setAutoMuted(true), []);
  const toggleMutedRef = useRef(toggleMuted);
  toggleMutedRef.current = toggleMuted;
  // Which moment has its picture in, by id: a cached image can report in before
  // the reset for a new moment runs, so a plain flag could stick at "loading".
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [openingOriginal, setOpeningOriginal] = useState(false);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [hearts, setHearts] = useState<{ id: number; x: number; d: number }[]>([]);
  const docked = useDocked();
  const [frameRef, frameSize] = useFrameSize();
  const queryClient = useQueryClient();

  const entry = entries[authorIdx];
  const snapshot: StoryItem | undefined = entry?.items[itemIdx];
  const customAudience = snapshot?.audience === 'selected' || snapshot?.audience === 'except' || snapshot?.audience === 'close_friends';
  const delivery = useQuery({
    queryKey: ['private-story-playback', snapshot?.id, me],
    queryFn: () => getStory(snapshot!.id, true),
    enabled: customAudience && !!me,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
    refetchInterval: 4 * 60 * 1000,
    retry: false,
  });
  const item = useMemo(() => {
    if (!customAudience) return snapshot;
    if (!snapshot || !me || !delivery.isSuccess) return undefined;
    const { mediaUrl, posterUrl, overlayUrl } = delivery.data.item;
    return { ...snapshot, mediaUrl, posterUrl, overlayUrl };
  }, [snapshot, customAudience, me, delivery.data, delivery.isSuccess]);
  useEffect(() => {
    if (customAudience && (!me || delivery.isError)) onClose();
  }, [customAudience, me, delivery.isError, onClose]);
  const loaded = !!item && loadedId === item.id;
  const setLoaded = useCallback(() => setLoadedId(item?.id ?? null), [item?.id]);
  const own = !!entry && !!me && entry.author.address === me;
  // Activity rows do not say who you follow, so ask, one person ahead each way.
  // Until the answer is in, Follow stays hidden instead of flashing.
  const followStates = useFollowStatuses([authorIdx, authorIdx + 1, authorIdx - 1]
    .map(index => entries[index]?.author.address).filter((address): address is string => !!address && address !== me));
  const followState = entry && followStates[entry.author.address.toLowerCase()];
  const { isFollowing: followOverride } = useFollow(entry?.author.address);
  const following = !!me && (followOverride ?? followState?.isFollowing ?? entry?.following ?? false);
  const house = item?.activity?.house;
  const canFollow = !own && !house && !entry?.own && !following && (!me || followOverride === false || (!!followState && !followState.isFollowRequestPending));
  const audience = useInfiniteQuery({
    queryKey: ['moment-viewers', item?.id, me],
    queryFn: ({ pageParam }) => getStoryViewers(item!.id, pageParam),
    enabled: !!item && own && isAuthenticated && sheet === 'viewers',
    initialPageParam: undefined as string | undefined,
    getNextPageParam: page => page.next ?? undefined,
    refetchInterval: () => item && Date.parse(item.expiresAt) > Date.now() ? 10_000 : false,
    refetchOnWindowFocus: true,
    staleTime: 0,
    gcTime: 0,
  });
  const viewCount = audience.data?.pages[0]?.viewCount ?? item?.viewCount ?? 0;
  const viewsLabel = t('stories.viewsCount', { count: viewCount, formatted: formatCount(viewCount) });
  const linkedPostId = item?.postTokenId;
  const linkedPost = useQuery({ ...sharedPostQuery(linkedPostId, me), enabled: linkedPostId != null });
  // The gift lands in the story it was sent to, before the next one comes.
  const gemId = item ? storyGem(item.id) : '';
  const gift = usePostGift(gemId);
  const giftInAir = useGiftInAir(gemId);
  const [giftLandings, setGiftLandings] = useState(0);
  useEffect(() => { if (giftInAir) return () => setGiftLandings(n => n + 1); }, [giftInAir]);
  // Where a shared post was tapped: "See post" stands there and the Moment waits.
  const [seeAt, setSeeAt] = useState<{ id: string; x: number; y: number } | null>(null);
  const see = seeAt && seeAt.id === item?.id && !covered ? seeAt : null;
  const paused = covered || held || see !== null || giftInAir || typing || focus !== null || sending || sheet !== null || openingOriginal || !loaded;

  const yearSong = useYearSong(!!item?.activity?.year && !covered);

  const viewerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const commentsButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const restoreCommentsFocus = useRef(false);
  const viewedRef = useRef(new Set<string>());
  const changedRef = useRef(false);
  const originalRequest = useRef<symbol | null>(null);
  const replyInput = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const sendingReply = useRef(false);

  // Covered, the open post owns playback: holding the page here paused its
  // video again the moment anyone pressed play.
  const ownsPlayback = !!entry && !!item && !covered;
  useLayoutEffect(() => {
    const viewer = viewerRef.current;
    if (!ownsPlayback || !viewer) return;
    const releaseMedia = pauseMediaOutside(viewer);
    const releaseSessions = suspendPageMediaSessions();
    return () => {
      releaseMedia();
      releaseSessions();
    };
  }, [ownsPlayback]);

  // ── Moving between moments ────────────────────────────────────────
  const close = useCallback(() => {
    originalRequest.current = null;
    if (changedRef.current) refreshShelf();
    onClose();
  }, [onClose, refreshShelf]);

  const pageRef = useRef<HTMLDivElement>(null);
  /** The page being left, copied just before the next person's draws over it. */
  const leavingFace = useRef<HTMLElement | null>(null);
  /** The next person coming round under a finger, and the way back if it lets go early. */
  const pull = useRef<{ dir: 1 | -1; back: { authorIdx: number; itemIdx: number; elapsed: number }; x: number; at: number; speed: number; width: number; progress: number; cube?: Cube; still?: HTMLElement | null; landing?: boolean } | null>(null);
  const goAuthor = useCallback((dir: 1 | -1) => {
    const next = authorIdx + dir;
    if (next < 0 || next >= entries.length) {
      if (dir === 1) close();
      return;
    }
    // Avoid cloning the page and copying video frames for a turn we won't show.
    leavingFace.current = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ? null
      : cubeFace(pageRef.current);
    pull.current = null;
    setAuthorIdx(next);
    setItemIdx(dir === 1 ? startIndex(entries[next]) : 0);
  }, [authorIdx, entries, close]);

  const goItem = useCallback((dir: 1 | -1) => {
    if (!entry) return;
    const next = itemIdx + dir;
    if (next >= entry.items.length) return goAuthor(1);
    if (next < 0) return goAuthor(-1);
    setItemIdx(next);
  }, [entry, itemIdx, goAuthor]);

  const previousAuthor = useRef(authorIdx);
  useLayoutEffect(() => {
    const direction = Math.sign(authorIdx - previousAuthor.current);
    previousAuthor.current = authorIdx;
    const page = pageRef.current;
    const leaving = leavingFace.current;
    leavingFace.current = null;
    if (!direction || !page?.animate) return;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motion?.matches) return;

    let cancel: () => void;
    if (pull.current?.landing) {
      // Back to the person it started from: their still copy covers their page until it is drawn.
      if (!leaving || !page.parentElement) return;
      page.after(leaving);
      const id = window.setTimeout(() => leaving.remove(), 250);
      pull.current = null;
      cancel = () => { window.clearTimeout(id); leaving.remove(); };
    } else if (pull.current) {
      const cube = holdCube(page, leaving, direction as 1 | -1);
      pull.current.cube = cube;
      cube.pose(pull.current.progress);
      cancel = cube.cancel;
    } else cancel = turnCube(page, leaving, direction as 1 | -1);
    motion?.addEventListener?.('change', cancel);
    return () => {
      motion?.removeEventListener?.('change', cancel);
      cancel();
    };
  }, [authorIdx]);

  const elapsedRef = useRef(0);
  /** Where a Story carries on after a swipe that was let go early. */
  const resume = useRef(0);
  const previousPosition = useRef({ authorIdx, itemIdx });
  useEffect(() => {
    elapsedRef.current = resume.current;
    resume.current = 0;
    setProgress(0);
    if (previousPosition.current.authorIdx !== authorIdx || previousPosition.current.itemIdx !== itemIdx) {
      previousPosition.current = { authorIdx, itemIdx };
      setSheet(s => (s === 'viewers' ? s : null));
    }
    setOpeningOriginal(false);
    setReply('');
    setTyping(false);
    return () => { originalRequest.current = null; setFocus(null); };
  }, [snapshot?.id]);

  useEffect(() => {
    if (sheet) {
      sheetRef.current?.querySelector('button')?.focus({ preventScroll: true });
    } else if (restoreCommentsFocus.current) {
      restoreCommentsFocus.current = false;
      // The comments control is hidden until the drawer has closed.
      (commentsButtonRef.current ?? closeButtonRef.current)?.focus({ preventScroll: true });
    }
  }, [item?.id, sheet]);

  const dismissSheet = useCallback(() => {
    restoreCommentsFocus.current = sheet === 'comments';
    setSheet(null);
    if (sheet === 'more') moreButtonRef.current?.focus({ preventScroll: true });
  }, [sheet]);

  // ── Counting the view ─────────────────────────────────────────────
  // Its tile in the activity bar loses its ring, for every kind and signed out too.
  useEffect(() => {
    if (item && loaded && !held) markActivityViewed([viewedKey(item)]);
  }, [item, loaded, held]);
  useEffect(() => {
    if (!item || !loaded || held || own || !isAuthenticated || viewedRef.current.has(item.id)) return;
    viewedRef.current.add(item.id);
    changedRef.current = true;
    setEntries(list => list.map((e, i) => i !== authorIdx ? e : {
      ...e,
      items: e.items.map(it => it.id === item.id ? { ...it, viewed: true } : it),
      seen: e.items.every(it => it.id === item.id || it.viewed),
    }));
    if (!item.activity) markStoryViewed(item.id).catch(() => {});
  }, [item, loaded, held, own, isAuthenticated, authorIdx]);

  // ── The clock ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!item || item.type === 'video') return;
    if (paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsedRef.current += now - last;
      last = now;
      const p = elapsedRef.current / Math.max(1000, item.durationMs || 5000);
      setProgress(Math.min(1, p));
      if (p >= 1) {
        goItem(1);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [item, paused, goItem, setProgress]);

  // Video drives its own progress.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || item?.type !== 'video') return;
    if (paused && loaded) v.pause();
    else if (loaded) v.play().catch(() => { v.muted = true; setAutoMuted(true); v.play().catch(() => {}); });
  }, [paused, loaded, item]);

  // The song plays alongside, from its chosen start, looping.
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !item?.song) return;
    if (paused) a.pause();
    else a.play().catch(() => {});
  }, [paused, item]);

  useEffect(() => {
    const a = audioRef.current;
    if (a && item?.song) {
      a.currentTime = (item.song.startMs || 0) / 1000;
    }
  }, [item]);

  // ── Preload the next pictures, both ways ──────────────────────────
  useEffect(() => {
    const after = entries[authorIdx + 1];
    for (const next of [entry?.items[itemIdx + 1], after?.items[startIndex(after)], entries[authorIdx - 1]?.items[0]]) {
      const picture = next?.type === 'photo' ? next.mediaUrl ?? next.posterUrl : next?.posterUrl;
      if (picture) new Image().src = picture;
    }
    // And the words of a post shared in the next one.
    for (const next of [entry?.items[itemIdx + 1], after?.items[startIndex(after)]]) {
      if (next?.postTokenId != null) void queryClient.prefetchQuery(sharedPostQuery(next.postTokenId, me));
    }
  }, [entry, entries, authorIdx, itemIdx, me, queryClient]);

  // Covered by the post: the tap that opened it lets go, so Back finds the
  // Moment playing on from where it was.
  useEffect(() => {
    if (!covered) return;
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    setHeld(false);
    setDrag(null);
  }, [covered]);

  // ── Keys ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (covered) return;
    const onKey = (e: KeyboardEvent) => {
      // A sheet over the page closes itself first.
      if (focus === 'sheet' || e.defaultPrevented) return;
      if (typing || focus === 'typing') {
        if (e.key === 'Escape') (document.activeElement as HTMLElement | null)?.blur();
        return;
      }
      if (e.key === 'Escape') {
        if (sheet) dismissSheet();
        else close();
        return;
      }
      if (sheet || openingOriginal || (e.target as HTMLElement | null)?.closest?.('button, a, input')) return;
      if (e.key === 'Enter' && item?.activity) { if (item.activity.yearShare) setSheet('year'); else item.activity.main.run(); }
      else if (e.key === 'ArrowRight') goItem(1);
      else if (e.key === 'ArrowLeft') goItem(-1);
      else if (e.key === ' ') { e.preventDefault(); setHeld(h => !h); }
      else if (e.key === 'm' || e.key === 'M') toggleMutedRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goItem, close, typing, focus, item, sheet, openingOriginal, dismissSheet, covered]);

  // No page scroll behind the viewer (the post open over it scrolls as usual).
  useEffect(() => {
    if (covered) return;
    const unlockScroll = lockBodyScroll('story-viewer');
    return () => { unlockScroll(); };
  }, [covered]);

  // ── Touch: tap, hold, swipe ───────────────────────────────────────
  const press = useRef<{ x: number; y: number; t: number; timer: number; onViewers: boolean; onCard: boolean } | null>(null);
  /** A page of the year in someone's hand: which way, from which page, and how fast. */
  const turning = useRef<{ way: 1 | -1; from: number; x: number; at: number; speed: number; width: number } | null>(null);
  const letGo = (over: boolean) => {
    const hand = turning.current;
    turning.current = null;
    if (!hand) return;
    yearTurn.undo = over ? null : () => setItemIdx(hand.from);
    yearTurn.pull = null;
  };
  const onPointerDown = (e: React.PointerEvent) => {
    const target = e.target as Element;
    if (pull.current || sheet || openingOriginal || typing || focus === 'typing' || !e.isPrimary || e.button !== 0
      || target.closest('button:not([data-sv-viewers-trigger], [data-sm-open]), input, textarea, a, [data-sv-slide]')) return;
    const timer = window.setTimeout(() => setHeld(true), HOLD_MS);
    press.current = { x: e.clientX, y: e.clientY, t: performance.now(), timer,
      onViewers: !!target.closest('[data-sv-viewers-trigger]'),
      onCard: !!target.closest('[data-sm-card]') };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (pull.current || Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      window.clearTimeout(p.timer);
      const hand = turning.current;
      if (hand) {
        const now = performance.now();
        const speed = (-(e.clientX - hand.x) * hand.way) / hand.width / Math.max(0.008, (now - hand.at) / 1000);
        Object.assign(hand, { x: e.clientX, at: now, speed: hand.speed * 0.6 + speed * 0.4 });
        yearTurn.pull = pullOf(dx, hand.way, hand.width);
        return;
      }
      const pulled = pull.current;
      if (pulled) {
        if (pulled.landing) return;
        const now = performance.now();
        const speed = (-(e.clientX - pulled.x) * pulled.dir) / Math.max(8, now - pulled.at);
        Object.assign(pulled, { x: e.clientX, at: now, speed: pulled.speed * 0.6 + speed * 0.4 });
        pulled.progress = Math.min(1, Math.max(0, -dx * pulled.dir / pulled.width));
        pulled.cube?.pose(pulled.progress);
        return;
      }
      const way = dx < 0 ? 1 : -1;
      if (item?.activity?.year && yearTurn.live && Math.abs(dx) > Math.abs(dy) && entry?.items[itemIdx + way]) {
        Object.assign(yearTurn, { way, pull: 0, undo: null });
        turning.current = { way, from: itemIdx, x: e.clientX, at: performance.now(), speed: 0, width: Math.min(900, (e.currentTarget as HTMLElement).clientWidth) };
        setHeld(true);
        setDrag(null);
        setItemIdx(itemIdx + way);
        return;
      }
      const near = entries[authorIdx + way];
      if (near && !docked && !drag && !item?.activity?.year && Math.abs(dx) > Math.abs(dy)
        && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && pageRef.current?.animate) {
        const width = Math.max(1, pageRef.current.clientWidth);
        pull.current = { dir: way, back: { authorIdx, itemIdx, elapsed: elapsedRef.current }, x: e.clientX, at: performance.now(), speed: 0, width, progress: Math.min(1, Math.abs(dx) / width) };
        leavingFace.current = pull.current.still = cubeFace(pageRef.current);
        setHeld(true);
        setAuthorIdx(authorIdx + way);
        setItemIdx(way === 1 ? startIndex(near) : 0);
        return;
      }
      setDrag({ x: Math.abs(dx) > Math.abs(dy) ? dx : 0, y: Math.abs(dy) >= Math.abs(dx) ? Math.max(0, dy) : 0 });
    }
  };
  /** The finger is off: on to the next person, or back to the one before. */
  const releasePull = (over: boolean) => {
    const pulled = pull.current;
    if (!pulled || pulled.landing) return;
    if (over) {
      pull.current = null;
      setHeld(false);
      pulled.cube?.land(true);
      return;
    }
    const restore = () => {
      if (authorIdx !== pulled.back.authorIdx) resume.current = pulled.back.elapsed;
      setAuthorIdx(pulled.back.authorIdx);
      setItemIdx(pulled.back.itemIdx);
      setHeld(false);
    };
    if (!pulled.cube) {
      // A cancel can beat the layout effect. There is no turn to animate back.
      pull.current = null;
      leavingFace.current = null;
      previousAuthor.current = pulled.back.authorIdx;
      restore();
      return;
    }
    pulled.landing = true;
    pulled.cube.land(false, () => {
      leavingFace.current = pulled.still ?? null;
      restore();
    });
  };
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    if (pull.current) return releasePull(false);
    letGo(false);
    setHeld(false);
    setDrag(null);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    window.clearTimeout(p.timer);
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    const pulled = pull.current;
    if (pulled) {
      const speed = performance.now() - pulled.at > 120 ? 0 : pulled.speed;
      return releasePull((-dx * pulled.dir > 70 && speed > -0.1) || (-dx * pulled.dir > 24 && speed > 0.35));
    }
    const wasHold = held;
    setHeld(false);
    setDrag(null);
    const hand = turning.current;
    if (hand) {
      const still = performance.now() - hand.at > 120;
      return letGo(turnsOver(pullOf(dx, hand.way, hand.width), still ? 0 : hand.speed));
    }
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 90) {
      if (dy > 0) close();
      else if (item?.activity) { if (!item.activity.year) item.activity.main.run(); }
      else if (own) setSheet('viewers');
      return;
    }
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) return goAuthor(dx < 0 ? 1 : -1);
    if (p.onViewers || wasHold || performance.now() - p.t > HOLD_MS || Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const page = (e.currentTarget as HTMLElement).querySelector('[data-sv-page]')?.getBoundingClientRect() ?? rect;
    const rel = (e.clientX - page.left) / page.width;
    if (see) return setSeeAt(null);
    // A tap on a shared post offers it; the outer edges still skip.
    if (p.onCard && item?.postTokenId != null && rel > POST_EDGE && rel < 1 - POST_EDGE) {
      setSeeAt({ id: item.id, x: Math.min(Math.max(e.clientX - page.left, 84), page.width - 84), y: Math.max(e.clientY - page.top, 130) });
      return;
    }
    // The picture of a live, a stage, an event... opens its full page.
    if (item?.activity && !item.activity.year) {
      if (rel <= POST_EDGE) return goItem(-1);
      if (rel >= 1 - POST_EDGE) return goItem(1);
      if (!(e.target as Element).closest('[data-sv-reply]')) item.activity.main.run();
      return;
    }
    goItem(rel < 0.33 ? -1 : 1);
  };

  // A mouse or trackpad scroll down closes the Moment, and sideways turns to the next person, as the swipes do on touch.
  const wheel = useRef({ sum: 0, side: 0, turned: false, at: 0 });
  const onWheel = (e: React.WheelEvent) => {
    const target = e.target as Element;
    if (sheet || typing || focus === 'typing' || openingOriginal || target.closest('[data-sv-sheet], input, textarea')) return;
    const now = performance.now();
    if (now - wheel.current.at > 300) wheel.current = { sum: 0, side: 0, turned: false, at: now };
    wheel.current.at = now;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      // A row that scrolls sideways itself keeps the scroll.
      for (let el: Element | null = target; el && el !== e.currentTarget; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
      }
      wheel.current.side += e.deltaX;
      // One person per swipe: the glide after it does not turn again.
      if (!wheel.current.turned && Math.abs(wheel.current.side) > 80) {
        wheel.current.turned = true;
        const step = wheel.current.side > 0 ? 1 : -1;
        if (step > 0 ? nextEntry : authorIdx > 0) goAuthor(step);
      }
      return;
    }
    wheel.current.sum = Math.max(0, wheel.current.sum + e.deltaY);
    if (wheel.current.sum > 120) {
      wheel.current.sum = 0;
      close();
    }
  };

  // ── Actions ───────────────────────────────────────────────────────
  const toggleLike = async () => {
    if (!item) return;
    if (!isAuthenticated) return openLoginModal();
    const liked = !item.liked;
    if (liked) {
      const now = Date.now();
      setHearts(list => [...list, ...[0, 1, 2, 3, 4].map(k => ({ id: now + k, x: Math.round((Math.random() - 0.5) * 24), d: k * 140 }))]);
      window.setTimeout(() => setHearts(list => list.filter(h => h.id < now || h.id > now + 4)), 2200);
    }
    setEntries(list => list.map((e, i) => i !== authorIdx ? e : { ...e, items: e.items.map(it => it.id === item.id ? { ...it, liked } : it) }));
    try {
      await likeStory(item.id, liked);
    } catch {
      setEntries(list => list.map((e, i) => i !== authorIdx ? e : { ...e, items: e.items.map(it => it.id === item.id ? { ...it, liked: !liked } : it) }));
    }
  };

  const submitReply = async () => {
    const text = reply.trim();
    if (!item?.allowReplies || own || !isAuthenticated || !text || sendingReply.current) return;
    sendingReply.current = true;
    setSending(true);
    const input = replyInput.current;
    try {
      const outcome = await sendStoryReply(item, text, t('stories.repliedToYourMoment', { defaultValue: 'Replied to your story' }));
      if (outcome === 'paid-chat') {
        toast(t('stories.paidChat', { defaultValue: 'This person charges for messages. Open the chat to send it.' }));
      } else {
        toast.success(t('stories.replySent', { defaultValue: 'Reply sent' }));
        if (replyInput.current === input) {
          setReply('');
          input?.blur();
        }
      }
    } catch {
      toast.error(t('stories.replyFailed', { defaultValue: "Couldn't send your reply. Try again." }));
    } finally {
      sendingReply.current = false;
      setSending(false);
    }
  };

  const removeMoment = async () => {
    if (!item) return;
    try {
      await (own ? deleteStory(item.id) : modDeleteStory(item.id));
      changedRef.current = true;
      const remaining = entry.items.filter(it => it.id !== item.id);
      if (!remaining.length) return close();
      setEntries(list => list.map((e, i) => (i === authorIdx ? { ...e, items: remaining } : e)));
      setItemIdx(i => Math.min(i, remaining.length - 1));
      setSheet(null);
      toast.success(t('stories.deleted', { defaultValue: 'Story deleted' }));
    } catch {
      toast.error(t('stories.deleteFailed', { defaultValue: "Couldn't delete it. Try again." }));
    }
  };

  const report = (reason: string) => {
    if (!item) return;
    const send = () => {
      void reportStory(item.id, reason)
        .then(() => toast.success(t('stories.reported', { defaultValue: 'Thanks. We will take a look.' })))
        .catch(() => toast.error(t('stories.reportFailed', { defaultValue: "Couldn't send the report. Try again." })));
    };
    if (!isAuthenticated) {
      close();
      return openLoginModal({ then: send });
    }
    setSheet(null);
    send();
  };

  const { blockAuthor } = useBlockAuthor();
  // The Hide sheet hid their stories or posts: closing it moves on to the next person.
  const hidAuthorRef = useRef(false);
  const closeSheet = () => {
    dismissSheet();
    if (!hidAuthorRef.current) return;
    hidAuthorRef.current = false;
    goAuthor(1);
  };

  const unfollowAuthor = (address: string) => {
    setSheet(null);
    void unfollowUser(address)
      .then(result => {
        if (!result?.result) throw new Error('unfollow failed');
        changedRef.current = true;
        setFollowOverride(address, false);
        setEntries(list => list.map(e => e.author.address === address ? { ...e, following: false } : e));
        toast.success(t('stories.unfollowedToast', { defaultValue: 'Unfollowed' }));
      })
      .catch(() => toast.error(t('common.tryAgain', { defaultValue: 'Try again' })));
  };

  const openProfile = (address: string) => {
    close();
    navigate(`/app/profile?id=${address}`);
  };

  // A person's face opens their profile, Riftn's own page opens itself.
  const openAuthor = () => (house ? item!.activity!.main.run() : openProfile(entry!.author.address));

  const openFilter = (id: string) => {
    close();
    navigate(`/filter/${id}`);
  };

  const openLinkedPost = async () => {
    if (!item || item.postTokenId == null) return;
    const viewer = useStoriesStore.getState().viewer;
    const details = linkedPost.isPending
      ? (await linkedPost.refetch({ cancelRefetch: false })).data
      : linkedPost.data;
    const position = previousPosition.current;
    if (viewer !== useStoriesStore.getState().viewer || position.authorIdx !== authorIdx || position.itemIdx !== itemIdx) return;
    const author = details?.authorAddress || item.postAuthorAddress || (item.postAuthorName ? undefined : entry?.author.address);
    // A failed preview leaves data undefined. Let the post page resolve access.
    if ((details?.authorPrivate || details === null) && author) return openProfile(author);

    // Always the post page. Handing a shared video to the shorts player
    // left people on a paused clip with no way into the post itself. The
    // viewer stays mounted under it, hidden and held, so Back shows it again
    // at once on the same Moment instead of the page it was opened over.
    const path = `/app/post/${item.postTokenId}`;
    if (changedRef.current) refreshShelf();
    useStoriesStore.getState().parkViewer({ origin: window.history.state?.key ?? 'default', path, wallet: me });
    navigate(path);
  };

  const followAuthor = () => {
    if (!entry) return;
    if (!isAuthenticated) return openLoginModal();
    const address = entry.author.address;
    setEntries(list => list.map(e => e.author.address === address ? { ...e, following: true } : e));
    changedRef.current = true;
    void toggleFollowFor(queryClient, address, false, { name: nameOf(entry.author) }).then(ok => {
      if (!ok) setEntries(list => list.map(e => e.author.address === address ? { ...e, following: false } : e));
    });
  };

  // "Hide live", "Hide story"...: the same hide as the row's menu, and on to the next page.
  const hideCurrent = (ids: string[]) => {
    setActivityItemsHidden(ids, true);
    setSheet(null);
    toast(t('stories.play.hidden', { defaultValue: 'Hidden from your activity bar' }), {
      action: { label: t('common.undo', { defaultValue: 'Undo' }), onClick: () => setActivityItemsHidden(ids, false) },
    });
    const gone = entries[authorIdx]?.items[itemIdx]?.id;
    const left = entries.map(e => ({ ...e, items: e.items.filter(it => it.id !== gone) }));
    if (!left[authorIdx]?.items.length) {
      const rest = left.filter(e => e.items.length > 0);
      if (!rest.length) return close();
      setEntries(rest);
      setAuthorIdx(Math.min(authorIdx, rest.length - 1));
      setItemIdx(0);
      return;
    }
    setEntries(left);
    setItemIdx(Math.min(itemIdx, left[authorIdx].items.length - 1));
  };
  if (!entry || !item) return null;
  const a = entry.author;
  const shareable = item.shareable && Date.parse(item.expiresAt) > Date.now();
  const momentUrl = new URL(`/app/moment/${encodeURIComponent(item.id)}`, window.location.origin).href;
  const remix = () => {
    const source = { id: item.id, name: nameOf(a) };
    const openComposer = () => useStoriesStore.getState().openCreator(source);
    close();
    if (isAuthenticated) openComposer();
    else openLoginModal({ then: openComposer });
  };
  // Caption + words drawn on the picture, in the viewer's language.
  const translateItem = async () => {
    const id = item.id;
    setTranslation({ id, loading: true, error: null, result: null });
    setSheet('translate');
    try {
      const result = await translateMoment(item, language);
      setTranslation(cur => (cur?.id === id ? { id, loading: false, error: null, result } : cur));
    } catch {
      setTranslation(cur => (cur?.id === id
        ? { id, loading: false, error: t('copy.037091068590', { defaultValue: 'Translation failed' }), result: null }
        : cur));
    }
  };
  const copyLink = async (url = momentUrl) => {
    try {
      await navigator.clipboard.writeText(url);
      dismissSheet();
      toast.success(t('stories.linkCopied', { defaultValue: 'Link copied' }));
    } catch {
      toast.error(t('stories.copyLinkFailed', { defaultValue: "Couldn't copy the story link." }));
    }
  };
  const shareLink = async (url = momentUrl) => {
    if (typeof navigator.share !== 'function') return copyLink(url);
    try {
      await navigator.share({ url });
      dismissSheet();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copyLink(url);
    }
  };
  const openOriginal = async () => {
    if (!item.remixSourceId || originalRequest.current) return;
    const request = Symbol();
    originalRequest.current = request;
    setOpeningOriginal(true);
    try {
      const { author, item: original } = await getStory(item.remixSourceId);
      if (originalRequest.current !== request) return;
      if (!author || !original.shareable || Date.parse(original.expiresAt) <= Date.now()) {
        throw new Error('Original moment unavailable');
      }
      if (changedRef.current) refreshShelf();
      useStoriesStore.getState().openViewer(
        [{ author, own: author.address === me, following: false, seen: original.viewed, latestAt: original.createdAt, items: [original] }],
        0,
        { item: 0 },
      );
    } catch {
      if (originalRequest.current === request) toast.error(t('stories.originalUnavailable', { defaultValue: 'The original story is no longer available.' }));
    } finally {
      if (originalRequest.current === request) {
        originalRequest.current = null;
        setOpeningOriginal(false);
      }
    }
  };
  const face = house ? house.face : a.avatarImageUrl ? buildAvatarUrl(a.address, a.avatarImageUrl) : buildAvatarCdnFallbackUrl(a.address, undefined);
  const nextEntry = entries[authorIdx + 1];
  const size = videoSize?.id === item.id ? videoSize : item;
  const fit = item.type === 'video' && (!size.width || !size.height)
    ? 'contain' : fitFor(size.width, size.height, frameSize);
  /** Free height above (and below) a picture shown whole. */
  const edge = fit === 'contain' && frameSize ? Math.max(0, (frameSize.h - frameSize.w / (size.width && size.height ? size.width / size.height : 9 / 16)) / 2) : 0;
  const seek = (fraction: number) => {
    let seconds: number;
    if (item.type === 'video') {
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
      seconds = fraction * video.duration;
      video.currentTime = seconds;
    } else {
      elapsedRef.current = fraction * Math.max(1000, item.durationMs || 5000);
      seconds = elapsedRef.current / 1000;
    }
    const audio = audioRef.current;
    if (audio && item.song && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = ((item.song.startMs || 0) / 1000 + seconds) % audio.duration;
    }
    setProgress(fraction);
  };
  const linkedKind = item.postKind ?? linkedPost.data?.kind ?? (item.type === 'video' ? 'video' : 'photo');
  const boxedPhoto = linkedPostId != null && item.type === 'photo' && linkedKind !== 'text' && !item.postFill;
  /** Every photo and video Story carries the words of a card, whether it was shared from a post or not. */
  const words = !item.activity && !(linkedPostId != null && linkedKind === 'text');
  const boxed = words && linkedPostId != null && !item.postFill;
  const photoRatio = item.width && item.height ? item.width / item.height : 9 / 16;
  const mentionTargets = item.mentions.length > 0 && (
    <div data-sv-mention-frame style={{ '--linked-photo-ratio': photoRatio } as React.CSSProperties}>
      {item.mentions.map(m => (
        <button
          key={m.address}
          type="button"
          data-sv-mention
          aria-label={t('stories.openProfile', { defaultValue: 'Open profile' })}
          style={{
            left: `${(m.x + m.w / 2) * 100}%`,
            top: `${(m.y + m.h / 2) * 100}%`,
            width: `${Math.max(m.w, 0.1) * 100}%`,
            height: `${Math.max(m.h, 0.04) * 100}%`,
          }}
          onClick={() => openProfile(m.address)}
        />
      ))}
    </div>
  );
  /** Where the Story came from: the filter it wears, the Story it was made from. */
  const credits = (item.filter || item.remixSourceId) && (
    <>
      {item.filter && (
        <button type="button" data-sv-original data-st-dark-glass onClick={() => openFilter(item.filter!.id)}
          aria-label={t('madeFilters.openCredit', { name: item.filter.name, defaultValue: 'Filter: {{name}}. Open it to try it' })}>
          <Wand2 className="w-4 h-4" />
          <span className="truncate">{item.filter.name}</span>
        </button>
      )}
      {item.remixSourceId && (
        <button type="button" data-sv-original data-st-dark-glass onClick={openOriginal} disabled={openingOriginal}>
          <Repeat2 className="w-4 h-4" />
          {t('stories.watchOriginal', { defaultValue: 'Watch original story' })}
        </button>
      )}
    </>
  );
  const media = item.type === 'video' ? (
    <video
      key={item.id}
      ref={videoRef}
      data-sv-media
      src={item.mediaUrl ?? undefined}
      poster={item.posterUrl || (pull.current && !loaded ? rowFace(entry, itemIdx) : null) || undefined}
      style={fit === 'contain' ? { objectFit: 'contain', objectPosition: 'center' } : undefined}
      onLoadedMetadata={({ currentTarget: video }) => {
        if (video.videoWidth && video.videoHeight) {
          setVideoSize({ id: item.id, width: video.videoWidth, height: video.videoHeight });
        }
      }}
      playsInline
      autoPlay={!sheet}
      muted={muted || item.muted}
      onLoadedData={() => setLoaded()}
      onTimeUpdate={e => {
        const v = e.currentTarget;
        if (v.duration) setProgress(v.currentTime / v.duration);
      }}
      onEnded={() => { if (!paused) goItem(1); }}
      onError={() => setLoaded()}
    />
  ) : (
    <img
      key={item.id}
      data-sv-media
      src={item.mediaUrl ?? item.posterUrl ?? undefined}
      alt={item.caption ?? ''}
      onLoad={() => setLoaded()}
      onError={() => setLoaded()}
      draggable={false}
    />
  );

  const body = (
    <div
      ref={viewerRef}
      data-stories
      data-story-viewer
      data-docked={docked ? 'true' : undefined}
      data-under-sheet={focus === 'sheet' ? 'true' : undefined}
      data-keep-dark
      role="dialog"
      aria-modal="true"
      aria-label={nameOf(a)}
      aria-hidden={covered || undefined}
      style={covered ? { display: 'none' } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelPress}
      onWheel={onWheel}
    >
      <div data-sv-backdrop style={{ backgroundImage: item.posterUrl ? `url("${item.posterUrl}")` : undefined }} />
      <div
        ref={pageRef}
        data-sv-page
        style={drag ? { transform: `${window.innerWidth >= 768 && !item.activity?.year ? 'translate(-50%, -50%) ' : ''}translate(${drag.x * 0.4}px, ${drag.y}px) scale(${1 - Math.min(0.15, drag.y / 1600)})`, transition: 'none' } : undefined}
      >
        <div data-sv-media-frame ref={frameRef} data-fit={fit} style={{ '--sv-edge': `${edge}px` } as React.CSSProperties}>
          {/* Their face, already here from the row, until the picture is: never a black page. */}
          {face && <img data-sv-face src={rowFace(entry, itemIdx) ?? face} alt="" draggable={false} />}
          {/* Whatever the picture leaves free is its own blur, never a black bar. */}
          {words && (boxed || fit === 'contain') && item.posterUrl && <img data-sv-around src={item.posterUrl} alt="" draggable={false} />}
          {linkedPostId != null ? (
            <>
              {linkedKind === 'text' && media}
              <SharedMomentCard
                details={linkedPost.data}
                fallback={{
                  authorName: item.postAuthorName || nameOf(a),
                  authorHandle: item.postAuthorName || a.username || undefined,
                  avatarUrl: item.postAuthorName ? undefined : face ?? undefined,
                }}
                kind={linkedKind}
                ratio={size.width && size.height ? size.width / size.height : undefined}
                fill={item.postFill === true}
                pending={linkedPost.isPending}
                onActivate={event => { if (event.detail === 0) openLinkedPost(); }}
              >
                {linkedKind !== 'text' && media}
                {boxedPhoto && mentionTargets}
              </SharedMomentCard>
            </>
          ) : item.activity ? (
            <ActivityPage key={item.id} play={item.activity} cover={item.posterUrl} author={a} face={face} muted={muted || (own && !!item.activity.live)} covered={covered} onReady={setLoaded} onSoundRefused={refuseSound} />
          ) : media}
          {item.overlayUrl && <img data-sv-media src={item.overlayUrl} alt="" draggable={false} style={{ pointerEvents: 'none' }} />}
          {item.song && (
            <audio
              key={`song-${item.id}`}
              ref={audioRef}
              src={item.song.audioUrl.split('#')[0]}
              loop
              muted={muted}
              preload="auto"
            />
          )}
          <div data-sv-shade />
          {see && (
            <button key={`${see.x}:${see.y}`} type="button" data-sv-see style={{ left: see.x, top: see.y }} onClick={() => { setSeeAt(null); void openLinkedPost(); }}>
              {t('votedOff.seePost', { defaultValue: 'See post' })}<ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
            </button>
          )}
          {!loaded && <StoryLoading face={rowFace(entry, itemIdx)} />}

          {!boxedPhoto && mentionTargets}
          {words && (
            <>
              {/* The head already says who it is: a Story without words keeps its foot clear. */}
              {!boxed && (item.caption || linkedPostId != null) && <CardMelt src={item.posterUrl} soft={linkedPostId == null} />}
              {/* All of them at once: a title that came later pushed the label up. */}
              {(item.caption || (linkedPostId == null ? credits : !linkedPost.isPending)) && <CardWords kind="moment" tagged={false}
                title={item.caption
                  ? <MomentCaption key={item.id} text={item.caption} publicContent={item.shareable === true} />
                  : linkedPostId != null ? linkedPost.data?.title || linkedPost.data?.description : null}
                size={!item.caption || item.caption.length <= 40 ? undefined : item.caption.length <= 90 ? 'medium' : 'long'}
                faces={[linkedPost.data?.avatarUrl]}
                line={linkedPostId != null
                  ? [linkedPost.data?.authorName || item.postAuthorName, linkedPost.data?.views
                    ? t('stories.spot.views', { count: linkedPost.data.views, n: formatCount(linkedPost.data.views), defaultValue: '{{n}} views' }) : null].filter(Boolean).join(', ')
                  : null}>
                {credits}
              </CardWords>}
            </>
          )}
        </div>

        <div data-sv-timing dir="ltr">
          {entry.items.map((story, index) => (
            <span key={story.id} data-played={index < itemIdx}>
              {index === itemIdx ? (
                <StoryBar key={item.id} fill={bar} at={itemIdx + 1} of={entry.items.length} onSeek={seek} />
              ) : (
                <button type="button" onClick={() => setItemIdx(index)}
                  aria-label={t('stories.jumpTo', { defaultValue: 'Go to story {{number}}', number: index + 1 })} />
              )}
            </span>
          ))}
        </div>
        <div data-sv-scrim aria-hidden="true" />

        {/* Who posted it, straight on the picture like the live player: the
            face with Follow as a small glass +, name and age, then bare icons. */}
        <div data-sv-head>
          <span data-sv-face data-house={house ? 'true' : undefined}>
            <button type="button" onClick={openAuthor} aria-label={nameOf(a)}>
              {face ? <img src={face} alt="" /> : <span />}
            </button>
            {canFollow && (
              <button type="button" data-live-follow onClick={followAuthor} aria-label={t('follow.follow', { defaultValue: 'Follow' })}>
                <Plus />
              </button>
            )}
          </span>
          <button type="button" data-sv-who onClick={openAuthor}>
            <b data-badged={!item.activity || item.activity.badge ? '' : undefined}>{item.activity?.badge ? <><span>{nameOf(a)}</span><NameBadgeStill src={item.activity.badge} /></> : item.activity ? nameOf(a) : <><span>{own ? t('stories.yourDay', { defaultValue: 'Your day' }) : nameOf(a)}</span><CardTag kind="moment" /></>}</b>
            {item.activity ? (
              <small>{item.activity.when ?? item.activity.detail}</small>
            ) : (
            <small>
              {/* Other languages bring their own "ago" ("9 sa. önce"); "now" never takes one. */}
              {/* From a day on, "1 day ago", "2 days ago": an archived moment never reads "30h ago". */}
              {ageDays(item.createdAt) !== null
                ? t('comments.daysAgo', { count: ageDays(item.createdAt) })
                : !i18n.language?.startsWith('en') || ageLabel(item.createdAt) === 'now'
                ? localAge(item.createdAt, i18n.language)
                : t('stories.agoLabel', { time: ageLabel(item.createdAt), defaultValue: '{{time}} ago' })}
              {item.audience === 'followers' ? ` · ${t('stories.followersOnly', { defaultValue: 'Followers' })}` : ''}
              {item.closeFriends || item.audience === 'close_friends' ? (
                <span data-sv-close-friends> <Star className="inline size-3 -mt-px" fill="currentColor" aria-hidden /> {t('stories.closeFriends', { defaultValue: 'Close friends' })}</span>
              ) : null}
            </small>
            )}
          </button>
          {(item.type === 'video' && !item.muted) || item.song || item.activity?.live || item.activity?.show?.type === 'replay' || item.activity?.show?.type === 'tv' ? (
            <button type="button" data-sv-icon onClick={toggleMuted} aria-label={muted ? t('stages.unmute', { defaultValue: 'Unmute' }) : t('stages.mute', { defaultValue: 'Mute' })}>
              {muted ? <VolumeX className="w-[18px] h-[18px]" /> : <Volume2 className="w-[18px] h-[18px]" />}
            </button>
          ) : null}
          {item.activity?.year && !yearSong.broken && (
            <button type="button" data-sv-icon data-year-sound onClick={yearSong.toggle} aria-label={yearSong.heard ? t('stages.mute', { defaultValue: 'Mute' }) : t('stages.unmute', { defaultValue: 'Unmute' })}>
              {yearSong.heard ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" />}
            </button>
          )}
          {!item.activity?.year && <button ref={moreButtonRef} type="button" data-sv-icon onClick={() => setSheet('more')} aria-label={t('stories.moreActions', { defaultValue: 'Story options' })} aria-expanded={sheet === 'more'}>
            <MoreVertical className="w-5 h-5" />
          </button>}
          <button ref={closeButtonRef} type="button" data-sv-icon onClick={close} aria-label={t('common.close', { defaultValue: 'Close' })}>
            <Close className="w-5 h-5" />
          </button>
        </div>

        {/* Status on one line, text on the picture like the live pills. */}
        <div data-sv-status>
          {own && !item.activity && (
            <button type="button" data-sv-pill data-sv-viewers-trigger onClick={() => setSheet('viewers')} aria-label={t('stories.whoWatched', { defaultValue: 'Who watched' })}>
              <Eye className="w-3.5 h-3.5" />
              {viewsLabel}
              {(item.likeCount ?? 0) > 0 && (<><Heart className="w-3 h-3 ml-1 fill-current text-[rgb(255_45_122)]" />{formatCount(item.likeCount ?? 0)}</>)}
            </button>
          )}
          {item.song && (
            <span data-sv-pill data-sv-song-pill>
              {item.song.artworkUrl ? <img src={item.song.artworkUrl} alt="" /> : <Music className="w-3.5 h-3.5" />}
              <span>{item.song.title}{item.song.artist ? ` · ${item.song.artist}` : ''}</span>
            </span>
          )}
        </div>

        {!item.activity && !words && (item.caption || credits) && (
          <div data-sv-caption>
            {credits}
            {item.caption && <MomentCaption key={item.id} text={item.caption} publicContent={item.shareable === true} />}
          </div>
        )}

        <div data-sv-flow aria-hidden="true">
          {hearts.map(h => (
            <i key={h.id} style={{ '--x': `${h.x}px`, '--d': `${h.d}ms` } as React.CSSProperties}><MomentHeart className="w-6 h-6" filled /></i>
          ))}
        </div>


        {item.activity ? (
          <div data-sv-reply data-row={item.activity.year ? undefined : 'true'} style={sheet ? { visibility: 'hidden' } : undefined}>
            {item.activity.year ? (
              <>
                <button type="button" data-sv-cta onClick={() => setSheet('year')} aria-haspopup="dialog">
                  {CTA_ICONS[item.activity.main.icon]}
                  {item.activity.main.label}
                </button>
                {item.activity.save && (
                  <button type="button" data-sv-cta data-sv-cta-second data-year-save={item.activity.second ? 'icon' : ''} onClick={item.activity.save.run} aria-label={item.activity.save.label}>
                    {CTA_ICONS[item.activity.save.icon]}
                    {!item.activity.second && item.activity.save.label}
                  </button>
                )}
                {item.activity.second && (
                  <button type="button" data-sv-cta data-sv-cta-second onClick={item.activity.second.run}>
                    {item.activity.second.label}
                    {CTA_ICONS[item.activity.second.icon]}
                  </button>
                )}
                {item.activity.heart && <HeartKey key={item.id} tokenId={item.activity.heart} />}
              </>
            ) : (
              <ActivityControls key={item.id} play={item.activity} author={a} face={face ?? null} own={own}
                following={following} onFocus={setFocus} />
            )}
          </div>
        ) : (
        <div data-sv-reply data-row="true" style={sheet ? { visibility: 'hidden' } : undefined}>
          <div data-sv-bar>
            {own ? (
              <button type="button" data-sv-field data-sv-viewers-trigger onClick={() => setSheet('viewers')} aria-label={t('stories.whoWatched', { defaultValue: 'Who watched' })}>
                <Eye className="w-[18px] h-[18px]" />
                {viewsLabel}
                {(item.likeCount ?? 0) > 0 && (<><MomentHeart className="w-4 h-4 ml-1.5" filled />{formatCount(item.likeCount ?? 0)}</>)}
              </button>
            ) : !isAuthenticated ? (
              <button type="button" data-sv-field onClick={() => openLoginModal()}>
                {t('messages.reply', { defaultValue: 'Reply' })}
              </button>
            ) : item.allowReplies ? (
              <MessageField
                key={item.id}
                ref={replyInput}
                data-sv-field
                value={reply}
                maxLength={500}
                readOnly={sending}
                onValue={setReply}
                onSend={() => void submitReply()}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                placeholder={t('messages.reply', { defaultValue: 'Reply' })}
                aria-label={t('stories.sendPrivateReply', { defaultValue: 'Send a private reply' })}
              />
            ) : (
              <span data-sv-field data-off>{t('stories.repliesOff', { defaultValue: 'Replies are off' })}</span>
            )}
            {/* Makes room for the words while a reply is being typed. */}
            {!own && !typing && !reply && !sending && (
              <button type="button" data-sv-key data-sv-tip data-tip-post={gemId} onClick={() => (isAuthenticated ? setSheet('tip') : openLoginModal())} aria-label={t('comments.tip', { defaultValue: 'Tip' })}>
                <TipGemIcon tipped={false} burstKey={giftLandings} gift={gift} className="w-[22px] h-[22px]" />
              </button>
            )}
            {!own && (
              <button type="button" data-sv-key data-on={item.liked ? 'true' : 'false'} onClick={toggleLike} aria-label={t('stories.like', { defaultValue: 'Like' })} aria-pressed={item.liked}>
                <MomentHeart className="w-[22px] h-[22px]" filled={item.liked} />
              </button>
            )}
            <button ref={commentsButtonRef} type="button" data-sv-key onClick={() => setSheet('comments')} aria-label={t('stories.comments', { defaultValue: 'Comments' })}>
              <MomentComment className="w-[22px] h-[22px]" />
              {(item.commentCount ?? 0) > 0 && <span data-sv-count>{formatCount(item.commentCount ?? 0)}</span>}
            </button>
          </div>
          {!own && isAuthenticated && item.allowReplies && (typing || reply || sending) ? (
            <Button type="button" size="icon" data-sv-key data-sv-send onPointerDown={e => e.preventDefault()}
              onClick={submitReply} disabled={!reply.trim()} loading={sending}
              aria-label={t('stories.sendPrivateReply', { defaultValue: 'Send a private reply' })}>
              {!sending && <Send className="!size-5" />}
            </Button>
          ) : linkedPostId != null ? (
            <button type="button" data-sv-open onClick={() => void openLinkedPost()}>{t('stories.do.open', { defaultValue: 'Open' })}</button>
          ) : own && shareable ? (
            <button type="button" data-sv-open onClick={() => setSheet('share')}>{t('stories.share', { defaultValue: 'Share' })}</button>
          ) : (
            <button type="button" data-sv-open onClick={openAuthor}>{t('nav.profile', { defaultValue: 'Profile' })}</button>
          )}
        </div>
        )}


        {sheet === 'share-dm' && (
          <Suspense fallback={null}>
            <ShareToDmModal open url={momentUrl} aboveMoment onOpenChange={open => { if (!open) setSheet('share'); }} />
          </Suspense>
        )}
        {sheet === 'translate' && translation?.id === item.id && (
          <ImageTranslationSheet
            isOpen
            aboveMoment
            onClose={() => { setSheet(null); setTranslation(null); }}
            isLoading={translation.loading}
            error={translation.error}
            result={translation.result}
          />
        )}
        {!own && (
          <TipModalLazy key={`tip-${a.address}`} open={sheet === 'tip'} onOpenChange={open => { if (!open) setSheet(null); }}
            creatorAddress={a.address} creatorName={nameOf(a)} gemSpot={gemId} aboveMoment />
        )}
        {sheet && sheet !== 'share-dm' && sheet !== 'translate' && sheet !== 'tip' && (
          <div data-sv-sheet-backdrop data-inline-comments={sheet === 'comments' || undefined} onClick={closeSheet}>
            <div ref={sheetRef} data-sv-sheet onClick={e => e.stopPropagation()}>
              {sheet === 'viewers' && own && <ViewersList item={item} audience={audience} viewsLabel={viewsLabel} onOpen={openProfile} onClose={dismissSheet} />}
              {sheet === 'comments' && (
                <StoryComments
                  key={`story-comments:${item.id}`}
                  item={item}
                  signedIn={isAuthenticated}
                  onOpen={openProfile}
                  onClose={dismissSheet}
                  onSignIn={() => openLoginModal()}
                  onCount={n => {
                    setEntries(list => list.map((e, i) => i !== authorIdx ? e : { ...e, items: e.items.map(it => it.id === item.id ? { ...it, commentCount: n } : it) }));
                  }}
                />
              )}
              {sheet === 'year' && item.activity?.yearShare && <YearShareSheet key={`year-share:${item.id}`} {...item.activity.yearShare} onClose={dismissSheet} />}
              {sheet === 'share' && shareable && (
                <div className="flex flex-col">
                  {isAuthenticated && <SheetButton onClick={() => setSheet('share-dm')}><Send className="size-[18px]" />{t('copy.20e392c29da3', { defaultValue: 'Send in a message' })}</SheetButton>}
                  <SheetButton onClick={() => void copyLink()}><Link2 className="size-[18px]" />{t('postOptions.copyLink', { defaultValue: 'Copy link' })}</SheetButton>
                  {typeof navigator.share === 'function' && <SheetButton onClick={() => void shareLink()}><ShareIcon className="size-[18px]" />{t('stories.share', { defaultValue: 'Share' })}</SheetButton>}
                  <SheetButton onClick={remix}><Repeat2 className="size-[18px]" />{t('stories.addToMoment', { defaultValue: 'Add to your story' })}</SheetButton>
                </div>
              )}
              {sheet === 'more' && item.activity && (
                <div className="flex flex-col">
                  {item.activity.share && <SheetButton onClick={() => void shareLink(new URL(item.activity!.share!, window.location.origin).href)}><ShareIcon className="w-[18px] h-[18px]" />{t('stories.share', { defaultValue: 'Share' })}</SheetButton>}
                  <SheetButton onClick={() => hideCurrent(item.activity!.hideIds)}><EyeOff className="w-[18px] h-[18px]" />{hideLabel(item.activity.kind, t, item.activity.show)}</SheetButton>
                  <SheetButton onClick={() => { setActivityBarHidden(true); close(); }}><EyeOff className="w-[18px] h-[18px]" />{t('stories.activity.hideBar', { defaultValue: 'Hide activity bar' })}</SheetButton>
                  {!own && !entry.own && !house && <SheetButton onClick={() => openProfile(a.address)}><UserRound className="size-[18px]" />{t('stories.viewProfile', { defaultValue: 'View profile' })}</SheetButton>}
                  {!own && !entry.own && !house && isAuthenticated && <SheetButton onClick={() => setSheet('hide')}><VolumeX className="size-[18px]" />{t('hidePerson.menu', 'Hide or mute')}</SheetButton>}
                  {!own && !entry.own && !house && isAuthenticated && <SheetButton danger onClick={() => { setSheet(null); void blockAuthor(a.address, nameOf(a), () => hideCurrent(item.activity!.hideIds)); }}><Ban className="size-[18px]" />{t('stories.play.blockCreator', { defaultValue: 'Block creator' })}</SheetButton>}
                </div>
              )}
              {sheet === 'more' && !item.activity && (
                <div className="flex flex-col">
                  {!own && <SheetButton onClick={() => hideCurrent([`story:${item.id}`])}><EyeOff className="w-[18px] h-[18px]" />{hideLabel('moment', t)}</SheetButton>}
                  {shareable && (
                    <>
                      {!(own && linkedPostId == null) && <SheetButton onClick={() => setSheet('share')}><ShareIcon className="w-[18px] h-[18px]" />{t('stories.share', { defaultValue: 'Share' })}</SheetButton>}
                      <SheetButton onClick={remix}><Repeat2 className="w-[18px] h-[18px]" />{t('stories.remix', { defaultValue: 'Remix' })}</SheetButton>
                      <SheetButton onClick={() => void copyLink()}><Link2 className="w-[18px] h-[18px]" />{t('postOptions.copyLink', { defaultValue: 'Copy link' })}</SheetButton>
                    </>
                  )}
                  <SheetButton onClick={() => void translateItem()}><Languages className="size-[18px]" />{t('stories.translate', { defaultValue: 'Translate' })}</SheetButton>
                  {own ? (
                    <>
                      <SheetButton onClick={() => setSheet('viewers')}><Eye className="size-[18px]" />{t('stories.whoWatched', { defaultValue: 'Who watched' })}</SheetButton>
                      <SheetButton danger onClick={() => setSheet('delete')}><Trash2 className="size-[18px]" />{t('stories.deleteMoment', { defaultValue: 'Delete story' })}</SheetButton>
                    </>
                  ) : (
                    <>
                      <SheetButton onClick={() => openProfile(a.address)}><UserRound className="size-[18px]" />{t('stories.viewProfile', { defaultValue: 'View profile' })}</SheetButton>
                      {isAuthenticated && following && (
                        <SheetButton onClick={() => unfollowAuthor(a.address)}><UserMinus className="size-[18px]" />{t('stories.unfollow', { defaultValue: 'Unfollow' })}</SheetButton>
                      )}
                      {isAuthenticated && (
                        <SheetButton onClick={() => setSheet('hide')}><VolumeX className="size-[18px]" />{t('hidePerson.menu', 'Hide or mute')}</SheetButton>
                      )}
                      <SheetButton danger onClick={() => setSheet('report')}><Flag className="size-[18px]" />{t('stories.report', { defaultValue: 'Report' })}</SheetButton>
                      {isAuthenticated && isContentModerator(walletAddress) && (
                        <SheetButton danger onClick={() => setSheet('delete')}><Trash2 className="size-[18px]" />{t('stories.deleteMoment', { defaultValue: 'Delete story' })}</SheetButton>
                      )}
                    </>
                  )}
                </div>
              )}
              {sheet === 'hide' && <HidePersonPanel address={a.address} name={nameOf(a)} onChange={change => {
                changedRef.current = true;
                if (change.theirStories !== undefined) hidAuthorRef.current = !change.theirStories;
              }} />}
              {sheet === 'report' && (
                <div className="flex flex-col">
                  <p className="text-[15px] font-semibold mb-2">{t('stories.whyReport', { defaultValue: "What's wrong with this story?" })}</p>
                  {REPORT_REASONS.map(([key, label]) => (
                    <SheetButton key={key} onClick={() => report(key)}>{t(`stories.reasons.${key}`, { defaultValue: label })}</SheetButton>
                  ))}
                </div>
              )}
              {sheet === 'delete' && (
                <div className="flex flex-col">
                  <p className="text-[15px] font-semibold mb-1">{t('stories.deleteTitle', { defaultValue: 'Delete this story?' })}</p>
                  <p className="text-[13px] opacity-70 mb-3">{own
                    ? t('stories.deleteBody', { defaultValue: 'It goes from your day and your archive.' })
                    : t('modDelete.storyBody', { defaultValue: "This removes someone else's story for everyone." })}</p>
                  <SheetButton danger onClick={removeMoment}>{t('common.delete', { defaultValue: 'Delete' })}</SheetButton>
                  <SheetButton onClick={() => setSheet(null)}>{t('common.cancel', { defaultValue: 'Cancel' })}</SheetButton>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {docked && (
        <>
          {/* Desktop (concept 12-21): the people before and after peek at the
              sides, the way they sit in the row; tap one to jump to them. */}
          {([-2, -1, 1, 2] as const).map(step => {
            const e = entries[authorIdx + step];
            if (!e) return null;
            const first = e.items[startIndex(e)] ?? e.items[0];
            const kind = first?.activity?.kind ?? 'moment';
            const cover = first?.posterUrl || (first?.type === 'photo' ? first.mediaUrl : null);
            const face = first?.activity?.house ? first.activity.house.face : e.author.avatarImageUrl ? buildAvatarUrl(e.author.address, e.author.avatarImageUrl) : buildAvatarCdnFallbackUrl(e.author.address, undefined);
            const detail = first?.activity ? first.activity.detail : first ? (ageLabel(first.createdAt) === 'now' ? localAge(first.createdAt, i18n.language) : t('stories.agoLabel', { time: ageLabel(first.createdAt), defaultValue: '{{time}} ago' })) : null;
            return (
              <button
                key={first?.activity?.house ? first.id : e.author.address}
                type="button"
                data-sv-peek={step}
                data-kind={kind}
                data-seen={e.seen ? 'true' : undefined}
                onClick={() => { setAuthorIdx(authorIdx + step); setItemIdx(startIndex(e)); }}
                aria-label={nameOf(e.author)}
              >
                <PeekPicture show={first?.activity?.show} cover={cover} face={face ?? null} />
                <span data-sv-peek-words>
                  <CardTag kind={kind} />
                  <b dir="auto">{(first?.activity && peekTitle(first.activity)) || nameOf(e.author)}</b>
                  {detail && <small>{detail}</small>}
                </span>
              </button>
            );
          })}
          {authorIdx > 0 && (
            <button type="button" data-sv-peek-arrow="prev" data-st-dark-glass onClick={() => goAuthor(-1)} aria-label={t('common.previous', { defaultValue: 'Previous' })}><ChevronLeft className="w-5 h-5" /></button>
          )}
          {nextEntry && (
            <button type="button" data-sv-peek-arrow="next" data-st-dark-glass onClick={() => goAuthor(1)} aria-label={t('common.next', { defaultValue: 'Next' })}><ChevronRight className="w-5 h-5" /></button>
          )}
          <button type="button" data-sv-window-close onClick={close} aria-label={t('common.close', { defaultValue: 'Close' })}>
            <Close className="w-6 h-6" />
          </button>
        </>
      )}
      {authorIdx > 0 && !docked && (
        <div data-sv-nav style={{ left: 'calc(50% - min(92vh, 900px) * 9 / 32 - 64px)' }}>
          <button type="button" data-sv-round data-st-dark-glass onClick={() => goAuthor(-1)} aria-label={t('common.previous', { defaultValue: 'Previous' })}><ChevronLeft className="w-5 h-5" /></button>
        </div>
      )}
      {nextEntry && !docked && (
        <div data-sv-nav style={{ right: 'calc(50% - min(92vh, 900px) * 9 / 32 - 64px)' }}>
          <button type="button" data-sv-round data-st-dark-glass onClick={() => goAuthor(1)} aria-label={t('common.next', { defaultValue: 'Next' })}><ChevronRight className="w-5 h-5" /></button>
        </div>
      )}
    </div>
  );

  return createPortal(body, document.body);
}

/** The bar of the Story on screen. `fill` moves it. */
function StoryBar({ fill, at, of, onSeek }: { fill: React.MutableRefObject<((p: number) => void) | null>; at: number; of: number; onSeek: (fraction: number) => void }) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState(0);
  useLayoutEffect(() => {
    fill.current = setProgress;
    return () => { if (fill.current === setProgress) fill.current = null; };
  }, [fill]);
  const percent = `${Math.round(progress * 100)}%`;
  return (
    <>
      <i style={{ transform: `scaleX(${Math.min(1, progress)})` }} />
      <input type="range" min={0} max={1000} value={Math.round(progress * 1000)}
        aria-label={t('stories.seek', { defaultValue: 'Story progress' })}
        aria-valuetext={of > 1 ? `${t('stories.nOfM', { n: at, m: of, defaultValue: '{{n}} of {{m}}' })}, ${percent}` : percent}
        onChange={e => onSeek(e.currentTarget.valueAsNumber / 1000)} />
    </>
  );
}

const CTA_ICONS = {
  play: <Play aria-hidden fill="currentColor" />,
  mic: <Mic aria-hidden />,
  game: <Gamepad2 aria-hidden />,
  go: <ArrowRight aria-hidden />,
  share: <ShareIcon aria-hidden />,
  save: <DownloadIcon aria-hidden />,
};

function SheetButton({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-3 w-full text-left py-3 px-1 text-[15px] border-b border-[var(--st-line)] last:border-0 ${danger ? 'text-[rgb(255_92_100)] font-semibold' : ''}`}
    >
      {children}
    </button>
  );
}

function ViewersList({
  item, audience, viewsLabel, onOpen, onClose,
}: {
  item: StoryItem;
  audience: UseInfiniteQueryResult<InfiniteData<Awaited<ReturnType<typeof getStoryViewers>>>>;
  viewsLabel: string;
  onOpen: (address: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const rows = audience.data?.pages.flatMap(page => page.viewers) ?? [];
  const likes = audience.data?.pages[0]?.likeCount ?? item.likeCount ?? 0;

  return (
    <div>
      <div className="flex items-center gap-3 text-[14px] font-semibold">
        <span className="inline-flex items-center gap-1.5" aria-live="polite">
          <Eye className="size-4" aria-hidden />
          {viewsLabel}
        </span>
        <span className="inline-flex items-center gap-1.5"><Heart data-sv-heart className="size-4 fill-current" />{formatCount(likes)}</span>
        <Button type="button" variant="ghost" size="icon" className="ml-auto size-11 shrink-0 focus-visible:ring-white focus-visible:ring-offset-0" onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}>
          <Close className="size-[18px]" />
        </Button>
      </div>
      {audience.isPending ? (
        <div role="status" className="py-6 grid place-items-center">
          <Loader2 className="size-5 animate-spin opacity-70" aria-hidden />
          <span className="sr-only">{t('common.loading', { defaultValue: 'Loading' })}</span>
        </div>
      ) : !audience.data ? (
        <Button type="button" variant="ghost" onClick={() => void audience.refetch()} loading={audience.isFetching}>{t('common.tryAgain', { defaultValue: 'Try again' })}</Button>
      ) : rows.length === 0 && !audience.hasNextPage ? (
        <p className="py-4 text-[14px] opacity-70">{t('stories.noViewersYet', { defaultValue: 'No one has watched it yet.' })}</p>
      ) : (
        <div className="flex flex-col">
          {rows.map(v => {
            const face = v.avatarImageUrl ? buildAvatarUrl(v.address, v.avatarImageUrl) : buildAvatarCdnFallbackUrl(v.address, undefined);
            const name = personName(v);
            return (
              <Button key={v.address} type="button" variant="ghost" className="grid h-auto min-h-11 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] justify-items-start gap-3 px-2 py-2 text-start focus-visible:ring-inset focus-visible:ring-white focus-visible:ring-offset-0" onClick={() => onOpen(v.address)}>
                <Avatar className="size-9">
                  {face && <AvatarImage src={face} alt="" className="object-cover" />}
                  <AvatarFallback className="bg-white/15 text-[13px] text-white">{initialOf(name)}</AvatarFallback>
                </Avatar>
                <span className="w-full min-w-0 overflow-hidden">
                  <span className="block text-[14px] font-medium truncate">{name}</span>
                  {v.username && <span className="block text-[12px] opacity-60 truncate">@{v.username}</span>}
                </span>
                {v.liked && <Heart data-sv-heart className="size-4 fill-current" />}
              </Button>
            );
          })}
          {audience.hasNextPage && (
            <Button type="button" variant="ghost" className="mt-2" disabled={audience.isFetching} loading={audience.isFetchingNextPage} onClick={() => void audience.fetchNextPage({ cancelRefetch: false })}>
              {t('common.showMore', { defaultValue: 'Show more' })}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
