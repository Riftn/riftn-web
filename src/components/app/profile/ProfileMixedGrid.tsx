/**
 * ProfileMixedGrid
 * ================
 * The All tab on a phone: every post type in one three-across grid instead of
 * a stack of full feed cards. Each type gets a tile that reads at a glance —
 * a video shows its length and views, a song is a square cover over its own
 * blur with a waveform, a text post becomes a poster of its own words, an
 * article shows its cover and title, a live stream wears a solid red LIVE
 * chip. Every tile carries its format's own icon (FormatMark) in the same
 * top-right spot.
 *
 * A tile opens the profile reel: this creator's posts one by one, full screen,
 * from the tapped one (lib/profile-reel). A repost opens full screen in its own creator's reel. Desktop keeps the feed cards — this is only mounted below `md`.
 *
 * @module components/app/profile/ProfileMixedGrid
 */

import { LiveDot } from '@/components/app/live/LiveDot';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentPropsWithRef, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { warmPostPage } from '@/lib/preload-post-page';
import { warmPostData } from '@/lib/post-warm';
import { cdnImage, deviceWidth } from '@/lib/media-url';
import { hintedImageRatio } from '@/lib/image-size-hints';
import { useTranslation } from 'react-i18next';
import { openProfileEvent } from '@/lib/profile-event';
import { useNavigate } from 'react-router-dom';
import { EllipsisVertical, Lock, Pin } from 'lucide-react';
import Play from '@/components/ui/cut-icons/play';
import Music from '@/components/ui/cut-icons/music';
import MessageSquare from '@/components/ui/cut-icons/messages';
import { PostLikeIcon } from '@/components/app/cards/PostLikeIcon';
import Repeat2 from '@/components/ui/cut-icons/repost';
import { MatureTileCover, useMatureCover } from '@/components/app/cards/MatureTileCover';
import { ProposalLinkEmbed } from '@/components/app/governance/ProposalLinkEmbed';
import type { ProfileContentItem } from '@/hooks/use-profile-page';
import type { TextPost, ImagePost, VideoItem } from '@/types/feed.types';
import { noteProfileFeedOpen, useProfileFeedContext } from '@/lib/profile-feed-origin';
import { openBrainrotFeed } from '@/lib/brainrot-feed';
import { PostBgLayer, postBgHostProps, usePostBgResolver } from './PostBackground';
import { postBgToken, postBgVariant, type PostBg } from '@/lib/post-backgrounds';
import { ArticleTileFace, useProfileArticleTile } from './ArticleTile';
import { articleReadMinutes } from '@/lib/article-tile';
import { GridCardFace } from './GridCardTile';
import { ArticleLook, PhotosLook, SongLook, WordsLook } from '@/components/app/looks/PostLook';
import { PostLooksContext, type PostLooks } from '@/components/app/looks/post-looks';
import { useAppTheme } from '@/contexts/ThemeContext';
import { usePoll } from '@/hooks/use-polls';
import { useTranslation as usePostTranslation } from '@/components/app/TranslatableText';
import { FormatMark } from './FormatMark';
import { mediaCardOf, textCardOf, wordsWithoutLinks } from '@/lib/grid-card';
import { openPostMenu, postTileMenuProps } from '@/lib/post-menu';
import { impressionRef } from '@/hooks/use-view-tracking';
import { gridMenuTarget, type GridEditor } from './profile-grid-menu';
import { videoMenuTarget } from '@/lib/post-menu-targets';
import './profile-mixed-grid.css';

import { formatCount } from '@/lib/format-count';
/** One cell's worth of content. Optimistic posts arrive in the same shape. */
export interface MixedGridEntry {
  key: string;
  type: 'post' | 'image' | 'video' | 'proposal';
  data: TextPost | ImagePost | VideoItem | { id: string; proposalId: string };
  isPinned?: boolean;
  isRepost?: boolean;
  isOptimistic?: boolean;
}

