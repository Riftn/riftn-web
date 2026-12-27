/**
 * Live TV, one channel at a time.
 *
 * Phones: the player sits at the top and a sideways swipe changes channel,
 * with a strip of channel logos under it and the chat below.
 * Wide screens: the picture starts right under the top row with its name and
 * controls in one line below it; the wheel, the arrow keys or the two chevrons
 * move to the next one, and the chat sits beside it (under it on tablets).
 *
 * The same layout is drawn while the channels load, so nothing moves when
 * they arrive.
 *
 * A row at the top holds back, channel search and the filter chip; the
 * controls on the video are bare icons like the feed's.
 *
 * @module components/app/tv/TVSurf
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronDown, ChevronUp, Loader2, PictureInPicture2, RotateCcw, Star } from 'lucide-react';
import ArrowLeft from '@/components/ui/cut-icons/back';
import Share from '@/components/ui/cut-icons/share';
import Volume2 from '@/components/ui/cut-icons/volume';
import VolumeX from '@/components/ui/cut-icons/mute';
import Maximize from '@/components/ui/cut-icons/fullscreen';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { LiveDot } from '@/components/app/live/LiveDot';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePiP } from '@/contexts/PiPContext';
import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
import {
  getTVChannelsByCountry,
  getCountryFlag,
  TV_FILTER_STARRED,
  type TVChannel,
  type TVCountryFilter,
} from '@/lib/api/live-tv';
import { getStarredChannelIds, toggleChannelStar, useStarredChannelIds } from '@/lib/tv-starred';
import { trackShare } from '@/lib/analytics';
import { useTvPlayer } from './use-tv-player';
import { TVChat } from './TVChat';
import { TVFilterBar } from './TVFilterBar';
import { TvPairPanel } from './TvPairPanel';
import { LoadFailed } from '@/components/app/LoadFailed';

/** Every channel of a filter: only one player is ever mounted. */
const CHANNEL_LIMIT = 3000;
const SLIDE_MS = 280;
const SLIDE_EASE = 'cubic-bezier(0.45, 0, 0.1, 1)';
/** Logos drawn either side of the one playing; the strip is a window, not 600 images. */
const STRIP_REACH = 12;

// The light themes treat bg-black/ classes as permanent dark surfaces, even on active: variants.
const ICON_BUTTON =
  'relative flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-white transition-transform after:absolute after:-inset-y-1 active:scale-[0.97] active:bg-[rgba(0,0,0,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60';
const ON_PICTURE = 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]';

function ChannelLogo({ channel, size, eager }: { channel: TVChannel; size: number; eager?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      className="flex flex-shrink-0 items-center justify-center overflow-hidden bg-zinc-800"
      style={{ width: size, height: size, borderRadius: size >= 44 ? 12 : 8 }}
    >
      {channel.logo && !broken ? (
        <img
          src={channel.logo}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="h-full w-full object-contain"
          onError={() => setBroken(true)}
        />
      ) : (
        <ThemedIcon icon="tv" alt="" className="h-2/3 w-2/3 object-contain opacity-70" />
      )}
    </span>
  );
}

/** What a channel looks like before its picture arrives, and while it slides in. */
function ChannelPoster({ channel }: { channel: TVChannel }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-zinc-800 to-zinc-950">
      <ChannelLogo channel={channel} size={72} eager />
      <span className="max-w-[80%] truncate text-sm font-semibold text-white/80">{channel.name}</span>
    </div>
  );
}

