import Play from '@/components/ui/cut-icons/play';
import Pause from '@/components/ui/cut-icons/pause';
import Volume2 from '@/components/ui/cut-icons/volume';
import VolumeX from '@/components/ui/cut-icons/mute';
import Maximize2 from '@/components/ui/cut-icons/fullscreen';
import X from '@/components/ui/cut-icons/close';
import { useEffect, useLayoutEffect, useReducer, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useOpenChatsCount } from '@/hooks/use-open-chats-registry';
import { useAuth } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { getNFTInfo, type DeHubNFT } from '@/lib/api/dehub';
import { isVideoInPictureInPicture } from '@/lib/picture-in-picture';
import { closeDock, getDock, setDockSlot, subscribeDock } from '@/lib/watch-dock';

function time(seconds: number) {
  const n = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const pad = (value: number) => String(value).padStart(2, '0');
  const minutes = Math.floor(n / 60);
  return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + pad(minutes % 60) : minutes) + ':' + pad(n % 60);
}

function DockButton({ label, icon: Icon, onClick }: { label: string; icon: typeof Play; onClick: () => void }) {
  return <button type="button" aria-label={label} onClick={onClick}>
    <Icon size={18} aria-hidden />
    <span aria-hidden>{label}</span>
  </button>;
}

export function WatchDock() {
  const { theme } = useAppTheme();
  const desktop = useIsDesktopViewport();
  const chats = useOpenChatsCount();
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
    const events = ['play', 'pause', 'timeupdate', 'progress', 'durationchange', 'volumechange',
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
  const silent = video?.muted || !video?.volume;
  const ranges = video?.buffered;
  const percent = (seconds: number) => duration ? Math.min(100, 100 * seconds / duration) : 0;
  return <aside data-mini-player data-keep-dark hidden={!video || isVideoInPictureInPicture(video ?? null)}
    style={{ right: `min(${20 + 392 * chats}px, 100vw - min(380px, 40vw, 90dvh) - 16px)` }}
    aria-label={t('videoPlayer.mini', 'Mini player')}
    className="fixed bottom-5 right-5 z-[200] w-[min(380px,40vw,90dvh)] overflow-hidden rounded-xl bg-zinc-950 text-white shadow-2xl ring-1 ring-white/20">
    <div ref={setDockSlot} data-watch-dock className="aspect-video bg-black [&>video]:object-contain" />
    {dock && video && <div className="px-3 pb-2">
      <div data-mini-timeline>
        <div aria-hidden>
          {ranges && Array.from({ length: ranges.length }, (_, i) =>
            <i key={i} style={{ left: percent(ranges.start(i)) + '%', width: percent(ranges.end(i) - ranges.start(i)) + '%' }} />)}
          <b style={{ width: percent(position) + '%' }} />
        </div>
        <input aria-label={t('videoPlayer.seek', 'Seek')} aria-valuetext={time(position) + ' / ' + time(duration)}
          type="range" min={0} max={duration} step={0.1} disabled={!duration} value={Math.min(position, duration)}
          onKeyDown={event => {
            if (!['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.key === 'Home') video.currentTime = 0;
            else if (event.key === 'End') video.currentTime = duration;
            else {
              const delta = event.key === 'ArrowRight' ? 5 : -5;
              video.currentTime = Math.max(0, Math.min(duration, video.currentTime + delta));
            }
            refresh();
          }}
          onChange={event => { video.currentTime = event.currentTarget.valueAsNumber; }} />
      </div>
      <div data-mini-tools>
        <DockButton icon={video.paused ? Play : Pause}
          label={video.paused ? t('videoPlayer.play', 'Play') : t('videoPlayer.pause', 'Pause')} onClick={() => {
          if (video.paused) {
            delete video.dataset.userPaused;
            void video.play().catch(refresh);
          } else {
            video.dataset.userPaused = 'true';
            video.pause();
          }
        }} />
        <DockButton icon={silent ? VolumeX : Volume2}
          label={silent ? t('videoPlayer.unmute', 'Unmute') : t('videoPlayer.mute', 'Mute')} onClick={() => {
            if (!video.volume) video.volume = 1;
            video.muted = !silent;
          }} />
        <input aria-label={t('videoPlayer.volume', 'Volume')} type="range" min={0} max={1} step={0.01}
          className="min-w-0 flex-1 accent-white" value={video.muted ? 0 : video.volume}
          onChange={event => { video.volume = event.currentTarget.valueAsNumber; video.muted = !video.volume; }} />
        <span className="text-xs tabular-nums">{time(position)} / {time(duration)}</span>
        <DockButton icon={Maximize2} label={t('videoPlayer.restore', 'Restore')} onClick={() => navigate(dock.path)} />
        <DockButton icon={X} label={t('common.close', 'Close')} onClick={() => closeDock()} />
      </div>
    </div>}
  </aside>;
}
