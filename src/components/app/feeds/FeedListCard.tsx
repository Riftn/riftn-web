/**
 * Feed list card
 * ==============
 * The "List" look of Home and Videos (lib/feed-view-mode): one big 16:9
 * thumbnail, then the creator's picture beside the title and one quiet line
 * of channel, views and age. Tapping the picture or the title opens the post;
 * the ⋮ opens the same post menu a profile tile has.
 *
 * Videos show their length (or LIVE), photos their first picture, a song its
 * cover, an article its cover, and a text post becomes a poster of its own
 * words, so every post type reads in one list.
 */

import { memo, useMemo, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { LiveDot } from '@/components/app/live/LiveDot';
import { initialOf } from '@/lib/person-name';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { EllipsisVertical, Lock } from 'lucide-react';
import Music from '@/components/ui/cut-icons/music';
import ImagesIcon from '@/components/ui/cut-icons/images';
import { NameBadge } from '@/components/app/NameBadge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cdnImage, deviceWidth } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { formatTimeAgo, parseFormattedCount } from '@/lib/feed-utils';
import { profilePath } from '@/lib/profile-path';
import { warmPostPage } from '@/lib/preload-post-page';
import { warmPostData } from '@/lib/post-warm';
import { openPostMenu, postTileMenuProps, type PostMenuTarget } from '@/lib/post-menu';
import { imagePostMenuTarget, textPostMenuTarget, videoMenuTarget } from '@/lib/post-menu-targets';
import type { ImagePost, TextPost, VideoItem } from '@/types/feed.types';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { isHoldGated, isSubscriberGated } from '@/lib/content-gate';
import { KeywordFilterGate } from '../cards/KeywordFilterGate';
import { useMatureGate } from '../cards/MatureContentGate';
import { GridCardFace } from '@/components/app/profile/GridCardTile';
import { ArticleLook, LiveChatLines, PhotosLook, SongLook, TallLook, WordsLook } from '@/components/app/looks/PostLook';
import { PostLooksContext, type PostLooks } from '@/components/app/looks/post-looks';
import { articleReadMinutes } from '@/lib/article-tile';
import { stripSoundtrackTag } from '@/lib/soundtrack';
import { textCardOf, wordsWithoutLinks } from '@/lib/grid-card';
import { usePoll } from '@/hooks/use-polls';
import './feed-view.css';

export type FeedListEntry =
  | { type: 'video'; data: VideoItem }
  | { type: 'image'; data: ImagePost }
  | { type: 'post'; data: TextPost };

interface Face {
  id: string;
  href: string;
  cover?: string;
  poster?: string;
  title: string;
  channel: string;
  handle?: string;
  avatar?: string;
  badgeBalance?: number;
  wallet?: string;
  views: number;
  age: string;
  duration?: string;
  live?: boolean;
  audio?: boolean;
  photos?: number;
  locked?: boolean;
  menu: () => PostMenuTarget | null;
}

/** Strip markdown-ish noise so a poster shows words, not syntax. */
function plainText(text: string | undefined): string {
  return stripSoundtrackTag(text || '')
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/(www\.)?/g, '')
    .replace(/[#*_>`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function postHref(p: { id: string; articleSlug?: string; status?: string; newPostId?: number }): string {
  if (p.articleSlug) return `/app/post/${p.articleSlug}`;
  if (p.status === 'signed' && p.newPostId) return `/newpost/${p.newPostId}`;
  return `/app/post/${p.id}`;
}

function coverUrl(url: string | undefined): string | undefined {
  if (!url || typeof window === 'undefined') return url;
  // The list is never wider than the feed column.
  return cdnImage(url, { width: deviceWidth(Math.min(window.innerWidth, 720)) });
}

function faceOf(entry: FeedListEntry, fallbackTitle: string): Face {
  if (entry.type === 'video') {
    const v = entry.data;
    const live = !!(v.isLiveNow || v.liveIsActive);
    return {
      id: v.id,
      href: postHref(v),
      cover: v.thumbnail,
      title: plainText(v.title) || plainText(v.description) || fallbackTitle,
      channel: v.channel,
      handle: v.creatorUsername,
      avatar: v.channelAvatar,
      badgeBalance: v.creatorBadgeBalance,
      wallet: v.creatorId,
      views: parseFormattedCount(v.views),
      age: v.createdAt ? formatTimeAgo(v.createdAt) : v.uploadedAgo,
      duration: live || !v.durationSeconds ? undefined : v.duration,
      live,
      audio: !!v.isAudio,
      locked: !!(v.isPPV || v.isLocked) && !v.isUnlocked && !v.isOwner,
      menu: () => videoMenuTarget(v),
    };
  }
  if (entry.type === 'image') {
    const p = entry.data;
    const photos = p.imageUrls?.length || 1;
    return {
      id: p.id,
      href: postHref(p),
      cover: p.image,
      title: plainText(p.title) || plainText(p.description || p.caption) || fallbackTitle,
      channel: p.username,
      handle: p.creatorUsername,
      avatar: p.avatar,
      badgeBalance: p.creatorBadgeBalance,
      wallet: p.creatorId,
      views: parseFormattedCount(p.views),
      age: p.createdAt ? formatTimeAgo(p.createdAt) : p.timeAgo,
      photos: photos > 1 ? photos : undefined,
      locked: !!p.isPPV && !p.isUnlocked && !p.isOwner,
      menu: () => imagePostMenuTarget(p),
    };
  }
  const p = entry.data;
  const words = plainText(p.content) || plainText(p.articleBody);
  return {
    id: p.id,
    href: postHref(p),
    cover: p.articleImageUrl,
    poster: p.articleImageUrl ? undefined : words || plainText(p.title),
    title: plainText(p.title) || words || fallbackTitle,
    channel: p.author?.name,
    handle: p.author?.handle,
    avatar: p.author?.avatarSeed,
    badgeBalance: p.author?.badgeBalance,
    wallet: p.author?.id,
    views: parseFormattedCount(p.views),
    age: formatTimeAgo(p.createdAt),
    menu: () => textPostMenuTarget(p),
  };
}

/**
 * How this post fills its tile in Immersive, and whether the tile already says
 * the post's words (then they are not repeated under it). Null = its picture.
 */
function useTileLook(entry: FeedListEntry, face: Face, on: boolean, eager: boolean): { look: ReactNode; said: boolean; title?: string } | null {
  const post = on && entry.type === 'post' ? entry.data : null;
  const card = post && !post.articleBody ? textCardOf(post) : null;
  const tokenId = Number(String(face.id).replace(/^[a-z]+-/, '')) || 0;
  const mayPoll = !!post && !card && !post.articleBody && tokenId > 0;
  const { data: poll } = usePoll(mayPoll ? tokenId : 0, mayPoll);
  if (!on) return null;
  if (entry.type === 'image') {
    const photos = entry.data.imageUrls ?? [];
    return photos.length > 1 ? { look: <PhotosLook images={photos} eager={eager} />, said: false } : null;
  }
  if (entry.type === 'video') {
    const video = entry.data;
    if (video.isAudio) return { look: <SongLook id={face.id} title={face.title} cover={face.cover || face.avatar} />, said: true };
    if ((video.isShort || (video.storedAspect ?? 1) < 1) && !face.live) return { look: <TallLook cover={face.cover} eager={eager} />, said: false };
    return null;
  }
  if (!post) return null;
  if (post.articleBody) {
    return { look: <ArticleLook title={face.title} cover={post.articleImageUrl} minutes={articleReadMinutes(post.articleBody)} eager={eager} />, said: true };
  }
  const own = post.content || post.title || '';
  const words = plainText(card ? wordsWithoutLinks(own) : own);
  const shown = card ?? (poll ? { kind: 'poll' as const } : null);
  const plain = <WordsLook words={words || face.title} />;
  if (!shown) return { look: plain, said: true };
  return {
    look: <GridCardFace card={shown} tokenId={tokenId} quotedPost={post.quotedPost} words={words} fallback={plain} />,
    // A link's or an event's own words are not on its picture.
    title: words,
    said: !words || shown.kind === 'poll' || shown.kind === 'quote' || shown.kind === 'sharedPost',
  };
}

interface ListProps { entry: FeedListEntry; eager?: boolean }

export const FeedListCard = memo(function FeedListCard(props: ListProps) {
  const immersive = useImmersiveDesktop();
  return immersive ? <ImmersiveListCard {...props} /> : <ListCard {...props} />;
});

function ImmersiveListCard({ entry, eager }: ListProps) {
  const mature = useMatureGate(entry.data.contentRating);
  const data = entry.data;
  const body = entry.type === 'post' ? [entry.data.content, entry.data.articleBody]
    : entry.type === 'image' ? [entry.data.description, entry.data.caption] : [entry.data.description];
  return (
    <KeywordFilterGate authorId={entry.type === 'post' ? entry.data.author?.id : entry.data.creatorId}
      texts={[data.title, ...body, data.spoilerText, ...(data.mediaDescriptions ?? [])]}>
      <ListCard entry={entry} eager={eager} immersive mature={mature.isGated} />
    </KeywordFilterGate>
  );
}

function ListCard({ entry, eager = false, immersive, mature }: ListProps & { immersive?: boolean; mature?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const face = faceOf(entry, t('feedView.untitled', 'Post'));
  const data = entry.data;
  const locked = face.locked || (!data.isOwner && !data.isUnlocked &&
    (isHoldGated(data.isLocked, data.lockedPrice) || isSubscriberGated(data.subscriberPlans, false)));
  if (immersive && (mature || data.spoilerText?.trim() || locked)) {
    // A thumbnail must not reveal a protected caption, even through alt text.
    face.cover = undefined;
    face.locked = locked;
    face.poster = mature ? t('copy.9b8b53102e77', 'Mature content')
      : data.spoilerText?.trim() || t('copy.e8315b2fde86', 'Locked content');
    face.title = face.poster;
  }
  const avatar = face.avatar || undefined;
  const tile = useTileLook(entry, face, !!immersive && !mature && !data.spoilerText?.trim() && !locked, eager);
  const looks = useMemo<PostLooks | null>(() => (immersive ? { avatar } : null), [immersive, avatar]);
  const streamId = immersive && face.live && entry.type === 'video' ? entry.data.liveStreamId : undefined;

  const open = () => {
    warmPostData(face.id);
    navigate(face.href, { state: { fromFeed: true, ...(face.live && { liveRoom: true }) } });
  };
  const openProfile = (event: ReactMouseEvent) => {
    event.stopPropagation();
    if (face.handle) navigate(profilePath(face.handle));
  };
  const openMenu = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const target = face.menu();
    if (!target) return;
    const box = event.currentTarget.getBoundingClientRect();
    openPostMenu({ x: box.right, y: box.bottom }, target);
  };

  const meta = [
    immersive ? face.handle && `@${face.handle}` : face.channel,
    face.views > 0 ? t('feedView.views', '{{views}} views', { views: formatCount(face.views) }) : null,
    face.age,
  ].filter(Boolean).join(' · ');

  return (
    <article data-feed-list-card data-feed-list-kind={entry.type} className="fvl-card" {...postTileMenuProps(face.menu)}>
      <button
        type="button"
        className="fvl-thumb"
        onClick={open}
        onPointerEnter={warmPostPage}
        onFocus={warmPostPage}
        aria-label={face.title}
      >
        {tile ? (
          <PostLooksContext.Provider value={looks}>{tile.look}</PostLooksContext.Provider>
        ) : face.cover ? (
          <img
            src={coverUrl(face.cover)}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className={face.locked ? 'fvl-img fvl-img--locked' : 'fvl-img'}
          />
        ) : face.poster ? (
          <span className="fvl-poster"><span className="fvl-poster-text">{face.poster}</span></span>
        ) : (
          <span className="fvl-img fvl-img--empty" />
        )}
        {streamId && !locked && !mature && <><span className="look-fade" /><LiveChatLines streamId={streamId} lines={2} /></>}
        <span data-on-media className="fvl-chips">
          {face.locked && <span className="fvl-chip"><Lock className="fvl-chip-icon" strokeWidth={2.2} /></span>}
          {face.live ? (
            <span className="fvl-chip fvl-chip--live"><LiveDot className="size-[0.5em]" />{t('feedView.live', 'LIVE')}</span>
          ) : face.audio && (!tile || face.duration) ? (
            <span className="fvl-chip">{!tile && <Music className="fvl-chip-icon" />}{face.duration}</span>
          ) : face.photos && !tile ? (
            <span className="fvl-chip"><ImagesIcon className="fvl-chip-icon" />{formatCount(face.photos)}</span>
          ) : face.duration ? (
            <span className="fvl-chip">{face.duration}</span>
          ) : null}
        </span>
      </button>
      <div className="fvl-body">
        <button type="button" className="fvl-avatar" onClick={openProfile} aria-label={face.channel} tabIndex={face.handle ? 0 : -1}>
          <Avatar className="h-9 w-9">
            {avatar && <AvatarImage src={avatar} alt="" />}
            <AvatarFallback className="text-xs">{initialOf(face.channel || '?')}</AvatarFallback>
          </Avatar>
        </button>
        {immersive ? (
          <div className="fvl-words">
            {!tile?.said && <Link to={face.href} state={{ fromFeed: true, ...(face.live && { liveRoom: true }) }} onClick={() => warmPostData(face.id)} className="fvl-title">{tile?.title || face.title}</Link>}
            <span className="fvl-byline">
              {face.handle
                ? <Link className="fvl-channel" to={profilePath(face.handle)}>{face.channel}</Link>
                : <span className="fvl-channel">{face.channel}</span>}
              <span className="fvl-badge">
                <NameBadge address={face.wallet} badgeBalance={face.badgeBalance} username={face.handle || face.channel} />
              </span>
            </span>
            <span className="fvl-meta">{meta}</span>
          </div>
        ) : <button type="button" className="fvl-words" onClick={open}>
          <span className="fvl-title">{face.title}</span>
          <span className="fvl-meta">{meta}</span>
        </button>}
        <button type="button" className="fvl-more" onClick={openMenu} aria-label={t('feedView.more', 'More options')}>
          <EllipsisVertical className="h-[18px] w-[18px]" />
        </button>
      </div>
    </article>
  );
}
