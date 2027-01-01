import { tapVibrate } from '@/lib/tap-vibration';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ChevronUp, Lock } from 'lucide-react';
import Mic from '@/components/ui/cut-icons/mic';
import VideoIcon from '@/components/ui/cut-icons/video';
import { LiveMicBars } from '@/components/app/audio/LiveMicBars';
import { createVoiceRecorder, voiceRecordingBlob } from '@/lib/voice-recording';
import { holdMicAudioSession } from '@/lib/audio-session';
import { formatNoteTime, pickVideoNoteMime, videoNoteFile, VIDEO_NOTE_SECONDS } from '@/lib/video-note';
import { cn } from '@/lib/utils';
import { PlayOnceMark } from './PlayOnce';

type NoteMode = 'voice' | 'video';
const MODE_KEY = 'riftn.chat.noteMode';
/** Held this long it records; shorter is a tap, which switches mic and camera. */
const HOLD_MS = 220;
/** Slide this far up while holding to keep recording hands-free. */
const LOCK_PX = 64;

function savedMode(): NoteMode {
  try { return localStorage.getItem(MODE_KEY) === 'video' ? 'video' : 'voice'; } catch { return 'voice'; }
}

/**
 * The chat's voice / video note button.
 *
 * Tap switches it between the mic and the camera (remembered). Hold records in
 * whichever it shows. Private voice notes wait for Send after release. Slide up to
 * lock it, then Send or Cancel when done. A keyboard press starts a locked
 * recording. A take that
 * reaches the limit stops there and waits for Send. Video notes record up to a
 * minute from the front camera and show
 * as a circle while recording, the way they show in the chat. With
 * `allowPlayOnce`, a locked recording has a dashed 1 next to Send: switched on,
 * the note can be played one time and is then gone for both people.
 */