export function TVSurf() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const phone = useIsMobile();
  const immersive = useImmersivePage();
  const [params] = useSearchParams();
  const { addPiP, removePiP, isPiP } = usePiP();
  const starredIds = useStarredChannelIds();

  // A shared link (?c=<id>) opens on that channel; otherwise "Your channels"
  // for anyone who has starred some.
  const linked = useRef(params.get('c'));
  const [activeFilter, setActiveFilter] = useState<TVCountryFilter>(
    () => (!linked.current && getStarredChannelIds().length ? TV_FILTER_STARRED : 'all'),
  );
  const filter = activeFilter === TV_FILTER_STARRED && !starredIds.length ? 'all' : activeFilter;
  const [index, setIndex] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(linked.current);
  const [finderOpen, setFinderOpen] = useState(false);

  // The starred list is read when the tab is opened, not on every star tap:
  // unstarring the channel on screen must not pull it out from under the viewer.
  const starredKey = filter === TV_FILTER_STARRED ? 'starred' : '';
  const { data: channels = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['tv-surf-channels', filter, starredKey],
    queryFn: () => getTVChannelsByCountry(filter, CHANNEL_LIMIT, getStarredChannelIds()),
    staleTime: 5 * 60 * 1000,
  });

  // The page stays mounted behind others, so a later link has to be followed too.
  const visit = useRef(location.key);
  useEffect(() => {
    if (visit.current === location.key || !/^\/(app\/)?tv\/?$/.test(location.pathname)) return;
    visit.current = location.key;
    const asked = params.get('c');
    if (!asked) return;
    setActiveFilter('all');
    setPendingId(asked);
  }, [location.key, location.pathname, params]);

  useEffect(() => {
    if (!channels.length) return;
    if (pendingId) {
      const at = channels.findIndex((ch) => ch.id === pendingId);
      setIndex(at >= 0 ? at : 0);
      setPendingId(null);
    } else {
      setIndex((i) => Math.min(i, channels.length - 1));
    }
  }, [channels, pendingId]);

  // Until the asked-for channel is found, no other one starts in its place.
  const waiting = isLoading || (!!pendingId && channels.length > 0);
  const channel = waiting ? null : channels[index] ?? null;
  const previous = index > 0 ? channels[index - 1] : null;
  const next = index < channels.length - 1 ? channels[index + 1] : null;

  // /app/tv stays mounted behind other pages: stop the stream when it is not
  // the page on screen.
  const path = location.pathname.replace(/\/+$/, '');
  const onScreen = path === '/tv' || path === '/app/tv';

  const videoRef = useRef<HTMLVideoElement>(null);
  const { status, muted, toggleMute, setSound, retry, resume } = useTvPlayer(videoRef, channel, onScreen);

  // ── Moving between channels ────────────────────────────────────────────
  const axis = phone ? 'x' : 'y';
  const trackRef = useRef<HTMLDivElement>(null);
  const sliding = useRef(false);
  const place = useCallback((offset: string, animate: boolean) => {
    const track = trackRef.current;
    if (!track) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.style.transition = animate && !reduce ? `transform ${SLIDE_MS}ms ${SLIDE_EASE}` : 'none';
    track.style.transform = axis === 'x' ? `translate3d(${offset},0,0)` : `translate3d(0,${offset},0)`;
  }, [axis]);

  const go = useCallback((step: 1 | -1) => {
    if (sliding.current) return;
    const target = index + step;
    if (target < 0 || target >= channels.length) {
      place('0px', true);
      return;
    }
    sliding.current = true;
    place(step === 1 ? '-100%' : '100%', true);
    window.setTimeout(() => {
      setIndex(target);
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SLIDE_MS);
  }, [index, channels.length, place]);

  // The new channel takes the middle pane before the next paint, so the
  // track snapping home is never seen.
  useLayoutEffect(() => {
    place('0px', false);
    sliding.current = false;
  }, [index, filter, place]);

  const select = useCallback((id: string) => {
    const at = channels.findIndex((ch) => ch.id === id);
    if (at >= 0) setIndex(at);
  }, [channels]);

  // Phone: drag the picture sideways. touch-action leaves vertical scroll to the page.
  const drag = useRef<{ id: number; x: number; y: number; at: number; locked: boolean } | null>(null);
  const moved = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!phone || sliding.current || (e.target as HTMLElement).closest('button')) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), locked: false };
    moved.current = false;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.locked) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(e.clientY - d.y) > Math.abs(dx)) { drag.current = null; return; }
      d.locked = true;
      moved.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    // Nothing past either end: the picture resists instead of sliding away.
    const blocked = (dx > 0 && !previous) || (dx < 0 && !next);
    place(`${blocked ? dx / 4 : dx}px`, false);
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId || !d.locked) return;
    const dx = e.clientX - d.x;
    const width = (e.currentTarget as HTMLElement).clientWidth || 1;
    const fast = Math.abs(dx) / Math.max(1, performance.now() - d.at) > 0.45;
    if (Math.abs(dx) > width * 0.22 || (fast && Math.abs(dx) > 24)) go(dx < 0 ? 1 : -1);
    else place('0px', true);
  };

  // Wide screens: wheel and arrow keys.
  const wheelAt = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (phone || Math.abs(e.deltaY) < 24) return;
    const now = performance.now();
    if (now - wheelAt.current < 500) return;
    wheelAt.current = now;
    go(e.deltaY > 0 ? 1 : -1);
  };
  useEffect(() => {
    if (phone || !onScreen || finderOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phone, onScreen, finderOpen, go]);

  // ── Actions ────────────────────────────────────────────────────────────
  const stageRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return; }
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    const stage = stageRef.current;
    if (stage?.requestFullscreen) void stage.requestFullscreen().catch(() => video?.webkitEnterFullscreen?.());
    else video?.webkitEnterFullscreen?.();
  };
  const togglePiP = () => {
    if (!channel) return;
    if (isPiP(channel.id)) { removePiP(channel.id); return; }
    setSound(true);
    addPiP({ id: channel.id, name: channel.name, streamUrl: channel.streamUrl, logo: channel.logo, country: channel.country });
  };
  const share = async () => {
    if (!channel) return;
    const url = `https://riftn.com/tv?c=${encodeURIComponent(channel.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: channel.name, url });
        trackShare('native', { surface: 'tv' });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success(t('postOptions.linkCopied'));
        trackShare('copy_link', { surface: 'tv' });
      }
    } catch { /* the share sheet was closed */ }
  };
  const back = () => {
    if (location.key && location.key !== 'default') navigate(-1);
    else navigate('/app', { replace: true });
  };

  const starred = !!channel && starredIds.includes(channel.id);
  const starButton = channel && (
    <button
      type="button"
      onClick={() => toggleChannelStar(channel.id)}
      aria-pressed={starred}
      aria-label={t(starred ? 'tv.unstarChannel' : 'tv.starChannel', { name: channel.name })}
      title={t(starred ? 'tv.unstarChannel' : 'tv.starChannel', { name: channel.name })}
      className={cn(ICON_BUTTON, !phone && ON_PICTURE, !starred && phone && 'text-zinc-400')}
    >
      <Star className={cn('h-5 w-5', starred && 'fill-current')} />
    </button>
  );
  const shareButton = (
    <button type="button" onClick={share} aria-label={t('postOptions.share')} title={t('postOptions.share')} className={cn(ICON_BUTTON, phone ? 'text-zinc-400' : ON_PICTURE)}>
      <Share className="h-5 w-5" />
    </button>
  );
  const muteButton = (
    <button type="button" onClick={toggleMute} aria-label={t(muted ? 'common.unmute' : 'common.mute')} title={t(muted ? 'common.unmute' : 'common.mute')} className={cn(ICON_BUTTON, ON_PICTURE)}>
      {muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
    </button>
  );
  const pipButton = (
    <button type="button" onClick={togglePiP} aria-label={t('tv.pip')} title={t('tv.pip')} className={cn(ICON_BUTTON, ON_PICTURE)}>
      <PictureInPicture2 className="h-[18px] w-[18px]" />
    </button>
  );
  const fullscreenButton = (
    <button type="button" onClick={toggleFullscreen} aria-label={t(fullscreen ? 'stages.exitFullscreen' : 'stages.fullscreen')} title={t(fullscreen ? 'stages.exitFullscreen' : 'stages.fullscreen')} className={cn(ICON_BUTTON, ON_PICTURE)}>
      <Maximize className="h-[18px] w-[18px]" />
    </button>
  );

  /** The picture: the playing channel, or its poster until the first frame. */
  const picture = !channel ? (
    <div className="absolute inset-0 flex items-end justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 pb-4">
      <Loader2 className={cn('h-5 w-5 animate-spin text-white/80', ON_PICTURE)} />
    </div>
  ) : (
    <>
      <ChannelPoster channel={channel} />
      <video
        ref={videoRef}
        playsInline
        {...{ 'webkit-playsinline': '' }}
        muted={muted}
        className={cn('absolute inset-0 h-full w-full bg-[#000] object-contain transition-opacity duration-200', status === 'playing' ? 'opacity-100' : 'opacity-0')}
      />
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-4">
          <Loader2 className={cn('h-5 w-5 animate-spin text-white/80', ON_PICTURE)} />
        </div>
      )}
      {status === 'error' && (
        <div data-keep-dark="" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black px-6 text-center">
          <p className="text-sm text-zinc-300">{t('tv.geoBlocked')}</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={retry} className="flex h-9 items-center gap-2 rounded-[10px] bg-white/10 px-3 text-sm font-semibold text-white transition-transform active:scale-[0.97]">
              <RotateCcw className="h-4 w-4" />
              {t('common.retry')}
            </button>
            {next && (
              <button type="button" onClick={() => go(1)} className="flex h-9 items-center rounded-[10px] bg-white px-3 text-sm font-semibold text-black transition-transform active:scale-[0.97]">
                {t('common.next')}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );

  const name = !channel ? (
    <>
      <span data-skeleton className="h-10 w-10 flex-shrink-0 rounded-[10px] bg-white/10" />
      <div className="min-w-0 flex-1 space-y-2">
        <span className="block h-3.5 w-28 rounded bg-white/10" />
        <span className="block h-3 w-20 rounded bg-white/10" />
      </div>
    </>
  ) : (
    <>
    <ChannelLogo channel={channel} size={40} eager />
    <div className="min-w-0 flex-1">
      <h2 className="truncate text-[15px] font-bold leading-tight text-white">{channel.name}</h2>
      <p className={cn('mt-0.5 flex items-center gap-1.5 truncate text-xs', phone ? 'text-zinc-400' : 'text-white/80')}>
        <LiveDot />
        <span className="font-semibold">{t('tv.live')}</span>
        <span aria-hidden>{getCountryFlag(channel.country)}</span>
        <span className="truncate">{channel.country}</span>
      </p>
    </div>
    </>
  );

  // Immersive's own toolbar has the back button on wide screens.
  // Search covers every channel: one outside the current filter switches to All.
  const filterBar = (
    <TVFilterBar
      filter={filter}
      onFilterChange={(value) => { setActiveFilter(value); setIndex(0); }}
      currentId={channel?.id ?? null}
      onActiveChange={setFinderOpen}
      leading={<button type="button" onClick={back} aria-label={t('common.back')} title={t('common.back')} className={cn(ICON_BUTTON, immersive && 'lg:hidden')}><ArrowLeft className="h-5 w-5" /></button>}
      onPick={(id) => {
        if (channels.some((ch) => ch.id === id)) select(id);
        else { setPendingId(id); setActiveFilter('all'); }
      }}
    />
  );

  const stripWindow = useMemo(() => {
    const from = Math.max(0, index - STRIP_REACH);
    return channels.slice(from, index + STRIP_REACH + 1).map((ch, i) => ({ ch, at: from + i }));
  }, [channels, index]);
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>('[data-on="true"]');
    const strip = stripRef.current;
    if (!el || !strip) return;
    strip.scrollTo({ left: el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [index, channels]);

  // Up to 3,000 channels. Mount only the rows around the viewport.
  const guide = useRef<HTMLElement>(null);
  const [firstRow, setFirstRow] = useState(0);
  const start = Math.max(0, firstRow - 6);
  useEffect(() => {
    const el = guide.current;
    if (!el || phone) return;
    if (index * 48 < el.scrollTop || (index + 1) * 48 > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, index * 48 - el.clientHeight / 2 + 24);
    }
    setFirstRow(Math.floor(el.scrollTop / 48));
  }, [phone, index, channels.length]);

  if (!channel && !waiting) {
    return (
      <div className="flex flex-col">
      <div className="px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))] md:pt-3">{filterBar}</div>
      {error ? <LoadFailed icon="live" size="page" onRetry={refetch} busy={isFetching} /> : <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 px-6 text-center">
        <ThemedIcon icon="live" alt="" className="h-16 w-16 object-contain opacity-70" />
        <h3 className="font-semibold text-white">{t('tv.noChannelsAvailable')}</h3>
        {filter !== 'all' && (
          <button type="button" onClick={() => setActiveFilter('all')} className="h-9 rounded-[10px] bg-white/10 px-3 text-sm font-semibold text-white">{t('tv.filterAll')}</button>
        )}
      </div>}
      </div>
    );
  }

  // ── Phone: swipe sideways ──────────────────────────────────────────────
  if (phone) {
    return (
      <div className="flex flex-col pb-28">
        <div className="px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))]">{filterBar}</div>
        <div
          ref={stageRef}
          data-on-media
          className="sticky top-[env(safe-area-inset-top)] z-10 w-full overflow-hidden bg-[#000]"
        >
          <div
            className="relative aspect-video w-full touch-pan-y select-none overflow-hidden"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onClick={() => { if (moved.current) return; resume(); if (muted) setSound(false); }}
          >
            <div ref={trackRef} className="absolute inset-0 will-change-transform">
              {previous && <div className="absolute inset-y-0 right-full w-full"><ChannelPoster channel={previous} /></div>}
              <div className="absolute inset-0">{picture}</div>
              {next && <div className="absolute inset-y-0 left-full w-full"><ChannelPoster channel={next} /></div>}
            </div>
            <div data-keep-dark className="absolute bottom-1 right-1 flex items-center">{muteButton}{pipButton}{fullscreenButton}</div>
          </div>
        </div>

        <div data-tv-below className="px-3 pt-3">
        <div data-scene-pane>
        <div className="flex items-center gap-3">
          {name}
          {starButton}
          {channel && shareButton}
        </div>

        <div ref={stripRef} className="relative -mx-3 mt-3 flex min-h-[68px] gap-2 overflow-x-auto px-3 scrollbar-hide" style={{ scrollbarWidth: 'none' }}>
          {stripWindow.map(({ ch, at }) => (
            <button
              key={ch.id}
              type="button"
              data-on={at === index}
              onClick={() => setIndex(at)}
              aria-label={ch.name}
              aria-current={at === index}
              className={cn(
                'flex w-14 flex-shrink-0 flex-col items-center gap-1 transition-[opacity,transform] duration-200 active:scale-[0.97]',
                at === index ? 'opacity-100' : 'scale-90 opacity-50',
              )}
            >
              <ChannelLogo channel={ch} size={48} />
              <span className="w-full truncate text-center text-[11px] font-semibold text-white">{ch.name}</span>
            </button>
          ))}
        </div>
        </div>

        {channel && <div data-scene-pane className="mt-4"><TVChat channelId={channel.id} enabled={onScreen} listClassName="h-[calc(100dvh-56.25vw-430px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[160px]" className="border-0 bg-transparent p-0" /></div>}
        </div>
      </div>
    );
  }

  // ── Wide screens: the picture under the top row, its controls under it ──
  return (
    <div className="flex w-full flex-col gap-3 p-3 lg:h-[calc(100dvh-1.5rem-var(--im-height,0px))] lg:min-h-[420px]">
      {filterBar}
      <div className="flex min-h-0 w-full flex-1 flex-col gap-3 lg:flex-row lg:items-start">
      <div
        ref={stageRef}
        data-on-media
        data-tv-stage
        onWheel={onWheel}
        className="flex max-h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl bg-[#000] lg:flex-1"
      >
        <div
          className={cn('relative w-full overflow-hidden', fullscreen ? 'min-h-0 flex-1' : 'aspect-video min-h-0 shrink')}
          onClick={() => { resume(); if (muted) setSound(false); }}
        >
          <div ref={trackRef} className="absolute inset-0 will-change-transform">
            {previous && <div className="absolute inset-x-0 bottom-full h-full"><ChannelPoster channel={previous} /></div>}
            <div className="absolute inset-0">{picture}</div>
            {next && <div className="absolute inset-x-0 top-full h-full"><ChannelPoster channel={next} /></div>}
          </div>
        </div>

        <div data-keep-dark className="flex min-h-16 shrink-0 items-center gap-3 px-3 py-3">
          {name}
          <div className={cn('flex flex-shrink-0 items-center', !channel && 'invisible')}>
            <button type="button" onClick={() => go(-1)} disabled={!previous} aria-label={t('common.previous')} title={t('common.previous')} className={cn(ICON_BUTTON, 'disabled:opacity-30')}>
              <ChevronUp className="h-6 w-6" />
            </button>
            <button type="button" onClick={() => go(1)} disabled={!next} aria-label={t('common.next')} title={t('common.next')} className={cn(ICON_BUTTON, 'disabled:opacity-30')}>
              <ChevronDown className="h-6 w-6" />
            </button>
            {starButton}
            {shareButton}
            {muteButton}
            {pipButton}
            {fullscreenButton}
          </div>
        </div>
      </div>

      <div className="flex w-full flex-shrink-0 flex-col gap-3 lg:w-[340px]">
        <div className="hidden lg:block"><TvPairPanel /></div>
        <nav ref={guide} onScroll={e => setFirstRow(Math.floor(e.currentTarget.scrollTop / 48))} aria-label={t('tv.srHeading')} data-scene-pane className="hidden h-[36dvh] min-h-24 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 p-2 lg:block">
          <div style={{ height: channels.length * 48, paddingTop: start * 48 }}>
          {channels.slice(start, start + 48).map((ch, offset) => {
            const at = start + offset;
            const on = !!channel && at === index;
            return (
            <button type="button" key={ch.id} aria-current={on ? 'true' : undefined}
              onClick={() => setIndex(at)}
              className={cn('flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm text-white', on && 'bg-white/10 font-semibold')}>
              <ChannelLogo channel={ch} size={32} />
              <span className="min-w-0 flex-1 truncate">{ch.name}</span>
              {starredIds.includes(ch.id) && <Star aria-hidden className="h-4 w-4 fill-current" />}
            </button>
          ); })}
          </div>
        </nav>
        {channel && <div data-scene-pane className="rounded-2xl border border-white/10 p-3"><TVChat channelId={channel.id} enabled={onScreen} listClassName="h-[30dvh] lg:h-[calc(64dvh-17.25rem-var(--im-height,0px))] min-h-[100px]" className="border-0 bg-transparent p-0" /></div>}
      </div>
      </div>
    </div>
  );
}
