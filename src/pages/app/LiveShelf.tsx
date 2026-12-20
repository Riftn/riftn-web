import { useLayoutEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { mapApiLiveStreamToLocal, useDeHubLive } from '@/hooks/use-dehub-feed';
import { getBlockList } from '@/lib/api/dehub';
import { liveSwipeRoomIds } from '@/lib/live/room-swipe';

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
        <Link key={item.id} to={`/app/post/${item.id}`} state={{ liveRoom: true }}
          className="relative min-w-0 snap-start overflow-hidden rounded-2xl border border-white/20 bg-black/50 text-white">
          <img alt="" src={item.thumbnail || item.avatar}
            className={item.thumbnail ? 'absolute inset-0 h-full w-full object-cover' : 'absolute left-1/2 top-1/2 h-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full'} />
          <span className={`absolute left-2 top-2 rounded px-2 py-1 text-[10px] font-bold ${item.isLive ? 'bg-red-600' : 'bg-black/70'}`}>
            {item.isLive ? 'LIVE' : 'REPLAY'}
          </span>
          <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/90 to-transparent px-3 pb-2 pt-6 text-sm font-semibold">
            {item.streamer}
          </span>
        </Link>
      ))}
    </div>
  );
}
