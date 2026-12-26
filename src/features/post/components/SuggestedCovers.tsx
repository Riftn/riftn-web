import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { PostVideoEdits } from '../lib/video-edits';
import { coverSuggestionTimes, grabVideoFrameBlobs } from '../lib/video-frames';

interface SuggestedCoversProps {
  /** The video's preview URL. */
  url: string;
  duration?: number;
  trimStart?: number;
  trimEnd?: number;
  edits?: PostVideoEdits | null;
  /** Width / height of the finished picture, so the tiles keep its shape. */
  aspect: number;
  /** The cover the post has now. */
  current?: string;
  /** A tapped frame: a fresh blob URL the post now owns, and where it sits in the video. */
  onPick: (coverUrl: string, at: number) => void;
}

const TILE_H = 80;
const TILE_MAX_W = 96;

/**
 * Three frames from the video (a quarter, half and three quarters in) to tap
 * as the post's cover, under the video in the composer. Upload-your-own and
 * the exact frame picker stay in the Edit video screen.
 */
export function SuggestedCovers({ url, duration, trimStart, trimEnd, edits, aspect, current, onPick }: SuggestedCoversProps) {
  const { t: _copy } = useTranslation();
  const [frames, setFrames] = useState<Array<{ blob: Blob; view: string; at: number }> | null>(null);
  // The URL handed to the post for each tile, to show which one is the cover now.
  const [given, setGiven] = useState<Record<number, string>>({});
  const editsKey = JSON.stringify(edits ?? null);

  useEffect(() => {
    if (!duration || duration < 1) return;
    let alive = true;
    const times = coverSuggestionTimes(duration, trimStart, trimEnd);
    let made: string[] = [];
    setFrames(null);
    setGiven({});
    grabVideoFrameBlobs(url, times, edits).then((blobs) => {
      if (!alive) return;
      const next = blobs.flatMap((blob, i) => (blob ? [{ blob, view: URL.createObjectURL(blob), at: times[i] }] : []));
      made = next.map((f) => f.view);
      setFrames(next);
    });
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // edits is compared by value through editsKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, duration, trimStart, trimEnd, editsKey]);

  if (!duration || duration < 1) return null;
  if (frames && frames.length === 0) return null;

  const w = Math.min(TILE_MAX_W, Math.round(TILE_H * aspect));
  const h = Math.round(w / aspect);

  return (
    <div data-suggested-covers className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-white/70">
        {_copy('post.media.suggestedCovers', { defaultValue: 'Pick a cover' })}
      </span>
      <div className="flex gap-2">
        {(frames ?? [null, null, null]).map((f, i) => {
          const picked = !!f && !!current && given[i] === current;
          return f ? (
            <button
              key={f.view}
              type="button"
              aria-pressed={picked}
              aria-label={_copy('post.media.useFrameAsCover', { defaultValue: 'Use this frame as the cover' })}
              onClick={() => {
                if (picked) return;
                const fresh = URL.createObjectURL(f.blob);
                setGiven((g) => ({ ...g, [i]: fresh }));
                onPick(fresh, f.at);
              }}
              className={cn(
                'relative shrink-0 overflow-hidden rounded-lg border bg-zinc-900 transition-transform active:scale-[0.97]',
                picked ? 'border-2' : 'border-white/10',
              )}
              style={{ width: w, height: h, ...(picked ? { borderColor: '#fff' } : null) }}
            >
              <img src={f.view} alt="" className="h-full w-full object-cover" draggable={false} />
              {picked && (
                <span className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full" style={{ background: '#fff', color: '#0b0b0c' }}>
                  <Check className="h-3.5 w-3.5" strokeWidth={3} style={{ color: '#0b0b0c', stroke: '#0b0b0c' }} />
                </span>
              )}
            </button>
          ) : (
            <span key={i} className="shrink-0 animate-pulse rounded-lg bg-white/10" style={{ width: w, height: h }} />
          );
        })}
      </div>
    </div>
  );
}
