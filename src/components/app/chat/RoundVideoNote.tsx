import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Mute from '@/components/ui/cut-icons/mute';
import { formatNoteTime } from '@/lib/video-note';
import { cn } from '@/lib/utils';

/**
 * A round video note in a chat. It loops silently while on screen; a tap
 * plays it from the start with sound, a little bigger, with a ring that fills
 * as it plays. Tap again to pause; at the end it goes back to the quiet loop.
 */
export function RoundVideoNote({ src, className }: { src: string; className?: string }) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  // Only loop while on screen, so a long chat doesn't decode every note at once.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!videoRef.current) return;
      if (entry.isIntersecting) { if (videoRef.current.muted) void videoRef.current.play().catch(() => {}); }
      else videoRef.current.pause();
    }, { threshold: 0.4 });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  const toQuietLoop = () => {
    const video = videoRef.current;
    setActive(false); setPaused(false); setProgress(0);
    if (!video) return;
    video.muted = true; video.loop = true;
    video.currentTime = 0;
    void video.play().catch(() => {});
  };

  const onTap = () => {
    const video = videoRef.current;
    if (!video || failed) return;
    if (!active) {
      setActive(true); setPaused(false);
      video.loop = false; video.muted = false;
      video.currentTime = 0;
      void video.play().catch(() => { video.muted = true; void video.play().catch(() => {}); });
      return;
    }
    if (video.paused) { void video.play().catch(() => {}); setPaused(false); }
    else { video.pause(); setPaused(true); }
  };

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
      <span className="absolute inset-0 overflow-hidden rounded-full bg-black/60">
        {!failed ? (
          <video
            ref={videoRef}
            src={src}
            muted
            loop
            autoPlay
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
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
      {active ? (
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-[-5px] h-[calc(100%+10px)] w-[calc(100%+10px)] -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(255 255 255 / 0.95)" strokeWidth="2" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
        </svg>
      ) : null}
      <span className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[8px] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white" style={{ background: 'rgba(0,0,0,0.6)' }}>
        {duration ? formatNoteTime(left) : null}
        {!active ? <Mute className="h-3 w-3" /> : null}
      </span>
    </button>
  );
}
