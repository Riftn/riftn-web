import { LiveDot } from '@/components/app/live/LiveDot';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Play from '@/components/ui/cut-icons/play';
import Pause from '@/components/ui/cut-icons/pause';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { cn } from '@/lib/utils';
import { formatBehind, isBehindLive, LIVE_END_RATIO, type TimeshiftSnap } from '@/lib/live/timeshift';
import type { LiveTimeshift } from '@/lib/live/timeshift-control';

/** Follows the player: at once when the viewer moves, twice a second otherwise. */
export function useTimeshiftSnap(timeshift: LiveTimeshift | undefined): TimeshiftSnap | null {
  const [snap, setSnap] = useState<TimeshiftSnap | null>(() => timeshift?.snapshot() ?? null);
  useEffect(() => {
    if (!timeshift) {
      setSnap(null);
      return;
    }
    const read = () => {
      const next = timeshift.snapshot();
      setSnap((prev) => {
        if (!next || !prev) return next;
        // Only a change the viewer can see: a whole second, a pixel of the bar, play/pause.
        if (
          prev.paused === next.paused &&
          !prev.loading === !next.loading &&
          Math.round(prev.behind) === Math.round(next.behind) &&
          Math.abs(prev.ratio - next.ratio) < 0.002 &&
          Math.round(prev.windowSec) === Math.round(next.windowSec)
        ) return prev;
        return next;
      });
    };
    read();
    const id = window.setInterval(read, 500);
    const stop = timeshift.subscribe(read);
    return () => {
      window.clearInterval(id);
      stop();
    };
  }, [timeshift]);
  return snap;
}

/** Held still this long while dragging, the picture goes there already. */
const REST_MS = 160;

/**
 * A finger or a mouse on the track. While it drags, the picture follows each
 * time it rests; letting go is where it stays.
 */
function useScrub(timeshift: LiveTimeshift) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>();
  const wentTo = useRef<number | null>(null);
  const dragging = preview !== null;

  const ratioAt = useCallback((clientX: number) => {
    const box = trackRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0) return 1;
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  }, []);
  const goTo = useCallback((ratio: number) => {
    wentTo.current = ratio;
    if (ratio >= LIVE_END_RATIO) timeshift.goLive();
    else timeshift.seek(ratio);
  }, [timeshift]);
  const onceStill = useCallback((act: () => void) => {
    clearTimeout(rest.current);
    rest.current = setTimeout(act, REST_MS);
  }, []);
  useEffect(() => () => clearTimeout(rest.current), []);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => {
      const ratio = ratioAt(e.clientX);
      setPreview(ratio);
      onceStill(() => goTo(ratio));
    };
    const end = () => {
      clearTimeout(rest.current);
      setPreview(null);
      setHover(null);
    };
    const up = (e: PointerEvent) => {
      const ratio = ratioAt(e.clientX);
      // Already there from resting on it: a second trip would only restart it.
      if (wentTo.current === null || Math.abs(wentTo.current - ratio) > 0.004) goTo(ratio);
      end();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
    };
  }, [dragging, goTo, onceStill, ratioAt]);

  return {
    trackRef,
    preview,
    hover,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button > 0) return;
        e.preventDefault();
        e.stopPropagation();
        wentTo.current = null;
        timeshift.prepare();
        setPreview(ratioAt(e.clientX));
      },
      onPointerEnter: (e: React.PointerEvent) => {
        if (e.pointerType === 'mouse') timeshift.prepare();
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (e.pointerType !== 'mouse' || dragging) return;
        const ratio = ratioAt(e.clientX);
        setHover(ratio);
        if (ratio < LIVE_END_RATIO) onceStill(() => timeshift.lookAt(ratio));
      },
      onPointerLeave: () => {
        if (dragging) return;
        clearTimeout(rest.current);
        setHover(null);
      },
    },
  };
}

