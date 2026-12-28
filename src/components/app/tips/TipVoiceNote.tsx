/**
 * The line of a live gift, said by the sender.
 *
 * One control in three states: a button that starts recording, the recording
 * itself with its level and the time left, then the clip to play back or
 * throw away. It only holds the clip; the sheet that sends the gift uploads it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Mic from '@/components/ui/cut-icons/mic';
import Play from '@/components/ui/cut-icons/play';
import Pause from '@/components/ui/cut-icons/pause';
import Close from '@/components/ui/cut-icons/close';
import { LiveMicBars } from '@/components/app/audio/LiveMicBars';
import { createVoiceRecorder, voiceRecordingBlob } from '@/lib/voice-recording';
import type { TipVoiceClip } from '@/lib/live/tip-voice';

const clock = (seconds: number) => `0:${String(Math.max(0, Math.round(seconds))).padStart(2, '0')}`;

const QUIET = 'inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-white/80 transition-colors [@media(hover:hover)]:hover:bg-white/10 disabled:opacity-45';
const ROUND = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 transition-colors [@media(hover:hover)]:hover:bg-white/10 disabled:opacity-45';

export default function TipVoiceNote({ clip, onClip, maxSeconds, disabled }: {
  clip: TipVoiceClip | null;
  onClip: (next: TipVoiceClip | null) => void;
  maxSeconds: number;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const starting = useRef(false);
  const mounted = useRef(true);
  const player = useRef<HTMLAudioElement | null>(null);
  const deliver = useRef(onClip);
  deliver.current = onClip;

  const stopTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopTimer();
      const live = recorder.current;
      if (live) {
        live.onstop = null;
        if (live.state !== 'inactive') live.stop();
        live.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // A preview still playing is cut when its clip goes or the sheet moves on.
  useEffect(() => {
    const el = player.current;
    return () => el?.pause();
  }, [clip]);

  const start = useCallback(async () => {
    if (starting.current || recorder.current) return;
    starting.current = true;
    let mic: MediaStream | undefined;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!mounted.current) {
        mic.getTracks().forEach((track) => track.stop());
        return;
      }
      const rec = createVoiceRecorder(mic);
      recorder.current = rec;
      chunks.current = [];
      startedAt.current = Date.now();
      rec.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data);
      };
      const end = (keep: boolean) => {
        stopTimer();
        rec.stream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        if (!mounted.current) return;
        setStream(null);
        setElapsed(0);
        if (!keep) return;
        const seconds = Math.min(maxSeconds, (Date.now() - startedAt.current) / 1000);
        const blob = voiceRecordingBlob(chunks.current, rec.mimeType);
        if (blob.size > 0 && seconds > 0.5) deliver.current({ blob, url: URL.createObjectURL(blob), seconds: Math.round(seconds * 10) / 10 });
      };
      rec.onstop = () => end(true);
      rec.onerror = () => {
        rec.onstop = null;
        end(false);
        toast.error(t('copy.a754a5c36acf', { defaultValue: 'Could not access microphone' }));
      };
      rec.start(100);
      setStream(mic);
      timer.current = setInterval(() => {
        const seconds = (Date.now() - startedAt.current) / 1000;
        setElapsed(seconds);
        if (seconds >= maxSeconds && rec.state === 'recording') rec.stop();
      }, 100);
    } catch {
      mic?.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      toast.error(t('copy.a754a5c36acf', { defaultValue: 'Could not access microphone' }));
    } finally {
      starting.current = false;
    }
  }, [maxSeconds, t]);

  const stop = () => {
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
  };

  const remove = () => {
    player.current?.pause();
    setPlaying(false);
    if (clip) URL.revokeObjectURL(clip.url);
    onClip(null);
  };

  const togglePlay = () => {
    const el = player.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => setPlaying(false));
    else el.pause();
  };

  if (stream) {
    return (
      <div data-tip-voice="recording" className="flex h-8 min-w-0 items-center gap-2 text-xs text-white/80">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" />
        <span className="shrink-0 tabular-nums">{clock(elapsed)} / {clock(maxSeconds)}</span>
        <LiveMicBars stream={stream} className="h-[18px] w-16 text-white/70" />
        <button type="button" onClick={stop} data-tip-voice-stop className={QUIET}>
          <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-red-500" />
          {t('liveGift.voiceStop', 'Stop')}
        </button>
      </div>
    );
  }

  if (clip) {
    return (
      <div data-tip-voice="recorded" className="-ml-1.5 flex h-8 min-w-0 items-center gap-0.5 text-xs text-white/80">
        <audio
          ref={player}
          src={clip.url}
          preload="auto"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          className="hidden"
        />
        <button type="button" onClick={togglePlay} disabled={disabled} aria-label={playing ? t('common.pause', 'Pause') : t('common.play', 'Play')} className={ROUND}>
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <span className="min-w-0 truncate font-medium text-white">{t('liveGift.voiceNote', 'Your voice')}</span>
        <span className="shrink-0 pl-1 tabular-nums text-white/60">{clock(clip.seconds)}</span>
        <button type="button" onClick={remove} disabled={disabled} data-tip-voice-remove aria-label={t('liveGift.voiceRemove', 'Remove recording')} className={ROUND}>
          <Close className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button type="button" onClick={() => void start()} disabled={disabled} data-tip-voice="idle" className={`-ml-1.5 ${QUIET}`}>
      <Mic className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{t('liveGift.voiceRecord', 'Record your voice')}</span>
    </button>
  );
}
