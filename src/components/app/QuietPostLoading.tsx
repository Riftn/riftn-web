import { useEffect, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import '@/styles/quiet-post-loading.css';
import { LiveBufferRing } from './live/LiveBufferRing';
import { drawnLive, opensLiveRoom } from '@/lib/live-room-route';
import { setPostFeedLook } from '@/lib/post-feed-look';
import { useInAppShell } from './PageBonesLoader';
import { useDrawnPost } from './feeds/FirstPostBones';

/** A live that index.html drew stays up until its room is there. */
function useDrawnLive(): Element | undefined {
  const [room, setRoom] = useState(drawnLive);
  // Its answer can come after the app.
  useEffect(() => {
    if (room) return;
    const look = () => setRoom(drawnLive);
    window.addEventListener('riftn:first-posts', look);
    return () => window.removeEventListener('riftn:first-posts', look);
  }, [room]);
  return room;
}

export function LiveRoomLoading() {
  const { t } = useTranslation();
  const room = useDrawnLive();
  return (
    <div data-post-loading data-startup-skeleton role="status" aria-label={t('common.loading', { defaultValue: 'Loading…' })}
      className="fixed inset-0 z-[100] grid place-items-center lg:relative lg:z-auto lg:min-h-[60dvh] lg:w-full"
      style={{ backgroundColor: '#000' }}>
      {room && <div className="lg:hidden" ref={slot => { if (slot && !slot.firstChild) slot.append(room); }} />}
      <LiveBufferRing show className={room && 'z-[102]'} />
    </div>
  );
}

export function QuietPostLoading() {
  const { t } = useTranslation();
  return <div className="post-quiet-loader" role="status" aria-label={t('common.loading', { defaultValue: 'Loading…' })} />;
}

/** Used before the post component or its link has resolved. */
export function PostPageLoading() {
  const post = useDrawnPost();
  const inShell = useInAppShell();
  // The post is already there, so the bar and the pill above it can be too.
  useLayoutEffect(() => {
    if (!post) return;
    setPostFeedLook(true);
    return () => setPostFeedLook(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!post]);
  if (typeof window !== 'undefined' && opensLiveRoom(window.location.pathname, window.history.state?.usr)) {
    return <LiveRoomLoading />;
  }
  // No side space here: the drawn card brings its own (`.bfirst-post`). Its own
  // key: a post that comes late is a new part of the page, not the empty one moved down.
  if (post) return <div key="post" data-post-loading className={inShell ? 'pt-1 pb-8' : 'pt-24 pb-8'}>{post}</div>;
  return (
    <div data-post-loading data-startup-skeleton className="px-2 pt-14 lg:px-3">
      <QuietPostLoading />
    </div>
  );
}