interface ProfileMixedGridProps {
  entries: MixedGridEntry[];
  editor?: GridEditor;
  /**
   * Own profile: each of the owner's posts carries a grip in its bottom right
   * corner. Hold the grip and slide the tile to a new place; `before` lists
   * the posts now ahead of it, nearest first. The tile's own tap and hold are as before.
   */
  onMove?: (movedId: string, beforeIds: string[]) => Promise<void>;
  /**
   * Videos tab: tall 9:16 tiles three across, views bottom-left, length
   * bottom-right and a ⋮ top-right that opens the post's menu.
   */
  tallVideos?: boolean;
}

/** The one key that changed place between two orders of the same keys. */
function movedKey(prev: string[], next: string[]): string | null {
  const i = prev.findIndex((key, index) => key !== next[index]);
  if (i < 0) return null;
  return next[i + 1] === prev[i] ? next[i] : prev[i];
}

/** A stream that is on air right now. */
function isLiveEntry(video: VideoItem): boolean {
  return !!(video.isLiveNow || video.liveIsActive);
}

function compact(n: number | undefined): string {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}

/**
 * A tile is a third of the screen (about 130 CSS px on a phone), but feed
 * pictures arrive sized for a full-width card (1080 px), so a profile pulled
 * ~1.8 MB of pictures for its first rows. Ask for the tile's own size instead,
 * with room for a wide picture cropped to the 3:4 tile.
 */
/** A tall tile is a third of the column wide: a sharp picture at that size. */
function tallImage(url: string | undefined): string | undefined {
  if (!url || typeof window === 'undefined') return url;
  return cdnImage(url, { width: deviceWidth(Math.ceil(Math.min(window.innerWidth, 720) / 3) * 1.3) });
}

function tileImage(url: string | undefined): string | undefined {
  if (!url || typeof window === 'undefined') return url;
  // An upright photo fills the tile at the tile's own width: half the file.
  const shape = hintedImageRatio(url);
  const room = shape ? Math.min(Math.max((shape * 4) / 3, 1), 1.4) : 1.4;
  // The grid is never wider than the profile column (~720px on desktop).
  return cdnImage(url, { width: deviceWidth(Math.ceil(Math.min(window.innerWidth, 720) / 3) * room) });
}