export function NoteRecordButton({
  onVoice,
  onVideo,
  disabled,
  voiceMaxSeconds = 59,
  allowPlayOnce = false,
  confirmVoice = false,
  className,
  onRecordingChange,
}: {
  onVoice: (blob: Blob, duration: number, playOnce: boolean) => void;
  onVideo: (file: File, duration: number, playOnce: boolean) => void;
  disabled?: boolean;
  voiceMaxSeconds?: number;
  allowPlayOnce?: boolean;
  confirmVoice?: boolean;
  className?: string;
  /** Told when a voice note starts and when it ends. */
  onRecordingChange?: (recording: boolean) => void;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<NoteMode>(savedMode);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording'>('idle');
  const recordingChange = useRef(onRecordingChange);
  recordingChange.current = onRecordingChange;
  const [full, setFull] = useState(false);
  const recordingVoice = phase === 'recording' && mode === 'voice' && !full;
  useEffect(() => {
    if (!recordingVoice) return;
    recordingChange.current?.(true);
    return () => recordingChange.current?.(false);
  }, [recordingVoice]);
  const [locked, setLocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [playOnce, setPlayOnce] = useState(false);
  const playOnceRef = useRef(false);
  playOnceRef.current = allowPlayOnce && playOnce;
  const [stream, setStream] = useState<MediaStream | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const press = useRef<{ y: number; released: boolean } | null>(null);
  const lockedRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const releaseMic = useRef<(() => void) | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const sendOnStop = useRef(false);
  const review = useRef(false);
  /** A stopped take waits for Send or Cancel. */
  const waiting = useRef<((send: boolean) => void) | null>(null);
  const mounted = useRef(true);
  const recordingMode = useRef<NoteMode>('voice');
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const callbacks = useRef({ onVoice, onVideo });
  callbacks.current = { onVoice, onVideo };

  const reset = useCallback(() => {
    releaseMic.current?.();
    releaseMic.current = null;
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    recorderRef.current = null;
    waiting.current = null;
    review.current = false;
    sendOnStop.current = false;
    lockedRef.current = false;
    press.current = null;
    if (!mounted.current) return;
    setPhase('idle'); setLocked(false); setElapsed(0); setStream(null); setPlayOnce(false); setFull(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (holdTimer.current) clearTimeout(holdTimer.current);
      const recorder = recorderRef.current;
      if (recorder) {
        sendOnStop.current = false;
        try { if (recorder.state !== 'inactive') recorder.stop(); } catch { /* already stopped */ }
        recorder.stream.getTracks().forEach(track => track.stop());
      }
      releaseMic.current?.();
      releaseMic.current = null;
      if (tick.current) clearInterval(tick.current);
    };
  }, []);

  useEffect(() => {
    const video = previewRef.current;
    if (video && stream && recordingMode.current === 'video') {
      video.srcObject = stream;
      void video.play().catch(() => {});
    }
  }, [stream, phase]);

  const finish = useCallback((send: boolean) => {
    if (waiting.current) { waiting.current(send); return; }
    const recorder = recorderRef.current;
    if (!recorder) return;
    sendOnStop.current = send;
    try { if (recorder.state !== 'inactive') recorder.stop(); else reset(); } catch { reset(); }
  }, [reset]);

  const start = useCallback(async (lockNow: boolean) => {
    if (recorderRef.current || phase !== 'idle') return;
    const kind = mode;
    recordingMode.current = kind;
    lockedRef.current = lockNow;
    setLocked(lockNow);
    setPhase('starting');
    let media: MediaStream | null = null;
    try {
      releaseMic.current = holdMicAudioSession();
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      media = await navigator.mediaDevices.getUserMedia(kind === 'video'
        ? { audio, video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 }, aspectRatio: { ideal: 1 } } }
        : { audio });
      // Let go before the camera or mic was ready: nothing to record.
      if (!mounted.current || (!lockedRef.current && press.current?.released !== false)) {
        media.getTracks().forEach(track => track.stop());
        reset();
        return;
      }
      let recorder: MediaRecorder;
      if (kind === 'voice') recorder = createVoiceRecorder(media);
      else {
        const mimeType = pickVideoNoteMime();
        recorder = new MediaRecorder(media, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 1_000_000, audioBitsPerSecond: 64_000 });
      }
      recorderRef.current = recorder;
      chunks.current = [];
      const max = kind === 'video' ? VIDEO_NOTE_SECONDS : voiceMaxSeconds;
      let atLimit = false;
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.current.push(e.data); };
      recorder.onstop = () => {
        const seconds = Math.min((Date.now() - startedAt.current) / 1000, max);
        recorder.stream.getTracks().forEach(track => track.stop());
        // A stopped note can stay in review while the user listens to another.
        releaseMic.current?.();
        releaseMic.current = null;
        const parts = chunks.current;
        chunks.current = [];
        const deliver = (send: boolean) => {
          const once = playOnceRef.current;
          reset();
          if (!send || !mounted.current || seconds <= 0.7 || !parts.length) return;
          const duration = Math.round(seconds * 10) / 10;
          if (kind === 'voice') callbacks.current.onVoice(voiceRecordingBlob(parts, recorder.mimeType), duration, once);
          else callbacks.current.onVideo(videoNoteFile(parts, recorder.mimeType), duration, once);
        };
        if (review.current && mounted.current && seconds > 0.7 && parts.length) {
          waiting.current = deliver;
          setElapsed(seconds);
          setLocked(true);
          setFull(true);
        } else if (atLimit && mounted.current) waiting.current = deliver;
        else deliver(sendOnStop.current);
      };
      recorder.onerror = () => { sendOnStop.current = false; try { recorder.stop(); } catch { reset(); } };
      startedAt.current = Date.now();
      recorder.start(250);
      setStream(media);
      setPhase('recording');
      tick.current = setInterval(() => {
        const s = Math.min((Date.now() - startedAt.current) / 1000, max);
        if (mounted.current) setElapsed(s);
        if (s < max || atLimit) return;
        // Never send by itself: stop, and leave Send and Cancel on screen.
        atLimit = true;
        if (tick.current) clearInterval(tick.current);
        lockedRef.current = true;
        setLocked(true);
        setFull(true);
        finish(false);
      }, 100);
      try { tapVibrate(12); } catch { /* no vibration */ }
    } catch (error) {
      media?.getTracks().forEach(track => track.stop());
      reset();
      console.warn('Note recording failed', error);
      toast.error(kind === 'video'
        ? t('dm.videoNoteNoCamera', { defaultValue: "Couldn't use your camera" })
        : t('copy.a754a5c36acf', { defaultValue: 'Could not access microphone' }));
    }
  }, [mode, phase, reset, finish, voiceMaxSeconds, t]);

  const switchMode = () => {
    const next: NoteMode = mode === 'voice' ? 'video' : 'voice';
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* private window */ }
    toast(next === 'video'
      ? t('dm.videoNoteMode', { defaultValue: 'Video note: hold to record' })
      : t('dm.voiceNoteMode', { defaultValue: 'Voice note: hold to record' }), { id: 'note-mode', duration: 1600 });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || phase !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    press.current = { y: e.clientY, released: false };
    holdTimer.current = setTimeout(() => { holdTimer.current = null; void start(false); }, HOLD_MS);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.released || lockedRef.current || phase === 'idle') return;
    if (p.y - e.clientY > LOCK_PX) {
      lockedRef.current = true;
      setLocked(true);
      try { tapVibrate(8); } catch { /* no vibration */ }
    }
  };
  const onPointerUp = () => {
    const p = press.current;
    if (!p) return;
    p.released = true;
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
      press.current = null;
      switchMode();
      return;
    }
    if (phase !== 'recording' || lockedRef.current) return;
    if (confirmVoice && recordingMode.current === 'voice') {
      if (tick.current) clearInterval(tick.current);
      lockedRef.current = true;
      review.current = true;
      finish(false);
    } else finish(true);
  };
  const onPointerCancel = () => {
    if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
    if (press.current) press.current.released = true;
    if (phase === 'recording' && !lockedRef.current) finish(false);
  };
  // Keyboard: Enter or Space starts a locked recording (Send / Cancel to finish).
  const onClick = (e: React.MouseEvent) => {
    if (e.detail !== 0 || disabled || phase !== 'idle') return;
    void start(true);
  };

  const max = recordingMode.current === 'video' ? VIDEO_NOTE_SECONDS : voiceMaxSeconds;
  const R = 48;
  const C = 2 * Math.PI * R;
  const Icon = mode === 'video' ? VideoIcon : Mic;
  const label = mode === 'video'
    ? t('dm.videoNoteButton', { defaultValue: 'Video note. Hold to record, tap for voice' })
    : t('dm.voiceNoteButton', { defaultValue: 'Voice note. Hold to record, tap for video' });

  const controls = locked ? (
    <div className="pointer-events-auto relative flex items-center gap-2">
      {allowPlayOnce && playOnce ? (
        <span role="status" className={cn('absolute right-0 whitespace-nowrap rounded-[8px] border border-white/10 bg-[rgb(18_18_22/0.94)] px-2.5 py-1 text-xs font-semibold text-white motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200', recordingMode.current === 'video' ? 'left-0 top-full mx-auto mt-3 w-fit' : 'bottom-[calc(100%+56px)]')}>
          {t('dm.playOnce.on', { defaultValue: 'Play once: on' })}
        </span>
      ) : null}
      <button type="button" onClick={() => finish(false)} className="h-[42px] rounded-[10px] border border-white/10 bg-white/[0.08] px-4 text-sm font-semibold text-white active:scale-[0.97]">
        {t('common.cancel', { defaultValue: 'Cancel' })}
      </button>
      {allowPlayOnce ? (
        <button
          type="button"
          data-play-once
          aria-pressed={playOnce}
          aria-label={t('dm.playOnce.button', { defaultValue: 'Play once' })}
          title={t('dm.playOnce.button', { defaultValue: 'Play once' })}
          onClick={() => { setPlayOnce(on => !on); try { tapVibrate(8); } catch { /* no vibration */ } }}
          className={cn('relative flex h-[42px] w-[42px] items-center justify-center rounded-[10px] border transition-colors duration-200 active:scale-[0.97] after:absolute after:-inset-px',
            playOnce ? 'border-transparent bg-white text-zinc-950' : 'border-white/10 bg-white/[0.08] text-white')}
        >
          <PlayOnceMark className="h-[22px] w-[22px]" />
        </button>
      ) : null}
      <button type="button" onClick={() => finish(true)} className="h-[42px] rounded-[10px] bg-white px-5 text-sm font-semibold text-zinc-950 active:scale-[0.97]">
        {t('dm.send', { defaultValue: 'Send' })}
      </button>
    </div>
  ) : (
    <div className="flex flex-col items-center gap-1 text-xs font-medium text-white/80">
      <span className="flex items-center gap-1"><ChevronUp className="h-3.5 w-3.5" /><Lock className="h-3 w-3" />{t('dm.noteSlideToLock', { defaultValue: 'Slide up to lock' })}</span>
      {(!confirmVoice || recordingMode.current === 'video') && (
        <span className="text-white/60">{t('dm.noteReleaseToSend', { defaultValue: 'Let go to send' })}</span>
      )}
    </div>
  );

  const overlay = phase === 'idle' || typeof document === 'undefined' ? null : createPortal(
    recordingMode.current === 'video' ? (
      <div data-keep-dark data-note-recording="video" className="pointer-events-none fixed inset-0 z-[90] flex flex-col items-center justify-center gap-5 bg-black/70 px-4 backdrop-blur-md">
        <div className="relative h-[min(72vw,300px)] w-[min(72vw,300px)]">
          <div className="absolute inset-0 overflow-hidden rounded-full bg-black">
            <video ref={previewRef} muted playsInline autoPlay className="h-full w-full scale-x-[-1] object-cover" />
          </div>
          <svg viewBox="0 0 100 100" className="absolute inset-[-6px] h-[calc(100%+12px)] w-[calc(100%+12px)] -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(255 255 255 / 0.18)" strokeWidth="1.6" />
            <circle cx="50" cy="50" r={R} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, elapsed / max))} />
          </svg>
        </div>
        <div className="flex items-center gap-2 rounded-[8px] bg-white/[0.08] px-3 py-1.5 text-sm font-semibold tabular-nums text-white">
          {full ? null : <span className="h-2 w-2 rounded-full bg-red-500" />}
          {formatNoteTime(elapsed)}
        </div>
        {controls}
      </div>
    ) : (
      <div data-keep-dark data-note-recording="voice" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-[90] flex justify-center px-4">
        <div className="flex max-w-full flex-col items-center gap-3 rounded-[16px] border border-white/10 bg-[rgb(18_18_22/0.86)] px-4 py-3 shadow-[0_10px_30px_rgb(0_0_0/0.45)] backdrop-blur-xl">
          <div className="flex items-center gap-2 text-white">
            {full ? null : <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />}
            <span className="text-sm tabular-nums">{formatNoteTime(elapsed)}</span>
            {full ? null : <LiveMicBars stream={stream} className="h-[22px] w-32" />}
          </div>
          {controls}
        </div>
      </div>
    ),
    document.body,
  );

  return (
    <>
      <button
        type="button"
        data-note-button={mode}
        aria-label={label}
        title={label}
        disabled={disabled}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClick={onClick}
        onContextMenu={(e) => e.preventDefault()}
        style={{ touchAction: 'none', WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
        className={cn('relative flex items-center justify-center disabled:opacity-45', phase !== 'idle' && 'scale-110', className ?? 'h-8 w-8 rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-zinc-700 [@media(hover:hover)]:hover:text-white')}
      >
        <Icon className="h-5 w-5" />
      </button>
      {overlay}
    </>
  );
}
