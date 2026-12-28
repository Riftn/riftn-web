import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation as _useCopy } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getNFTInfo } from '@/lib/api/dehub/feed';
import type { DeHubNFT } from '@/lib/api/dehub';

/**
 * Which video of a carousel post is showing, and the slide's own post once
 * loaded. Index 0 is the post's own video.
 */
export function useVideoSetIndex(ids: number[]) {
  const total = ids.length + 1;
  const [index, setIndex] = useState(0);
  const slideId = index > 0 ? String(ids[index - 1]) : '';
  const slide = useQuery({
    queryKey: ['nft-info', slideId],
    queryFn: () => getNFTInfo(slideId),
    enabled: !!slideId,
    staleTime: 5 * 60_000,
  });
  const go = (step: -1 | 1) => setIndex((i) => Math.min(total - 1, Math.max(0, i + step)));
  return { index, total, setIndex, go, slide: index > 0 ? (slide.data as DeHubNFT | undefined) : undefined };
}

/** A sideways swipe of at least 48px, not started on a control. */
export function useSideSwipe(go: (step: -1 | 1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      const el = e.target as HTMLElement;
      start.current = el.closest('input,[role="slider"],[data-seek-bar],button,a') ? null : { x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    },
  };
}

/** A tap on a control is not a tap on the video (which pauses or hides the overlays). */
const keepTapHere = {
  onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
  onPointerUp: (e: React.PointerEvent) => e.stopPropagation(),
  onTouchStart: (e: React.TouchEvent) => e.stopPropagation(),
  onTouchEnd: (e: React.TouchEvent) => e.stopPropagation(),
};

interface VideoSetControlsProps {
  index: number;
  total: number;
  onPick: (index: number) => void;
  onStep: (step: -1 | 1) => void;
  /** On the picture (full-screen players) or in a row right under the picture. */
  overlay: boolean;
  /** Overlay only: how far down the dots sit. */
  topOffset?: string;
}

/** Dots for each video, and bare arrows for a mouse; fingers swipe. */
export function VideoSetControls({ index, total, onPick, onStep, overlay, topOffset = 'calc(env(safe-area-inset-top) + 4.25rem)' }: VideoSetControlsProps) {
  const { t: _copy } = _useCopy();
  const arrow = (step: -1 | 1) => {
    const off = step < 0 ? index === 0 : index === total - 1;
    const Icon = step < 0 ? ChevronLeft : ChevronRight;
    return (
      <button
        type="button"
        data-media-icon
        disabled={off}
        aria-label={step < 0 ? _copy('videoSet.previous', { defaultValue: 'Previous video' }) : _copy('videoSet.next', { defaultValue: 'Next video' })}
        {...keepTapHere}
        onClick={(e) => { e.stopPropagation(); onStep(step); }}
        className={cn(
          'p-1 transition-opacity duration-200',
          overlay ? 'pointer-events-auto text-white [filter:drop-shadow(0_1px_3px_rgba(0,0,0,.7))]' : 'text-foreground [@media(hover:none)]:hidden',
          off && 'opacity-30',
        )}
      >
        <Icon className={overlay ? 'h-7 w-7' : 'h-4 w-4'} />
      </button>
    );
  };
  const dots = (
    <div className={cn('flex items-center gap-1.5', overlay && 'pointer-events-auto')} role="tablist">
      {Array.from({ length: total }, (_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === index}
          aria-label={_copy('videoSet.nOfTotal', { defaultValue: 'Video {{n}} of {{total}}', n: i + 1, total })}
          {...keepTapHere}
          onClick={(e) => { e.stopPropagation(); onPick(i); }}
          className={cn(
            'h-1.5 rounded-full transition-all duration-200',
            overlay
              ? cn('shadow-[0_1px_3px_rgba(0,0,0,.6)]', i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/50')
              : i === index ? 'w-4 bg-foreground' : 'w-1.5 bg-foreground/35',
          )}
        />
      ))}
    </div>
  );
  if (!overlay) {
    return (
      <div data-video-set-nav="below" className="flex items-center justify-center gap-3 pb-1 pt-2.5">
        {arrow(-1)}
        {dots}
        {arrow(1)}
      </div>
    );
  }
  return (
    <>
      <div data-video-set-nav="overlay" className="pointer-events-none absolute inset-x-0 z-30 flex justify-center" style={{ top: topOffset }}>
        {dots}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-1 z-30 flex items-center">{index > 0 && arrow(-1)}</div>
      <div className="pointer-events-none absolute inset-y-0 right-1 z-30 flex items-center">{index < total - 1 && arrow(1)}</div>
    </>
  );
}
