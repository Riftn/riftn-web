/**
 * Posts as Scroller tiles: a tall picture with its views and length on it, the
 * words and the person under it. Explore, search and saved posts share it.
 *
 * `lead` opens the wall with one wide picture and two beside it.
 */
import { memo, useMemo, type ReactNode } from 'react';
import { initialOf } from '@/lib/person-name';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Lock, Music } from 'lucide-react';
import Play from '@/components/ui/cut-icons/play';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cdnImage, deviceWidth } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { cacheImageForNavigation, cacheVideoForNavigation } from '@/lib/post-cache';
import { openPostMenu } from '@/lib/post-menu';
import { imagePostMenuTarget, videoMenuTarget } from '@/lib/post-menu-targets';
import { warmPostData } from '@/lib/post-warm';
import type { ImagePost, VideoItem } from '@/types/feed.types';

export type ScrollerTileItem = { type: 'video'; item: VideoItem } | { type: 'image'; item: ImagePost };

const words = (text?: string) => (text || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();

const Tile = memo(function Tile({ entry, lead, eager }: { entry: ScrollerTileItem; lead?: 'big' | 'small'; eager?: boolean }) {
  const { t } = useTranslation();
  const cache = useQueryClient();
  const video = entry.type === 'video' ? entry.item : null;
  const image = entry.type === 'image' ? entry.item : null;
  const { id, articleSlug, views, creatorUsername } = entry.item;
  const art = video ? video.thumbnail : image?.image;
  const caption = words(video ? video.title || video.description : image?.title || image?.description || image?.caption);
  const live = !!(video?.isLiveNow || video?.liveIsActive);
  const locked = video ? !!(video.isPPV || video.isLocked) && !video.isUnlocked && !video.isOwner : !!image?.isPPV;
  const face = (video ? video.channelAvatar : image?.avatar) || undefined;
  const name = video ? video.channel : image?.username;
  const open = () => {
    if (video) cacheVideoForNavigation(cache, video);
    else if (image) cacheImageForNavigation(cache, image);
    warmPostData(id);
  };
  const width = lead === 'big' ? 960 : lead === 'small' ? 480 : 300;
  return (
    <article data-scroller-tile={lead ?? ''}>
      <Link
        to={`/app/post/${articleSlug || id}`}
        state={{ fromFeed: true }}
        onClick={open}
        onContextMenu={event => {
          event.preventDefault();
          openPostMenu({ x: event.clientX, y: event.clientY }, video ? videoMenuTarget(video) : imagePostMenuTarget(image!));
        }}
        aria-label={caption || name}
        data-tile-art
      >
        {art
          ? <img src={cdnImage(art, { width: deviceWidth(width) })} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} data-locked={locked || undefined} />
          : video?.isAudio ? <Music aria-hidden /> : <p>{caption}</p>}
        {live && <b data-tile-live>{t('live.liveBadge', 'LIVE')}</b>}
        {locked && <span data-tile-lock><Lock aria-hidden /></span>}
        <span data-tile-views><Play aria-hidden />{formatCount(String(views || 0).split(' ')[0])}</span>
        {video && !live && video.duration && video.duration !== '0:00' ? <span data-tile-length>{video.duration}</span> : null}
      </Link>
      {caption && art ? <p data-tile-words>{caption}</p> : null}
      <Link to={creatorUsername ? `/${creatorUsername}` : `/app/post/${id}`} data-tile-by>
        <Avatar><AvatarImage src={face} alt="" className="object-cover" /><AvatarFallback>{initialOf(name || '')}</AvatarFallback></Avatar>
        <span>{name}</span>
      </Link>
    </article>
  );
});

export function ScrollerTiles({ items: all, lead, children }: { items: ScrollerTileItem[]; lead?: boolean; children?: ReactNode }) {
  // Pages of a moving list overlap: a post only stands on the wall once.
  const items = useMemo(() => [...new Map(all.map(entry => [entry.item.id, entry])).values()], [all]);
  const top = lead && items.length > 8 ? pickLead(items) : [];
  const rest = top.length ? items.filter(entry => !top.includes(entry)) : items;
  return (
    <>
      {top.length ? (
        <div data-scroller-lead>
          {top.map((entry, index) => <Tile key={entry.item.id} entry={entry} lead={index ? 'small' : 'big'} eager />)}
        </div>
      ) : null}
      <div data-scroller-tiles>
        {rest.map((entry, index) => <Tile key={entry.item.id} entry={entry} eager={index < 6} />)}
        {children}
      </div>
    </>
  );
}

/** Three wide pictures for the top. A tall one there loses most of its frame. */
function pickLead(items: ScrollerTileItem[]): ScrollerTileItem[] {
  const wide = items.slice(0, 24).filter(entry => entry.type === 'video' && entry.item.thumbnail && (entry.item.storedAspect ?? 0) > 1.2);
  return wide.length < 3 ? [] : wide.slice(0, 3);
}

/** The wall before its posts arrive, at the same size. */
export function ScrollerTilesLoading({ count = 12 }: { count?: number }) {
  return (
    <div data-scroller-tiles aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} data-scroller-tile="loading"><span data-tile-art /><i /><i /></div>
      ))}
    </div>
  );
}

/** Same posts, reordered so one creator's are at least `gap` apart where the page allows it. */
export function spreadCreators<T>(items: T[], creator: (item: T) => string | undefined, gap = 4): T[] {
  const left = [...items];
  const out: T[] = [];
  while (left.length) {
    const recent = out.slice(-gap).map(creator);
    const next = left.findIndex(item => !recent.includes(creator(item)));
    out.push(...left.splice(Math.max(next, 0), 1));
  }
  return out;
}