/** Ten seconds a press, the way a video player steps. */
function sliderKeys(timeshift: LiveTimeshift) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'End') timeshift.goLive();
    else if (e.key === 'Home') timeshift.seek(0);
    else if (['ArrowRight', 'ArrowUp'].includes(e.key)) timeshift.jump(10);
    else if (['ArrowLeft', 'ArrowDown'].includes(e.key)) timeshift.jump(-10);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
}

/**
 * The LIVE tag. Red at the live edge. Behind it (paused, rewound, or a slow
 * connection) it goes white and says how far back; a tap jumps to live.
 */
export function LiveTag({ snap, onGoLive, className }: { snap: TimeshiftSnap | null; onGoLive?: () => void; className?: string }) {
  const { t } = useTranslation();
  const behind = isBehindLive(snap);
  const label = t('stages.live', 'LIVE');
  if (!behind || !onGoLive) {
    return (
      <span data-live-badge className={cn('inline-flex items-center gap-1 rounded-[5px] bg-black/80 px-1.5 py-px text-[9.5px] font-black tracking-wider text-white transition-colors duration-300', className)}>
        {!behind && <LiveDot />}
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      data-live-badge
      data-live-behind
      data-on-media
      data-keep-white
      onClick={(e) => { e.stopPropagation(); onGoLive(); }}
      aria-label={t('liveTimeline.backToLive', 'Back to live')}
      title={t('liveTimeline.backToLive', 'Back to live')}
      className={cn(
        // A thumb's worth of room around a small tag.
        'relative flex items-center gap-1 rounded-[5px] before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[""] bg-white px-1.5 py-px text-[9.5px] font-black tracking-wider text-black transition-colors duration-300 [text-shadow:none]',
        className
      )}
    >
      <LiveDot />
      {label}
      <span className="font-bold tabular-nums text-black/60">{formatBehind(snap!.behind)}</span>
    </button>
  );
}

/**
 * The last three minutes as a line: a white dot where the viewer is, red at
 * live. The time under the finger floats above it, and stays there with a
 * small turning ring until that moment is on screen.
 */
function Track({ timeshift, snap, className, big }: { timeshift: LiveTimeshift; snap: TimeshiftSnap; className?: string; big?: boolean }) {
  const { t } = useTranslation();
  const { trackRef, preview, hover, handlers } = useScrub(timeshift);
  const dragging = preview !== null;
  const loading = !dragging && !!snap.loading;
  const behind = isBehindLive(snap);
  const ratio = preview ?? snap.ratio;
  const labelAt = preview ?? (loading ? snap.ratio : hover);
  const live = t('stages.live', 'LIVE');
  const textAt = (at: number) => (at >= LIVE_END_RATIO ? live : formatBehind((1 - at) * snap.windowSec));
  // The label leaves with a fade, still saying what it said.
  const shown = useRef({ at: 1, text: live });
  if (labelAt !== null) shown.current = { at: labelAt, text: loading ? (behind ? formatBehind(snap.behind) : live) : textAt(labelAt) };
  const moves = dragging ? '' : 'transition-[left,width] duration-200 ease-out motion-reduce:transition-none';
  return (
    <div
      role="slider"
      tabIndex={0}
      data-live-timeline
      data-loading={loading || undefined}
      data-no-navigate
      data-no-swipe
      // Over the picture: System Light must not repaint its white line grey.
      data-on-media
      aria-label={t('copy.67ae3405bcd4', 'Seek')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={dragging ? textAt(preview) : behind ? formatBehind(snap.behind) : live}
      aria-busy={loading || undefined}
      onKeyDown={sliderKeys(timeshift)}
      onClick={(e) => e.stopPropagation()}
      {...handlers}
      className={cn('group flex cursor-pointer touch-none select-none items-end px-3 pb-[9px] [-webkit-tap-highlight-color:transparent]', className)}
    >
      <div ref={trackRef} data-live-track className="relative flex h-1.5 w-full items-center">
        <div className={cn('relative w-full overflow-hidden rounded-full bg-white/30 transition-[height] duration-150', dragging || loading ? 'h-[5px]' : 'h-[3px] [@media(hover:hover)]:group-hover:h-[5px]')}>
          <div data-keep-white className={cn('absolute inset-y-0 left-0 bg-white/90', moves)} style={{ width: `${ratio * 100}%` }} />
        </div>
        {/* Inline: Osaka and the others that recolour red leave this one alone. */}
        <div aria-hidden className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 translate-x-1/2 rounded-full" style={{ backgroundColor: '#ef4444' }} />
        <div
          aria-hidden
          data-keep-white
          className={cn(
            'absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_4px_rgb(0_0_0/0.45)]',
            dragging ? 'transition-[opacity,transform] duration-150' : 'transition-[left,opacity,transform] duration-200 ease-out motion-reduce:transition-none',
            dragging ? 'scale-125 opacity-100' : behind || loading ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
          )}
          style={{ left: `${ratio * 100}%` }}
        />
        <span
          aria-hidden
          data-live-time
          data-on-media
          data-keep-white
          className={cn(
            // White and solid like the LIVE tag. It clears the row it floats over:
            // the chat box and Share on a phone, the buttons on a card.
            'pointer-events-none absolute flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-lg bg-white px-2 py-1 font-bold tabular-nums text-black shadow-[0_1px_6px_rgb(0_0_0/0.35)] transition-[opacity,transform] duration-150 [text-shadow:none]',
            big ? 'bottom-[66px] text-[15px]' : 'bottom-[50px] text-[12px]',
            labelAt === null ? 'translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
          )}
          style={{ left: `clamp(2rem, ${shown.current.at * 100}%, calc(100% - 2rem))` }}
        >
          {loading && <span className="size-2.5 animate-spin rounded-full border-[1.5px] border-black/20 border-t-black" />}
          {shown.current.text}
        </span>
      </div>
    </div>
  );
}

/** Full-screen phone live: the line along the foot of the screen, clear of the home bar swipe (index.css). */
export function LiveTimelineLine({ timeshift, snap, hidden }: { timeshift: LiveTimeshift; snap: TimeshiftSnap | null; hidden?: boolean }) {
  if (!snap) return null;
  return (
    <Track
      timeshift={timeshift}
      snap={snap}
      big
      className={cn(
        'absolute inset-x-0 bottom-[var(--home-swipe-lift)] z-30 h-7 transition-opacity duration-300',
        hidden && 'invisible pointer-events-none opacity-0'
      )}
    />
  );
}

/** The same line under the player's own buttons, the width of the picture. */
export function LiveTimelineTrack({ timeshift, className }: { timeshift: LiveTimeshift; className?: string }) {
  const snap = useTimeshiftSnap(timeshift);
  return snap ? <Track timeshift={timeshift} snap={snap} className={cn('h-6', className)} /> : null;
}

/** Play or pause and the LIVE tag, at the left of the player's buttons. */
export function LiveTimelineBar({ timeshift, className }: { timeshift: LiveTimeshift; className?: string }) {
  const { t } = useTranslation();
  const snap = useTimeshiftSnap(timeshift);
  if (!snap) {
    return <LiveTag snap={null} className={className} />;
  }
  return (
    <div data-live-timeline-bar className={cn('flex min-w-0 flex-1 items-center gap-2', className)} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        data-live-play-pause
        data-on-media
        onClick={() => timeshift.togglePlay()}
        aria-label={snap.paused ? t('audioPost.play', 'Play') : t('audioPost.pause', 'Pause')}
        data-video-bare
        className="flex h-8 w-8 shrink-0 items-center justify-center text-white"
      >
        <MediaControlIcon icon={snap.paused ? Play : Pause} />
      </button>
      <LiveTag snap={snap} onGoLive={timeshift.goLive} className="shrink-0 py-0.5 text-xs" />
    </div>
  );
}
