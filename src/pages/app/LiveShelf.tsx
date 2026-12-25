import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { mapApiLiveStreamToLocal, useDeHubLive } from '@/hooks/use-dehub-feed';
import { getBlockList } from '@/lib/api/dehub';
import { liveSwipeRoomIds } from '@/lib/live/room-swipe';
import { BadgedName } from '@/components/app/BadgedName';
import { ShortAvatar } from '@/components/app/cards/ShortsReel';
import { LiveTileBadge, LiveTileStats } from '@/components/app/cards/LiveReel';
import { cdnImage, deviceWidth } from '@/lib/media-url';
import type { LiveStream } from '@/types/feed.types';

/** One stream or replay: the full picture, with who made it and its numbers along the bottom. */
export function LiveShelfTile({ item }: { item: LiveStream }) {
  const [failed, setFailed] = useState(false);
  const picture = item.thumbnail && !failed ? item.thumbnail : '';
  const name = item.streamer || item.creatorUsername || '';
  return (
    <Link to={`/app/post/${item.id}`} state={{ liveRoom: true }} title={item.title || undefined}
      aria-label={[item.title, name].filter(Boolean).join(', ')} data-live-shelf-tile data-media-scrim
      className="group relative min-w-0 snap-start overflow-hidden rounded-xl text-white" style={{ backgroundColor: '#111114' }}>
      {picture ? (
        <img alt="" src={cdnImage(picture, { width: deviceWidth(420) })} decoding="async" onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transform-none" />
      ) : item.avatar && (
        <img alt="" src={cdnImage(item.avatar, { width: deviceWidth(120) })}
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-60 blur-xl" />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <LiveTileBadge isLive={item.isLive} className="absolute left-3 top-3" />
      <span className="absolute inset-x-3 bottom-3 flex items-center gap-2 [text-shadow:0_1px_2px_rgb(0_0_0/0.35)] [&>div:first-child]:h-7 [&>div:first-child]:w-7">
        <ShortAvatar avatar={item.avatar} username={name} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <BadgedName address={item.creatorId} lookupId={item.creatorUsername || item.creatorId || name} username={item.creatorUsername || name}
            wrapperClassName="text-[13px] leading-4" className="font-semibold">
            {name}
          </BadgedName>
          <LiveTileStats stream={item} className="gap-3 leading-4 text-white/85" />
        </span>
      </span>
    </Link>
  );
}

export function LiveShelf({ current }: { current: string }) {
  const { isAuthenticated } = useAuth();
  const { data } = useDeHubLive();
  const { data: blocks } = useQuery({
    queryKey: ['block-list'],
    queryFn: getBlockList,
    enabled: isAuthenticated,
    staleTime: 300_000,
  });
  const items = useMemo(() => {
    if (!data || (isAuthenticated && !blocks)) return [];
    const rows = data.pages.flatMap(page => page.data);
    const blocked = new Set(blocks?.map(user => user.address.toLowerCase()));
    const ids = new Set(liveSwipeRoomIds(rows, blocked, true));
    ids.delete(current);
    const result = [];
    for (const [index, row] of rows.entries()) {
      const id = (row as { _id?: string })._id ?? row.streamId;
      if (!id || !ids.delete(id)) continue;
      const item = mapApiLiveStreamToLocal(row, index);
      if (item.thumbnail || item.avatar) result.push(item);
      if (result.length === 6) break;
    }
    return result;
  }, [blocks, current, data, isAuthenticated]);

  const shelf = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = shelf.current;
    const page = strip?.closest('[data-post-page]');
    const card = page?.querySelector('[data-feed-item]');
    if (!strip || !card) return;
    const create = document.querySelector('[data-nav-create]');
    const fit = () => {
      const bottom = create?.getBoundingClientRect().bottom || window.innerHeight - 6;
      const height = Math.max(108, Math.min(256, bottom - strip.getBoundingClientRect().top));
      strip.style.height = height + 'px';
      const columns = Math.min(items.length, Math.max(2, Math.round(strip.clientWidth / (height * 16 / 9 + 12))));
      strip.style.gridAutoColumns = 'calc((100% - ' + (columns - 1) * 12 + 'px) / ' + columns + ')';
    };
    const observer = new ResizeObserver(fit);
    observer.observe(card);
    if (create) observer.observe(create);
    window.addEventListener('resize', fit);
    fit();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [items.length]);

  if (!items.length) return null;
  return (
    <div ref={shelf} data-watch-related
      className="mt-3 hidden grid-flow-col gap-3 overflow-x-auto snap-x [scrollbar-width:none] lg:grid">
      {items.map(item => (
        <LiveShelfTile key={item.id} item={item} />
      ))}
    </div>
  );
}
