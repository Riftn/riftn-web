/**
 * The clip editor: trim, title, cut, post.
 *
 * One sheet for both ways a clip starts. A viewer's Clip button opens it on a
 * row that is still grabbing the last minute of the live stream (or straight
 * on the replay); the streamer's Highlights panel opens it on an auto-cut
 * moment. Either way it walks the same states the row does — capturing,
 * draft, rendering, ready, posted — polling the function between them.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { Loader2, Play, Volume2, VolumeX } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { useAuth } from '@/contexts/AuthContext';
import { useQuietPage } from '@/hooks/use-quiet-page';
import { errorLine } from '@/lib/error-line';
import {
  CLIP_MAX_S, CLIP_MIN_S, CLIP_WAIT_MS, liveClipLink, postLiveClip, renderLiveClip, resumeLiveClip, waitForClip, type LiveClip,
} from '@/lib/api/live-clips';

interface Props {
  clip: LiveClip | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Told about every state the clip reaches, so a list can refresh. */
  onChange?: (clip: LiveClip) => void;
  /** Why the first request failed, while there is no clip yet. */
  startError?: string | null;
  /** Start the clip over: a fresh grab of the stream. */
  onRetry?: () => void;
}

const fmt = (s: number) => {
  const total = Math.max(0, Math.round(s));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/** 4.1 - 1.1 is 2.9999999999999996: compare lengths with a little slack. */
const LENGTH_SLACK = 1e-6;

/** Keep [start, end] inside the window and 3-60 s long, moving the side that was not dragged. */
export function clampRange(start: number, end: number, lo: number, hi: number, moved: 'start' | 'end'): [number, number] {
  let s = Math.max(lo, Math.min(start, hi));
  let e = Math.max(lo, Math.min(end, hi));
  if (moved === 'start') {
    if (e - s < CLIP_MIN_S) e = Math.min(hi, s + CLIP_MIN_S);
    if (e - s > CLIP_MAX_S) e = s + CLIP_MAX_S;
    if (e - s < CLIP_MIN_S) s = Math.max(lo, e - CLIP_MIN_S);
  } else {
    if (e - s < CLIP_MIN_S) s = Math.max(lo, e - CLIP_MIN_S);
    if (e - s > CLIP_MAX_S) s = e - CLIP_MAX_S;
    if (e - s < CLIP_MIN_S) e = Math.min(hi, s + CLIP_MIN_S);
  }
  // Round to a tenth, then clamp again: rounding a window edge such as
  // 59.85 up to 59.9 would put the pick past the server's window.
  const r = (v: number) => Math.round(v * 10) / 10;
  const roundedStart = Math.max(lo, r(s));
  const roundedEnd = Math.min(hi, r(e));
  const roundedLength = roundedEnd - roundedStart;
  if (roundedLength < CLIP_MIN_S - LENGTH_SLACK || roundedLength > CLIP_MAX_S + LENGTH_SLACK) return [s, e];
  return [roundedStart, roundedEnd];
}

/** The grabbed stretch, looping inside the pick. Tap to pause; its own sound button. */
function TrimPreview({ src, start, end, videoRef }: { src: string; start: number; end: number; videoRef: React.RefObject<HTMLVideoElement> }) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const pick = useRef({ start, end });
  pick.current = { start, end };

  const play = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      await v.play();
    } catch (e) {
      // The grab took a few seconds, so the tap that asked for it no longer
      // counts: Safari then only starts a silent video.
      if ((e as Error)?.name !== 'NotAllowedError' || v.muted) return;
      v.muted = true;
      setMuted(true);
      await v.play().catch(() => undefined);
    }
  }, [videoRef]);

  const loop = (v: HTMLVideoElement) => {
    if (v.currentTime < pick.current.start - 0.3 || v.currentTime > pick.current.end) v.currentTime = pick.current.start;
  };

  return (
    <div data-on-media className="relative overflow-hidden rounded-lg bg-black">
      <video
        ref={videoRef}
        src={src}
        className="aspect-video w-full object-contain"
        playsInline
        preload="auto"
        muted={muted}
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = pick.current.start;
          void play();
        }}
        onTimeUpdate={(e) => loop(e.currentTarget)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        // The pick usually runs to the last frame, where the video stops by itself.
        onEnded={(e) => {
          e.currentTarget.currentTime = pick.current.start;
          void play();
        }}
        onClick={(e) => (e.currentTarget.paused ? void play() : e.currentTarget.pause())}
      />
      {!playing && (
        <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-white">
          <MediaControlIcon icon={Play} size={40} />
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          const v = videoRef.current;
          if (!v) return;
          v.muted = !muted;
          setMuted(!muted);
        }}
        aria-label={muted ? t('stages.unmute', 'Unmute') : t('stages.mute', 'Mute')}
        className="absolute bottom-0 right-0 flex h-11 w-11 items-center justify-center text-white"
      >
        <MediaControlIcon icon={muted ? VolumeX : Volume2} />
      </button>
    </div>
  );
}

