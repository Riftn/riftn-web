import { useEffect, useLayoutEffect, useReducer, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { getNFTInfo, type DeHubNFT } from '@/lib/api/dehub';
import { isVideoInPictureInPicture } from '@/lib/picture-in-picture';
import { closeDock, getDock, setDockSlot, subscribeDock } from '@/lib/watch-dock';

function time(seconds: number) {
  const n = Math.floor(seconds || 0);
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}

export function WatchDock() {
  const { theme } = useAppTheme();
  const desktop = useIsDesktopViewport();
  const kids = useKidsModeLock();
  const { walletAddress } = useAuth();
  const dock = useSyncExternalStore(subscribeDock, getDock, () => null);
  const navigate = useNavigate();
  const client = useQueryClient();
  const { t } = useTranslation();
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  useLayoutEffect(() => {
    if (dock && dock.account !== walletAddress) closeDock();
  }, [dock, walletAddress]);

  useEffect(() => {
    if (!dock) return;
    const { video, id } = dock;
    const stop = () => { if (getDock() === dock) closeDock(); };
    const check = (post?: DeHubNFT & { plansDetails?: unknown[]; justMe?: boolean }) => {
      if (!post || String(post.tokenId) !== id || post.isHidden || post.isDeleted || post.justMe ||
          post.is_locked || post.is_ppv || post.streamInfo?.isLockContent || post.streamInfo?.isPayPerView ||
          post.plansDetails?.length || post.spoilerText || (post.visibility && post.visibility !== 'public')) stop();
    };
    const verify = () => { void getNFTInfo(id).then(check, stop); };
    verify();
    const timer = window.setInterval(verify, 30000);
    window.addEventListener('focus', verify);
    const off = client.getQueryCache().subscribe(({ query, type }) => {
      if (query.queryKey[0] !== 'single-post' || String(query.queryKey[1]) !== id) return;
      if (type === 'removed' || query.state.status === 'error') stop();
      else if (type === 'updated' && query.state.data) check(query.state.data as DeHubNFT);
    });
    const events = ['play', 'pause', 'timeupdate', 'durationchange', 'volumechange',
      'enterpictureinpicture', 'leavepictureinpicture', 'webkitpresentationmodechanged'];
    events.forEach(name => video.addEventListener(name, refresh));
    video.addEventListener('error', stop);
    // Muted feed previews may continue. A different audible player wins.
    const exclusive = (event: Event) => {
      const other = event.target;
      if (!(other instanceof HTMLMediaElement) || other.paused || other.muted || !other.volume) return;
      if (other !== video) video.pause();
      else document.querySelectorAll<HTMLMediaElement>('video,audio').forEach(el => {
        if (el !== video && !el.paused && !el.muted) el.pause();
      });
    };
    document.addEventListener('play', exclusive, true);
    document.addEventListener('volumechange', exclusive, true);
    return () => {
      off();
      window.clearInterval(timer);
      window.removeEventListener('focus', verify);
      events.forEach(name => video.removeEventListener(name, refresh));
      video.removeEventListener('error', stop);
      document.removeEventListener('play', exclusive, true);
      document.removeEventListener('volumechange', exclusive, true);
    };
  }, [client, dock]);

  if (!desktop || theme !== 'immersive' || kids) return null;
  const video = dock?.video;
  const duration = video && Number.isFinite(video.duration) ? video.duration : 0;
  const position = video?.currentTime || 0;
  return <aside hidden={!video || isVideoInPictureInPicture(video ?? null)}
    aria-label={t('videoPlayer.mini', 'Mini player')}
    className="fixed bottom-5 right-5 z-[200] w-[min(380px,40vw)] overflow-hidden rounded-xl bg-zinc-950 text-white shadow-2xl ring-1 ring-white/20">
    <div ref={setDockSlot} data-watch-dock className="aspect-video bg-black [&>video]:object-contain" />
    {dock && video && <div className="p-3 text-sm">
      <div className="flex items-center gap-2 tabular-nums">
        <input aria-label={t('videoPlayer.seek', 'Seek')} className="min-w-0 flex-1 accent-red-500"
          type="range" min={0} max={duration} step={0.1} disabled={!duration} value={Math.min(position, duration)}
          onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            event.stopPropagation();
            const delta = event.key === 'ArrowRight' ? 5 : -5;
            video.currentTime = Math.max(0, Math.min(duration, video.currentTime + delta));
          }}
          onChange={event => { video.currentTime = event.currentTarget.valueAsNumber; }} />
        <span>{time(position)} / {time(duration)}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 [&>button]:min-h-8 [&>button:hover]:underline">
        <button onClick={() => {
          if (video.paused) {
            delete video.dataset.userPaused;
            void video.play().catch(refresh);
          } else {
            video.dataset.userPaused = 'true';
            video.pause();
          }
        }}>
          {video.paused ? t('videoPlayer.play', 'Play') : t('videoPlayer.pause', 'Pause')}
        </button>
        <button onClick={() => {
          if (!video.volume) video.volume = 1;
          video.muted = !video.muted;
        }}>
          {video.muted ? t('videoPlayer.unmute', 'Unmute') : t('videoPlayer.mute', 'Mute')}
        </button>
        <input aria-label={t('videoPlayer.volume', 'Volume')} type="range" min={0} max={1} step={0.01}
          className="w-16 accent-white" value={video.muted ? 0 : video.volume}
          onChange={event => { video.volume = event.currentTarget.valueAsNumber; video.muted = !video.volume; }} />
        <button onClick={() => navigate(dock.path)}>{t('videoPlayer.restore', 'Restore')}</button>
        <button onClick={() => closeDock()}>{t('common.close', 'Close')}</button>
      </div>
    </div>}
  </aside>;
}
