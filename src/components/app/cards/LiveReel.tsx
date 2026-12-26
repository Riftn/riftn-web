/**
 * Live Reel
 * =========
 * Livestreams and replays as a horizontal strip of full-picture tiles, built
 * exactly like the Shorts reel: same tile size, corners, shading, creator row
 * on top, views and likes at the bottom. The only addition is the LIVE (or
 * Replay) badge, so a stream on air still reads as live at a glance.
 */

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Eye from '@/components/ui/cut-icons/visibility';
import Play from '@/components/ui/cut-icons/play';
import { SwipeableCarousel } from '@/components/app/SwipeableCarousel';
import { BadgedName } from '@/components/app/BadgedName';
import { LiveDot } from '@/components/app/live/LiveDot';
import { ShortAvatar } from './ShortsReel';
import { PostLikeIcon } from './PostLikeIcon';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { cdnImage, deviceWidth, isMdUp } from '@/lib/media-url';
import type { LiveStream } from '@/types/feed.types';

function tilePosterWidth(): number {
  return deviceWidth(isMdUp() ? 180 : 120);
}

/** LIVE or Replay, the same small chip on every stream tile. */
export function LiveTileBadge({ isLive, className }: { isLive: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <span data-on-media className={cn('inline-flex items-center gap-1 rounded-[5px] bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide text-white', className)}>
      {isLive ? <LiveDot /> : <Play className="w-2.5 h-2.5" />}
      {isLive ? t('copy.35e0d0360a0a', { defaultValue: 'LIVE' }) : t('stageCover.replay', { defaultValue: 'Replay' })}
    </span>
  );
}

/** Views and likes, as every Shorts tile shows them. */
export function LiveTileStats({ stream, className }: { stream: LiveStream; className?: string }) {
  // On air, the number beside LIVE is who is in the room now; a replay shows the post's own views.
  const audience = (stream.isLive && stream.watching) || (stream.postViews != null ? formatCount(stream.postViews) : stream.viewers || '0');
  const likes = stream.postLikes ?? (stream.likeCount || null);
  return (
    <span data-live-tile-stats className={cn('flex items-center text-xs font-medium text-white', className)}>
      <span className="inline-flex items-center gap-1"><Eye className="w-3 h-3" />{audience}</span>
      {likes != null && <span className="inline-flex items-center gap-1"><PostLikeIcon className="w-3 h-3" />{formatCount(likes)}</span>}
    </span>
  );
}

export function LiveReelTile({ stream, onOpen }: { stream: LiveStream; onOpen: (stream: LiveStream) => void }) {
  const name = stream.streamer || stream.creatorUsername || '';
  return (
    <button
      type="button"
      data-live-reel-tile
      onClick={() => onOpen(stream)}
      aria-label={stream.title || name}
      className="flex-shrink-0 w-[120px] md:w-[180px] cursor-pointer group text-left"
    >
      <div data-media-scrim className="relative aspect-[9/16] rounded-xl overflow-hidden" style={{ backgroundColor: '#111114' }}>
        {stream.thumbnail && (
          <img
            src={cdnImage(stream.thumbnail, { width: tilePosterWidth() })}
            alt=""
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/60" />
        <div className="absolute top-2 left-2 right-2 flex items-center gap-1 text-[10px] md:text-xs text-white [text-shadow:0_4px_3px_rgb(0_0_0/0.07),0_2px_2px_rgb(0_0_0/0.06)]">
          <ShortAvatar avatar={stream.avatar} username={name} />
          <BadgedName
            address={stream.creatorId}
            lookupId={stream.creatorUsername || stream.creatorId || name}
            username={stream.creatorUsername || name}
            className="font-semibold truncate"
          >
            {name}
          </BadgedName>
        </div>
        <div className="absolute bottom-2 left-2 right-2">
          <LiveTileBadge isLive={stream.isLive} />
          <LiveTileStats stream={stream} className="mt-1.5 justify-between" />
        </div>
      </div>
    </button>
  );
}

export function LiveReel({ streams }: { streams: LiveStream[] }) {
  const navigate = useNavigate();
  const open = (stream: LiveStream) => navigate(`/app/post/${stream.id}`, { state: { fromFeed: true, liveRoom: true } });
  return (
    <div data-live-carousel>
      <SwipeableCarousel className="flex gap-3 overflow-x-auto scrollbar-hide pb-1">
        {streams.map(stream => <LiveReelTile key={stream.id} stream={stream} onOpen={open} />)}
      </SwipeableCarousel>
    </div>
  );
}
