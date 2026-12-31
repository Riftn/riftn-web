import { useRef } from 'react';
import { useTranslation as _useCopy } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import X from '@/components/ui/cut-icons/close';
import Plus from '@/components/ui/cut-icons/add';
import { cn } from '@/lib/utils';
import { MAX_VIDEO_SET_EXTRAS, type ExtraVideo } from '../lib/video-set';

interface ExtraVideosStripProps {
  extras: ExtraVideo[];
  onAdd: (file: File) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, step: -1 | 1) => void;
}

const clock = (sec?: number) => {
  if (!sec || !Number.isFinite(sec)) return '';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Videos two to four of a post, under the first one: people swipe through
 * them in this order. Small covers with their length, arrows to reorder, and
 * an add tile while there is room.
 */
export function ExtraVideosStrip({ extras, onAdd, onRemove, onMove }: ExtraVideosStripProps) {
  const { t: _copy } = _useCopy();
  const inputRef = useRef<HTMLInputElement>(null);
  const room = extras.length < MAX_VIDEO_SET_EXTRAS;

  return (
    <div className="mt-3" data-video-set-strip>
      <p className="mb-2 text-xs text-white/60">
        {extras.length
          ? _copy('videoSet.order', { defaultValue: 'People swipe through your videos in this order' })
          : _copy('videoSet.addMore', { defaultValue: 'Add up to {{n}} more videos to this post', n: MAX_VIDEO_SET_EXTRAS })}
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {extras.map((clip, i) => (
          <div key={clip.preview} data-video-set-item className="relative h-24 w-[4.5rem] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]">
            {clip.thumbnail
              ? <img src={clip.thumbnail} alt="" className="h-full w-full object-cover" />
              : <video src={clip.preview} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
            <span className="absolute left-1.5 top-1.5 text-[11px] font-semibold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.8)]">{i + 2}</span>
            {clip.duration ? (
              <span className="absolute bottom-1.5 left-1.5 text-[10px] text-white [text-shadow:0_1px_2px_rgba(0,0,0,.8)]">{clock(clip.duration)}</span>
            ) : null}
            <button
              type="button"
              data-media-icon
              aria-label={_copy('videoSet.remove', { defaultValue: 'Remove this video' })}
              onClick={() => onRemove(i)}
              className="absolute right-1 top-1 p-0.5 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,.8))]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <div className="absolute bottom-1 right-1 flex">
              <button
                type="button"
                data-media-icon
                disabled={i === 0}
                aria-label={_copy('videoSet.earlier', { defaultValue: 'Show earlier' })}
                onClick={() => onMove(i, -1)}
                className={cn('p-0.5 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,.8))]', i === 0 && 'opacity-30')}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                data-media-icon
                disabled={i === extras.length - 1}
                aria-label={_copy('videoSet.later', { defaultValue: 'Show later' })}
                onClick={() => onMove(i, 1)}
                className={cn('p-0.5 text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,.8))]', i === extras.length - 1 && 'opacity-30')}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
        {room && (
          <button
            type="button"
            data-video-set-add
            onClick={() => inputRef.current?.click()}
            className="flex h-24 w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/20 text-white/70 transition-colors hover:border-white/40 hover:text-white"
          >
            <Plus className="h-5 w-5" />
            <span className="text-[11px]">{_copy('videoSet.add', { defaultValue: 'Video' })}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onAdd(file);
        }}
      />
    </div>
  );
}
