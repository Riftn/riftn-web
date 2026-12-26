import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { useOneListen } from '@/hooks/use-one-listen';
import Mute from '@/components/ui/cut-icons/mute';
import { formatNoteTime } from '@/lib/video-note';
import { cn } from '@/lib/utils';
import Play from '@/components/ui/cut-icons/play';
import { OpenedNoteLine, PlayOnceMark } from './PlayOnce';

/**
 * A round video note in a chat. It loops silently while on screen; a tap
 * plays it from the start with sound, a little bigger, with a ring that fills
 * as it plays. Tap again to pause; at the end it goes back to the quiet loop.
 *
 * `once` marks a note that plays one time. For the person who got it there is
 * no quiet loop and no preview: it waits covered, plays on a tap, and is gone at the end or
 * when they leave after starting it (`onPlayed`).
 */
export function RoundVideoNote({ src, once, onPlayed, onNeedSource, loading, className }: {
  /** Encrypted notes have none until `onNeedSource` was called. */
  src?: string;
  once?: 'mine' | 'theirs';
  onPlayed?: () => void;
  onNeedSource?: () => void;
  loading?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const sealed = once === 'theirs';
  const [gone, setGone] = useState(false);
  const wanted = useRef(false);
  const listen = useOneListen(sealed, onPlayed);

  // Only loop while on screen, so a long chat doesn't decode every note at once.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || sealed || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!videoRef.current) return;
      if (entry.isIntersecting) { if (videoRef.current.muted) void videoRef.current.play().catch(() => {}); }
      else videoRef.current.pause();
    }, { threshold: 0.4 });
    observer.observe(video);
    return () => observer.disconnect();
  }, [sealed]);

  const toQuietLoop = () => {
    if (sealed) { listen.finished(); setGone(true); return; }
    const video = videoRef.current;
    setActive(false); setPaused(false); setProgress(0);
    if (!video) return;
    video.muted = true; video.loop = true;
    video.currentTime = 0;
    void video.play().catch(() => {});
  };

  const onTap = () => {
    const video = videoRef.current;
    if (!src) { wanted.current = true; onNeedSource?.(); return; }
    if (!video || failed) return;
    if (!active) {
      listen.started();
      setActive(true); setPaused(false);
      video.loop = false; video.muted = false;
      video.currentTime = 0;
      void video.play().catch(() => { video.muted = true; void video.play().catch(() => {}); });
      return;
    }
    if (video.paused) { void video.play().catch(() => {}); setPaused(false); }
    else { video.pause(); setPaused(true); }
  };

  // Tapped before the encrypted file was open: play it as soon as it is.
  useEffect(() => { if (src && wanted.current) { wanted.current = false; onTap(); } });

  if (gone) {
    return (
      <span className="inline-flex rounded-xl rounded-bl-sm border border-white/[0.16] px-3.5 py-2 text-zinc-100">
        <OpenedNoteLine kind="note" />
      </span>
    );
  }

  const R = 48;
  const C = 2 * Math.PI * R;
  const left = active ? Math.max(0, duration - progress * duration) : duration;

  return (
    <button
      type="button"
      data-video-note
      data-on-media
      data-keep-dark
      onClick={onTap}
      aria-label={active ? (paused ? t('dm.videoNotePlay', { defaultValue: 'Play video note' }) : t('dm.videoNotePause', { defaultValue: 'Pause video note' })) : t('dm.videoNotePlay', { defaultValue: 'Play video note' })}
      className={cn(
        'relative block shrink-0 overflow-visible rounded-full p-0 transition-[width,height] duration-200 ease-[cubic-bezier(0.25,0.8,0.25,1)] active:scale-[0.97]',
        active ? 'h-[248px] w-[248px] md:h-[280px] md:w-[280px]' : 'h-[188px] w-[188px] md:h-[208px] md:w-[208px]',
        className,
      )}
    >
      <span className={cn('absolute inset-0 overflow-hidden rounded-full', sealed ? 'bg-[radial-gradient(circle_at_30%_25%,#3f3f46,#18181b)]' : 'bg-black/60')}>
        {!failed ? (!src ? null :
          <video
            ref={videoRef}
            src={src}
            muted
            loop
            autoPlay={!sealed}
            playsInline
            preload="metadata"
            className={cn('h-full w-full object-cover transition-opacity duration-300', sealed && !active && 'opacity-0')}
            onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setDuration(d); }}
            onTimeUpdate={(e) => { const v = e.currentTarget; if (active && v.duration) setProgress(v.currentTime / v.duration); }}
            onEnded={toQuietLoop}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center px-6 text-center text-xs text-white/80">
            {t('dm.videoNoteFailed', { defaultValue: "This video note can't play" })}
          </span>
        )}
      </span>
      {sealed && !active && !failed ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-white">
          {loading ? <Loader2 className="h-8 w-8 animate-spin" /> : <Play className="h-9 w-9" fill="currentColor" />}
        </span>
      ) : null}
      {active ? (
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-[-5px] h-[calc(100%+10px)] w-[calc(100%+10px)] -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(255 255 255 / 0.95)" strokeWidth="2" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
        </svg>
      ) : null}
      <span className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[8px] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white" style={{ background: 'rgba(0,0,0,0.6)' }}>
        {duration ? formatNoteTime(left) : null}
        {!active && !sealed ? <Mute className="h-3 w-3" /> : null}
        {once ? <PlayOnceMark className="h-4 w-4" /> : null}
      </span>
    </button>
  );
}
