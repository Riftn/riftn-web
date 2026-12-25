import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw, RotateCw } from 'lucide-react';
import Play from '@/components/ui/cut-icons/play';
import Pause from '@/components/ui/cut-icons/pause';
import { decodeAudioWaveform } from '@/components/app/audio/visualizer-styles';
import { formatDuration } from '@/lib/feed-utils';
import { galleryIndex, rememberGalleryIndex } from '@/lib/media-presentation';
import { cn } from '@/lib/utils';
import './shorts-audio-stage.css';

const SKIP = 15;
const WAVE_BARS = 46;
const LOOKS = 3;
const hold = (event: { stopPropagation: () => void }) => event.stopPropagation();

/** Loud songs come out as one flat block: spread the wave between its own quietest and loudest bar. */
function stretch(bars: number[]): number[] {
  const low = Math.min(...bars), range = Math.max(...bars) - low;
  return range > 0.01 ? bars.map(bar => 0.12 + 0.88 * ((bar - low) / range) ** 1.5) : bars;
}

/**
 * An audio post as a slide: a spinning record, and one swipe sideways each the
 * song's wave and its cover. All three draw the slide's own player, so changing
 * the look never touches the sound.
 */
export function ShortsAudioStage({ id, cover, artist, audioUrl, mediaRef, isActive, silent, onToggle }: {
  id: string;
  cover: string;
  artist: string;
  audioUrl: string;
  mediaRef: RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  silent: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const key = `audio:${id}`;
  const clip = useId();
  const [look, setLook] = useState(() => galleryIndex(key));
  const [clock, setClock] = useState({ at: 0, total: 0, playing: false });
  const [peaks, setPeaks] = useState<number[]>([]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const wheel = useRef(0);
  const dragging = useRef(false);

  // The player element can be swapped by a handoff, so it is read, not listened to.
  useEffect(() => {
    const read = () => {
      const media = mediaRef.current;
      if (!media) return;
      const next = { at: media.currentTime || 0, total: Number.isFinite(media.duration) ? media.duration : 0, playing: !media.paused };
      setClock(was => (was.at === next.at && was.total === next.total && was.playing === next.playing ? was : next));
    };
    read();
    if (!isActive) return;
    const timer = setInterval(read, 250);
    return () => clearInterval(timer);
  }, [isActive, mediaRef]);

  // The wave needs the whole song read, so only once somebody is near it.
  useEffect(() => {
    if (!isActive || look !== 1 || peaks.length) return;
    let live = true;
    void decodeAudioWaveform(audioUrl, WAVE_BARS, bars => { if (live) setPeaks(stretch(bars)); });
    return () => { live = false; };
  }, [isActive, look, peaks.length, audioUrl]);

  const step = (delta: number) => setLook(was => {
    const next = Math.max(0, Math.min(LOOKS - 1, was + delta));
    rememberGalleryIndex(key, next);
    return next;
  });
  const seek = (seconds: number) => {
    const media = mediaRef.current;
    if (!media || !Number.isFinite(media.duration)) return;
    media.currentTime = Math.max(0, Math.min(media.duration - 0.1, seconds));
    setClock(was => ({ ...was, at: media.currentTime }));
  };
  const seekTo = (event: ReactPointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    seek(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * clock.total);
  };

  const played = clock.total ? Math.min(1, clock.at / clock.total) : 0;
  const sounding = clock.playing && !silent;
  /** The looks out of view take no focus or taps (`inert` needs the empty string here). */
  const offstage = (at: number) => (at === look ? {} : { 'aria-hidden': true, inert: '' });
  const times = <><span>{formatDuration(Math.floor(clock.at))}</span><span>{formatDuration(Math.floor(clock.total))}</span></>;
  const controls = (
    <div className="shorts-audio-controls" onPointerDown={hold} onPointerUp={hold} onClick={hold}>
      <button type="button" aria-label={t('audioPost.back15')} onClick={() => seek(clock.at - SKIP)}><RotateCcw /><b>{SKIP}</b></button>
      <button type="button" data-main aria-label={sounding ? t('audioPost.pause') : t('audioPost.play')} onClick={onToggle}>{sounding ? <Pause /> : <Play />}</button>
      <button type="button" aria-label={t('audioPost.forward15')} onClick={() => seek(clock.at + SKIP)}><RotateCw /><b>{SKIP}</b></button>
    </div>
  );

  return (
    <div className="shorts-audio-stage" data-shorts-photos data-keep-dark
      data-swipe-prev={look > 0 || undefined} data-swipe-next={look < LOOKS - 1 || undefined} tabIndex={0} role="group" aria-label={t('audioPost.untitled')}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault(); event.stopPropagation(); step(event.key === 'ArrowRight' ? 1 : -1);
      }}
      onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={event => {
        const from = start.current;
        start.current = null;
        if (!from) return;
        const x = event.clientX - from.x, y = event.clientY - from.y;
        if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.25) step(x < 0 ? 1 : -1);
      }}
      onPointerCancel={() => { start.current = null; }}
      onWheel={event => {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
        if (event.timeStamp - wheel.current > 250 && Math.abs(event.deltaX) > 8) step(event.deltaX > 0 ? 1 : -1);
        wheel.current = event.timeStamp;
      }}>
      <img src={cover} alt="" aria-hidden draggable={false} className="shorts-audio-backdrop" />
      <div className="shorts-audio-area">
        <div className="shorts-audio-track" style={{ '--look': look } as CSSProperties}>
          <section {...offstage(0)}>
            <div className="shorts-audio-disc">
              <svg viewBox="0 0 272 272" aria-hidden>
                <clipPath id={clip}><circle cx="136" cy="136" r="127" /></clipPath>
                <circle cx="136" cy="136" r="127" fill="#0b0b0d" />
                {Array.from({ length: 11 }, (_, i) => <circle key={i} cx="136" cy="136" r={66 + i * 5.7} fill="none" stroke="#fff" strokeOpacity={i % 3 ? 0.06 : 0.13} />)}
                <g clipPath={`url(#${clip})`} fill="#fff" opacity="0.07"><path d="M136 136 54 0h62z" /><path d="M136 136 218 272h-62z" /></g>
                <circle cx="136" cy="136" r="133" fill="none" stroke="#fff" strokeOpacity="0.2" strokeWidth="4" />
                <circle cx="136" cy="136" r="133" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" pathLength="1"
                  strokeDasharray={`${played} 2`} opacity={played ? 1 : 0} transform="rotate(-90 136 136)" />
              </svg>
              <img src={cover} alt="" draggable={false} data-spin={clock.playing && isActive ? '' : undefined} />
              <i />
            </div>
            <div className="shorts-audio-time" data-one><span>{formatDuration(Math.floor(clock.at))}</span><span>/ {formatDuration(Math.floor(clock.total))}</span></div>
            {controls}
          </section>
          <section {...offstage(1)}>
            <div className="shorts-audio-wide">
              <div className="shorts-audio-name"><img src={cover} alt="" draggable={false} /><strong>{artist}</strong></div>
              <div className="shorts-audio-wave" aria-hidden>
                {Array.from({ length: WAVE_BARS }, (_, i) => <i key={i} data-played={i < played * WAVE_BARS ? '' : undefined} style={{ height: `${8 + (peaks[i] ?? 0) * 92}%` }} />)}
              </div>
              <div className="shorts-audio-time">{times}</div>
            </div>
            {controls}
          </section>
          <section {...offstage(2)}>
            <img src={cover} alt="" draggable={false} className="shorts-audio-cover" />
            <div className="shorts-audio-wide" data-cover>
              <div className="shorts-audio-line" data-no-swipe
                onPointerDown={event => { event.stopPropagation(); dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); seekTo(event); }}
                onPointerMove={event => { if (dragging.current) { event.stopPropagation(); seekTo(event); } }}
                onPointerUp={event => { event.stopPropagation(); dragging.current = false; }}
                onPointerCancel={() => { dragging.current = false; }}
                onClick={hold}>
                <span style={{ width: `${played * 100}%` }} />
              </div>
              <div className="shorts-audio-time">{times}</div>
            </div>
            {controls}
          </section>
        </div>
        <div className="shorts-audio-dots" aria-hidden>{Array.from({ length: LOOKS }, (_, i) => <i key={i} className={cn(i === look && 'on')} />)}</div>
      </div>
    </div>
  );
}