/** Strip markdown-ish noise so a poster tile shows words, not syntax. */
function plainText(text: string | undefined): string {
  return (text || '')
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/(www\.)?/g, '')
    .replace(/[#*_>`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}


const SMALL_LOOKS: PostLooks = { small: true };

function TextGridTile({ post, entry, bg, immersive, chip, grip, tileProps, onOpen }: {
  post: TextPost;
  entry: MixedGridEntry;
  bg: PostBg | null;
  immersive: boolean;
  chip: ReactNode;
  grip: ReactNode;
  tileProps: ComponentPropsWithRef<'div'>;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const previewRef = useRef<HTMLButtonElement>(null);
  const locked = !!post.isLocked && !post.isUnlocked && !post.isOwner;
  const card = locked ? null : textCardOf(post);
  const tokenId = Number(String(post.id).replace(/^[a-z]+-/, '')) || 0;
  const probePoll = !card && !locked && !entry.isOptimistic && tokenId > 0;
  const { data: poll, isPending: pollPending } = usePoll(probePoll ? tokenId : 0, probePoll);
  const displayCard = card ?? (poll ? { kind: 'poll' as const } : null);
  const original = post.content || post.title || '';
  const originalWords = plainText(card ? wordsWithoutLinks(original) : original);
  const hasPreview = (!card && !poll?.question) || card?.kind === 'quote' || card?.kind === 'sharedPost';
  const translatable = hasPreview && !!originalWords && !post.isLocked && !entry.isOptimistic &&
    (!post.visibility || post.visibility === 'public');
  const { isTranslated, translatedText } =
    usePostTranslation(translatable ? original : '', !probePoll || !pollPending, previewRef, true);
  const words = translatable && isTranslated
    ? plainText(card ? wordsWithoutLinks(translatedText) : translatedText) || originalWords
    : originalWords;
  // A backdrop the author picked is the tile's look.
  const looks = immersive && !locked && (!bg || !!displayCard);
  const poster = looks ? <><WordsLook words={words} /><FormatMark kind={displayCard?.kind ?? 'text'} />{chip}</> : (
    <>
      <FormatMark kind={displayCard?.kind ?? 'text'} />
      {chip ?? <span className="pmg-quote" aria-hidden>“</span>}
      <span className="pmg-words">{locked ? <><Lock className="pmg-inline-lock" />{t('profile.lockedPost', 'Locked post')}</> : words}</span>
      <span className="pmg-meta pmg-stats">
        <span><MessageSquare />{compact(post.stats?.comments)}</span>
        <span><PostLikeIcon />{compact(post.stats?.likes)}</span>
      </span>
    </>
  );

  return (
    <div {...tileProps} className="pmg-text-cell">
      <button ref={previewRef} type="button" data-tile="text" data-card={card?.kind}
        className="pmg-tile pmg-poster pmg-text" disabled={entry.isOptimistic} onClick={onOpen}
        aria-label={locked ? t('profile.lockedPost', 'Locked post') : words.slice(0, 80) || t('profile.tabs.posts', 'Post')}
        data-soft={card ? undefined : postBgVariant(post.id, 3)}
        {...(card || entry.isRepost ? {} : postBgHostProps(bg, post.id))}>
        {!card && !entry.isRepost && <PostBgLayer bg={bg} seed={post.id} />}
        {displayCard
          ? <PostLooksContext.Provider value={looks ? { small: true, avatar: post.author?.avatarSeed } : null}>
              <GridCardFace card={displayCard} tokenId={tokenId} quotedPost={post.quotedPost} words={words} chip={chip} fallback={poster} />
              {looks && <FormatMark kind={displayCard.kind} />}
            </PostLooksContext.Provider>
          : poster}
        {grip}
      </button>
    </div>
  );
}

export const ProfileMixedGrid = memo(function ProfileMixedGrid({ entries, onMove, editor, tallVideos = false }: ProfileMixedGridProps) {
  const { t } = useTranslation();
  const immersive = useAppTheme().theme === 'immersive';

  // Pinned tiles, reposts and posts still uploading have no place in the order.
  const movable = useCallback((entry: MixedGridEntry) => !!onMove && !entry.isPinned && !entry.isRepost && !entry.isOptimistic && entry.type !== 'proposal', [onMove]);
  const keys = useMemo(() => entries.map((entry) => entry.key), [entries]);
  // The dropped order, shown until the saved one comes back from the server.
  const [dropped, setDropped] = useState<string[] | null>(null);
  const shownKeys = useMemo(() => {
    if (!dropped) return keys;
    const known = new Set(keys);
    const placed = new Set(dropped);
    return [...dropped.filter((key) => known.has(key)), ...keys.filter((key) => !placed.has(key))];
  }, [dropped, keys]);
  const onCommit = useCallback((next: string[]) => {
    const key = movedKey(shownKeys, next);
    if (!key || !onMove) return;
    const byKey = new Map(entries.map((entry) => [entry.key, entry]));
    const before: string[] = [];
    for (let i = next.indexOf(key) - 1; i >= 0; i -= 1) {
      const entry = byKey.get(next[i]);
      if (entry && movable(entry)) before.push(entry.data.id);
    }
    const moved = byKey.get(key);
    if (!moved) return;
    setDropped(next);
    void onMove(moved.data.id, before).finally(() => setDropped(null));
  }, [shownKeys, entries, movable, onMove]);
  const reorder = useDragReorder({ ids: shownKeys, onCommit, disabled: !onMove || !!dropped, handle: true, holdMs: 160, liftScale: 1.05 });
  const shown = useMemo(() => {
    const byKey = new Map(entries.map((entry) => [entry.key, entry]));
    return reorder.order.map((key) => byKey.get(key)).filter((entry): entry is MixedGridEntry => !!entry);
  }, [entries, reorder.order]);
  /** Spread on a tile so it can slide; `grip` goes inside the ones that move. */
  const tileProps = (entry: MixedGridEntry) => {
    // Right-click (and on a phone, a hold on someone else's tile) opens the
    // post's menu. The owner's tiles keep their hold for the background
    // picker and the grip.
    const menu: Partial<ReturnType<typeof postTileMenuProps>> = entry.type === 'proposal' || entry.isOptimistic ? {} : postTileMenuProps(() => gridMenuTarget(entry, editor), { touch: !onMove });
    // Someone else's profile: each tile on screen is an impression of that
    // post (Post Info > Reach). The owner's own grid isn't counted.
    if (!onMove) {
      const tokenId = entry.type === 'proposal' || entry.isOptimistic ? 0 : Number(String(entry.data.id).replace(/^[a-z]+-/, '')) || 0;
      return tokenId > 0 ? { ...menu, ref: impressionRef(tokenId) } : menu;
    }
    const item = reorder.itemProps(entry.key);
    return {
      ...menu,
      ...item,
      onContextMenu: (event: ReactMouseEvent) => { item.onContextMenu(event); menu.onContextMenu?.(event); },
      'data-grip': movable(entry) ? '' : undefined,
    };
  };
  const grip = (entry: MixedGridEntry) => (movable(entry) ? (
    <span className="pmg-grip" role="button" aria-label={t('profile.arrange.drag', 'Drag to move')} title={t('profile.arrange.drag', 'Drag to move')} {...reorder.handleProps(entry.key)}>
      <span className="pmg-grip-chip" aria-hidden><i /><i /><i /><i /><i /><i /></span>
    </span>
  ) : null);

  const bgFor = usePostBgResolver();
  const articleLook = useProfileArticleTile();
  const matureCover = useMatureCover();
  const navigate = useNavigate();
  // Every tile opens a post. Fetch the post page's code while the reader is
  // still browsing, so a tap shows the post at once instead of a blank page
  // with a spinner while it downloads.
  useEffect(() => {
    const idle = window.requestIdleCallback;
    if (idle) {
      const id = idle(() => warmPostPage(), { timeout: 3000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmPostPage, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const profileFeed = useProfileFeedContext();
  /**
   * A post of this profile's own list opens the reel: their posts one by one,
   * full screen, from this one (lib/profile-reel). A repost opens in its own
   * creator's reel.
   */
  const openReel = (entry: MixedGridEntry, id: string): boolean => {
    if (entry.isOptimistic || !profileFeed) return false;
    if ((entry.type === 'image' || entry.type === 'post') &&
        openProfileEvent(entry.data as ImagePost | TextPost, navigate)) return true;
    if (!profileFeed.current) return false;
    // The reel only shows a song's title. Its player lives on the post page.
    if (entry.type === 'video' && (entry.data as VideoItem).isAudio) return false;
    // A stream on air right now has no slide in the reel (it would read as a
    // plain "is live" text card), so it opens its post page and the player.
    if (entry.type === 'video' && isLiveEntry(entry.data as VideoItem)) return false;
    // A past live whose replay is not saved yet has nothing to play either.
    if (entry.type === 'video' && (entry.data as VideoItem).isLivePost && !(entry.data as VideoItem).videoUrl) return false;
    // A pinned post that is not also in the loaded list is usually an old one:
    // the reel would have to page back through the whole history to find it.
    if (entry.isPinned && !entries.some((other) => !other.isPinned && !other.isRepost && other.data.id === entry.data.id)) return false;
    // A repost is somebody else's post: it opens full screen too, and goes on
    // through its own creator's posts rather than this profile's.
    if (entry.isRepost) {
      const author = (entry.data as { creatorId?: string }).creatorId;
      if (!author) return false;
      noteProfileFeedOpen({ current: { tab: 'home', query: { userId: author } } }, id);
      openBrainrotFeed(id, undefined, {});
      return true;
    }
    noteProfileFeedOpen(profileFeed, id);
    openBrainrotFeed(id, undefined, { bgId: postBgToken(bgFor(id)) });
    return true;
  };
  const openPost = (id: string, slug?: string, entry?: MixedGridEntry) => {
    if (entry && openReel(entry, id)) return;
    noteProfileFeedOpen(profileFeed, id);
    warmPostData(id);
    navigate(`/app/post/${slug || id}`, { state: { fromFeed: true } });
  };

  return (
    <>
      <div data-profile-mixed-grid data-tall-videos={tallVideos ? '' : undefined} className="pmg-grid">
        {shown.map((entry, index) => {
          const pinChip = entry.isPinned ? (
            <span className="pmg-chip pmg-chip--pin"><Pin className="pmg-chip-icon" />{t('profile.pinnedShort', 'Pinned')}</span>
          ) : entry.isRepost ? (
            <span className="pmg-chip pmg-chip--soft"><Repeat2 className="pmg-chip-icon" />{t('profile.repostedShort', 'Repost')}</span>
          ) : null;
          const eager = index < 6;

          if (entry.type === 'proposal') {
            const p = entry.data as { id: string; proposalId: string };
            return (
              <div key={entry.key} className="pmg-wide">
                <ProposalLinkEmbed proposalId={p.proposalId} />
              </div>
            );
          }

          // A post marked mature wears a cover here as it does in the feed. The
          // owner arranging their own posts sees them as they are.
          if (!onMove && matureCover((entry.data as { contentRating?: string }).contentRating)) {
            const post = entry.data as { id: string; articleSlug?: string; image?: string; thumbnail?: string; articleImageUrl?: string; duration?: string };
            const live = entry.type === 'video' && isLiveEntry(entry.data as VideoItem);
            const tile = (
              <button
                key={entry.key}
                {...tileProps(entry)}
                type="button"
                data-tile="mature"
                className={tallVideos ? 'pmg-tile pmg-tall' : 'pmg-tile'}
                disabled={entry.isOptimistic}
                onClick={() => openPost(post.id, post.articleSlug, entry)}
                aria-label={t('copy.9b8b53102e77', { defaultValue: 'Mature content' })}
              >
                <MatureTileCover preview={post.image || post.thumbnail || post.articleImageUrl} />
                {live ? <span data-on-media className="pmg-chip pmg-chip--live"><LiveDot className="size-[0.5em]" />{t('live.liveBadge', 'LIVE')}</span> : pinChip}
              </button>
            );
            return tallVideos ? <div key={entry.key} className="pmg-tall-cell">{tile}</div> : tile;
          }

          if (entry.type === 'image') {
            const post = entry.data as ImagePost;
            const images = post.imageUrls?.length ? post.imageUrls : [post.image];
            const multi = images.length > 1;
            const mediaKind = mediaCardOf(post);
            return (
              <button
                key={entry.key}
                {...tileProps(entry)}
                type="button"
                data-tile="photo"
                className="pmg-tile"
                disabled={entry.isOptimistic}
                onClick={() => openPost(post.id, post.articleSlug, entry)}
                aria-label={post.caption || post.title || t('profile.tabs.images', 'Image')}
              >
                {immersive && multi && !post.isPPV
                  ? <PostLooksContext.Provider value={SMALL_LOOKS}><PhotosLook images={images} eager={eager} /></PostLooksContext.Provider>
                  : <img src={tileImage(post.image)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" className={post.isPPV ? 'pmg-img pmg-img--locked' : 'pmg-img'} />}
                <span className="pmg-shade" />
                <FormatMark kind={mediaKind ?? (multi ? 'photos' : 'photo')} />
                {post.isPPV && <span className="pmg-lock"><Lock /></span>}
                {pinChip}
                {grip(entry)}
              </button>
            );
          }

          if (entry.type === 'video') {
            const video = entry.data as VideoItem;
            const isLive = isLiveEntry(video);
            const locked = !!(video.isPPV || video.isLocked) && !video.isUnlocked && !video.isOwner;
            const mediaKind = mediaCardOf(video);

            if (video.isAudio) {
              // A song is drawn as a record: its cover art, or the poster's
              // own photo for the many songs posted without one, is the label,
              // over a blurred copy of the same picture.
              const avatar = video.channelAvatar && video.channelAvatar !== 'user' ? video.channelAvatar : '';
              const art = video.thumbnail || avatar;
              const facts = [
                video.listens ? t('profile.gridCard.listens', { count: video.listens, value: formatCount(video.listens), defaultValue: '{{value}} listens' }) : '',
                video.duration && video.duration !== '0:00' ? video.duration : '',
              ].filter(Boolean).join(' · ');
              if (immersive) {
                return (
                  <button key={entry.key} {...tileProps(entry)} type="button" data-tile="audio" className="pmg-tile" disabled={entry.isOptimistic} onClick={() => openPost(video.id, video.articleSlug, entry)} aria-label={video.title}>
                    <PostLooksContext.Provider value={SMALL_LOOKS}><SongLook id={video.id} title={video.title} cover={art} /></PostLooksContext.Provider>
                    <FormatMark kind="audio" />
                    {pinChip}
                    {grip(entry)}
                  </button>
                );
              }
              return (
                <button key={entry.key} {...tileProps(entry)} type="button" data-tile="audio" className="pmg-tile pmg-audio" disabled={entry.isOptimistic} onClick={() => openPost(video.id, video.articleSlug, entry)} aria-label={video.title}>
                  {art ? <span className="pmg-audio-blur" style={{ backgroundImage: `url(${art})` }} /> : <span className="pmg-audio-blur pmg-audio-blur--empty" />}
                  <span className="pmg-vinyl" aria-hidden>
                    <span className="pmg-vinyl-label" style={art ? { backgroundImage: `url(${art})` } : undefined}>{!art && <Music />}</span>
                  </span>
                  <FormatMark kind="audio" />
                  {facts && <span className="pmg-audio-facts">{facts}</span>}
                  <span className="pmg-audio-title">{video.title}</span>
                  {pinChip}
                  {grip(entry)}
                </button>
              );
            }

            if (tallVideos) {
              const hasDuration = !!video.duration && video.duration !== '0:00';
              return (
                <div key={entry.key} className="pmg-tall-cell">
                  <button {...tileProps(entry)} type="button" data-tile={isLive ? 'live' : 'video'} className={isLive ? 'pmg-tile pmg-tall pmg-live' : 'pmg-tile pmg-tall'} disabled={entry.isOptimistic} onClick={() => openPost(video.id, video.articleSlug, entry)} aria-label={video.title}>
                    {video.thumbnail ? <img src={tallImage(video.thumbnail)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" className={locked ? 'pmg-img pmg-img--locked' : 'pmg-img'} /> : <span className="pmg-img pmg-img--empty" />}
                    <span className="pmg-shade" />
                    {isLive && <span data-on-media className="pmg-chip pmg-chip--live"><LiveDot className="size-[0.5em]" />{t('live.liveBadge', 'LIVE')}</span>}
                    <span className="pmg-tall-foot">
                      <span className="pmg-tall-views"><Play className="pmg-tall-play" />{formatCount(video.views || 0)}</span>
                      {!isLive && hasDuration && <span className="pmg-tall-dur">{video.duration}</span>}
                    </span>
                    {locked && <span className="pmg-lock"><Lock /></span>}
                    {!isLive && pinChip}
                  </button>
                  {!entry.isOptimistic && (
                    <button
                      type="button"
                      className="pmg-tall-menu"
                      aria-label={t('profile.videoOptions', 'Video options')}
                      aria-haspopup="menu"
                      onClick={(event) => {
                        event.stopPropagation();
                        const box = event.currentTarget.getBoundingClientRect();
                        openPostMenu({ x: box.right, y: box.bottom }, videoMenuTarget(video));
                      }}
                    >
                      <EllipsisVertical aria-hidden />
                    </button>
                  )}
                </div>
              );
            }

            return (
              <button key={entry.key} {...tileProps(entry)} type="button" data-tile={isLive ? 'live' : 'video'} className={isLive ? 'pmg-tile pmg-live' : 'pmg-tile'} disabled={entry.isOptimistic} onClick={() => openPost(video.id, video.articleSlug, entry)} aria-label={video.title}>
                {video.thumbnail ? <img src={tileImage(video.thumbnail)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" className={locked ? 'pmg-img pmg-img--locked' : 'pmg-img'} /> : <span className="pmg-img pmg-img--empty" />}
                <span className="pmg-shade" />
                {isLive ? (
                  <span data-on-media className="pmg-chip pmg-chip--live"><LiveDot className="size-[0.5em]" />{t('live.liveBadge', 'LIVE')}</span>
                ) : (
                  <>
                    <FormatMark kind={mediaKind ?? (video.isLivePost ? 'replay' : 'video')} />
                    {!!video.duration && video.duration !== '0:00' && <span className="pmg-dur">{video.duration}</span>}
                  </>
                )}
                {!!video.views && video.views !== '0' && <span className="pmg-views">{formatCount(video.views)}</span>}
                {locked && <span className="pmg-lock"><Lock /></span>}
                {!isLive && pinChip}
                {grip(entry)}
              </button>
            );
          }

          const post = entry.data as TextPost;
          const isArticle = !!post.articleBody;
          const openThis = () => {
            if (openReel(entry, post.id)) return;
            noteProfileFeedOpen(profileFeed, post.id);
            warmPostData(post.id);
            navigate(post.articleSlug ? `/app/post/${post.articleSlug}` : post.newPostId ? `/newpost/${post.newPostId}` : `/app/post/${post.id}`, { state: { fromFeed: true } });
          };

          if (isArticle) {
            const title = plainText(post.title || post.content);
            return (
              <button
                key={entry.key}
                {...tileProps(entry)}
                type="button"
                data-tile="article"
                data-article-tile={articleLook}
                className={articleLook === 'dropcap' ? 'pmg-tile pmg-adrop' : 'pmg-tile'}
                disabled={entry.isOptimistic}
                onClick={openThis}
                aria-label={title}
              >
                {immersive && articleLook !== 'dropcap' ? <PostLooksContext.Provider value={SMALL_LOOKS}>
                  <ArticleLook title={title} cover={post.articleImageUrl} minutes={articleReadMinutes(post.articleBody)} eager={eager} />
                </PostLooksContext.Provider> : <ArticleTileFace
                  look={articleLook}
                  cover={post.articleImageUrl ? tileImage(post.articleImageUrl) : undefined}
                  title={title}
                  minutes={articleReadMinutes(post.articleBody)}
                  views={post.views && post.views !== '0' ? post.views : undefined}
                  eager={eager}
                />}
                <FormatMark kind="article" />
                {pinChip}
                {grip(entry)}
              </button>
            );
          }

          return (
            <TextGridTile key={entry.key} entry={entry} post={post} immersive={immersive} bg={bgFor(post.id)} chip={pinChip}
              grip={grip(entry)} tileProps={tileProps(entry)} onOpen={openThis} />
          );
        })}
      </div>
    </>
  );
});