export function ClipEditorSheet({ clip: initial, open, onOpenChange, onChange, startError, onRetry }: Props) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [clip, setClip] = useState<LiveClip | null>(initial);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped by Retry while the clip is still cutting, to wait for it again.
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const update = useCallback((next: LiveClip) => {
    setClip(next);
    onChange?.(next);
  }, [onChange]);

  useEffect(() => {
    setClip(initial);
    setError(null);
    if (initial) {
      setTitle(initial.title || initial.streamTitle || '');
      const lo = initial.windowStart;
      const hi = initial.windowEnd;
      setRange(clampRange(initial.start ?? Math.max(lo, hi - 30), initial.end ?? hi, lo, hi, 'end'));
    }
  }, [initial]);

  // Wait out the worker: the grab, then the render.
  const status = clip?.status;
  const clipId = clip?.id;
  useEffect(() => {
    if (!open || !clipId || (status !== 'capturing' && status !== 'rendering')) return;
    const controller = new AbortController();
    waitForClip(clipId, status, { signal: controller.signal, timeoutMs: CLIP_WAIT_MS[status] })
      .then((next) => {
        // Closed or started over while the answer was on its way.
        if (controller.signal.aborted) return;
        update(next);
        if (next.status === 'draft' && status === 'capturing') {
          setRange(clampRange(next.start ?? 0, next.end ?? next.windowEnd, next.windowStart, next.windowEnd, 'end'));
        }
        if (next.status === 'draft' && status === 'rendering' && next.error) setError(next.error);
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(errorLine(e));
      });
    return () => controller.abort();
  }, [open, clipId, status, update, attempt]);

  const [start, end] = range;
  useQuietPage(open && (status === 'draft' || status === 'ready'), bodyRef);

  const seekTo = (s: number) => {
    const v = videoRef.current;
    if (v && Number.isFinite(s)) v.currentTime = s;
  };

  const onRange = (values: number[]) => {
    const [s, e] = values;
    const moved = s !== range[0] ? 'start' : 'end';
    const next = clampRange(s, e, clip!.windowStart, clip!.windowEnd, moved);
    setRange(next);
    seekTo(moved === 'start' ? next[0] : Math.max(next[0], next[1] - 2));
  };

  const make = async () => {
    if (!clip) return;
    setBusy(true);
    setError(null);
    try {
      update(await renderLiveClip(clip.id, start, end, title));
    } catch (e) {
      setError(errorLine(e));
    } finally {
      setBusy(false);
    }
  };

  const post = async () => {
    if (!clip || !walletAddress) return;
    setBusy(true);
    setError(null);
    try {
      const done = await postLiveClip(clip, walletAddress);
      update(done);
      toast.success(t('liveClips.posted', 'Clip posted to Shorts'));
    } catch (e) {
      setError(errorLine(e));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!clip) return;
    try {
      await navigator.clipboard.writeText(liveClipLink(clip));
      toast.success(t('liveClips.linkCopied', 'Link copied'));
    } catch {
      toast.error(t('liveClips.copyFailed', 'Could not copy the link'));
    }
  };

  const waiting = (label: string) => (
    <div className="flex flex-col items-center gap-3 py-10 text-sm text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin" />
      <p>{label}</p>
    </div>
  );

  const retry = () => {
    setError(null);
    if (clip?.status === 'rendering') {
      // Starts the cut again if the server lost it; waits on if it is still going.
      void resumeLiveClip(clip.id, start, end, title)
        .then((next) => {
          update(next);
          setAttempt((n) => n + 1);
        })
        .catch((e: Error) => setError(errorLine(e)));
    } else if (clip?.status === 'capturing' && !onRetry) setAttempt((n) => n + 1);
    else onRetry?.();
  };
  const canRetry = !!onRetry || clip?.status === 'rendering' || clip?.status === 'capturing';
  // Never a spinner with no end: a failed start, a grab or cut that ran out of
  // time, or a failed grab all land here with a way to try again.
  const stuck = !clip ? !!startError : (clip.status === 'capturing' || clip.status === 'rendering') && !!error;
  const failedPanel = (reason?: string | null) => (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-sm font-medium">{t('liveClips.failed', 'This clip could not be made.')}</p>
      {reason && <p className="text-xs text-muted-foreground">{reason}</p>}
      {canRetry && (
        <Button variant="secondary" onClick={retry}>{t('common.retry')}</Button>
      )}
    </div>
  );

  let body: React.ReactNode = null;
  if (stuck) body = failedPanel(clip ? error : startError);
  else if (!clip) body = waiting(t('liveClips.starting', 'Starting your clip…'));
  else if (clip.status === 'capturing') body = waiting(t('liveClips.capturing', 'Grabbing the last minute of the stream…'));
  else if (clip.status === 'rendering') body = waiting(t('liveClips.rendering', 'Cutting your clip. This can take a few minutes…'));
  else if (clip.status === 'failed') body = failedPanel(clip.error);
  else if (clip.status === 'dismissed') {
    body = <p className="py-8 text-center text-sm text-muted-foreground">{clip.error || t('liveClips.failed', 'This clip could not be made.')}</p>;
  } else if (clip.status === 'draft' && clip.sourceUrl) {
    const length = end - start;
    body = (
      <div className="space-y-4">
        <TrimPreview key={clip.sourceUrl} src={clip.sourceUrl} start={start} end={end} videoRef={videoRef} />
        <div>
          <SliderPrimitive.Root
            className="relative flex w-full touch-none select-none items-center py-3"
            min={clip.windowStart}
            max={clip.windowEnd}
            step={0.1}
            value={[start, end]}
            onValueChange={onRange}
            minStepsBetweenThumbs={CLIP_MIN_S * 10}
          >
            <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-foreground/15">
              <SliderPrimitive.Range className="absolute h-full rounded-full bg-foreground" />
            </SliderPrimitive.Track>
            {[t('liveClips.trimStart', 'Clip start'), t('liveClips.trimEnd', 'Clip end')].map((label) => (
              <SliderPrimitive.Thumb
                key={label}
                aria-label={label}
                className="relative block h-5 w-5 rounded-full before:absolute before:-inset-3 before:content-[''] border-2 border-foreground bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            ))}
          </SliderPrimitive.Root>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{fmt(start)}</span>
            <span className="font-medium text-foreground">
              {t('liveClips.length', '{{seconds}}s clip', { seconds: Math.round(length) })}
            </span>
            <span>{fmt(end)}</span>
          </div>
        </div>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, 100))}
          placeholder={t('liveClips.titlePlaceholder', 'Give your clip a title')}
          aria-label={t('liveClips.titleLabel', 'Clip title')}
        />
        <Button className="w-full" onClick={make} disabled={busy || length < CLIP_MIN_S - LENGTH_SLACK || length > CLIP_MAX_S + LENGTH_SLACK}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('liveClips.make', 'Make clip')}
        </Button>
      </div>
    );
  } else if (clip.status === 'ready' && clip.videoUrl) {
    body = (
      <div className="space-y-4">
        <video
          src={clip.videoUrl}
          poster={clip.posterUrl ?? undefined}
          className="mx-auto aspect-[9/16] max-h-[55vh] rounded-lg bg-black object-cover"
          playsInline
          autoPlay
          loop
          controls
        />
        <Button className="w-full" onClick={post} disabled={busy || !walletAddress}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : t('liveClips.postToShorts', 'Post to Shorts')}
        </Button>
      </div>
    );
  } else if (clip.status === 'posted') {
    body = (
      <div className="space-y-3 py-4 text-center">
        <p className="text-sm">{t('liveClips.postedBody', 'Your clip is on Shorts. Share it so more people find the stream.')}</p>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={copyLink}>{t('liveClips.copyLink', 'Copy link')}</Button>
          {clip.postTokenId != null && (
            <Button asChild className="flex-1">
              <Link to={`/post/${clip.postTokenId}`} onClick={() => onOpenChange(false)}>{t('liveClips.viewShort', 'View Short')}</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent glass className="mx-auto max-w-lg">
        <DrawerHeader>
          <DrawerTitle>
            {clip?.kind === 'highlight' ? t('liveClips.highlightTitle', 'Highlight') : t('liveClips.title', 'Clip')}
          </DrawerTitle>
        </DrawerHeader>
        <div ref={bodyRef} className="max-h-[80vh] overflow-y-auto px-4 pb-6">
          {body}
          {error && !stuck && <p className="mt-3 text-center text-sm text-destructive">{error}</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
