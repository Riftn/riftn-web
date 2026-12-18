import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Volume2 from "@/components/ui/cut-icons/volume";
import VolumeX from "@/components/ui/cut-icons/mute";

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MediaControlIcon } from './MediaControlIcon';
import { setDubMix, useDubMix } from '@/lib/dub-mix';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  muted: boolean;
  onToggleMute: (event: React.MouseEvent) => void;
  onUnmute: () => void;
  plain?: boolean;
}

export function DubVolumeControl({ open, onOpenChange, muted, onToggleMute, onUnmute, plain = false }: Props) {
  const { t } = useTranslation();
  const mix = useDubMix();
  const touch = useRef({ x: 0, y: 0, held: false, moved: false, until: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverClose = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearHold = () => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; };
  const cancelHoverClose = () => { if (hoverClose.current !== null) clearTimeout(hoverClose.current); hoverClose.current = null; };
  useEffect(() => () => { clearHold(); cancelHoverClose(); }, []);
  // A mouse reaches the mix by hovering, like the plain speaker; a click
  // always mutes or unmutes at once.
  const hoverOpen = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    cancelHoverClose();
    onOpenChange(true);
  };
  const hoverLeave = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    cancelHoverClose();
    hoverClose.current = setTimeout(() => { hoverClose.current = null; onOpenChange(false); }, 350);
  };
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" className="h-8 w-8 text-white flex items-center justify-center"
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverLeave}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            onOpenChange(true);
          }}
          onTouchStart={(event) => {
            event.stopPropagation();
            clearHold();
            const finger = event.touches[0];
            touch.current = { x: finger.clientX, y: finger.clientY, held: false, moved: false, until: Date.now() + 1500 };
            timer.current = setTimeout(() => { timer.current = null; touch.current.held = true; }, 220);
          }}
          onTouchMove={(event) => {
            const finger = event.touches[0];
            if (Math.hypot(finger.clientX - touch.current.x, finger.clientY - touch.current.y) > 6) {
              clearHold(); touch.current.moved = true;
            }
          }}
          onTouchEnd={(event) => {
            event.stopPropagation(); clearHold(); touch.current.until = Date.now() + 1000;
            if (touch.current.held && !touch.current.moved) onOpenChange(true);
          }}
          onTouchCancel={() => { clearHold(); touch.current.moved = true; }}
          onContextMenu={(event) => { if (Date.now() < touch.current.until) event.preventDefault(); }}
          onClick={(event) => {
            event.stopPropagation();
            // Keeps the popover trigger from toggling the mix on a click.
            event.preventDefault();
            if (Date.now() < touch.current.until) {
              if (!touch.current.held && !touch.current.moved) onToggleMute(event);
              return;
            }
            onToggleMute(event);
          }} aria-label={t('videoPlayer.volume')}>
          <MediaControlIcon icon={muted ? VolumeX : Volume2} plain={plain} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" side="bottom" sideOffset={6}
        // Opens over the video: stays a dark chip with white sliders in the
        // light themes too.
        data-keep-dark data-on-media
        className="w-60 rounded-xl border-white/15 bg-black/90 p-4 text-white backdrop-blur-xl"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onPointerEnter={hoverOpen} onPointerLeave={hoverLeave}
        onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
        <div className="space-y-4">
          {(['voice', 'original'] as const).map((track) => {
            const label = t(track === 'voice' ? 'dub.dubbed' : 'dub.original');
            return (
              <label key={track} className="block space-y-2 text-xs font-medium">
                <span className="flex justify-between gap-4"><span>{label}</span><span className="tabular-nums">{Math.round(mix[track] * 100)}%</span></span>
                <input type="range" min={0} max={100} step={1} value={Math.round(mix[track] * 100)}
                  aria-label={label} className="block h-5 w-full cursor-pointer accent-white"
                  onChange={(event) => {
                    const level = Number(event.target.value) / 100;
                    setDubMix({ [track]: level });
                    if (level > 0) onUnmute();
                  }} />
              </label>
            );
          })}
          <button type="button" onClick={onToggleMute} className="flex items-center gap-2 text-xs text-white/80">
            <MediaControlIcon icon={muted ? VolumeX : Volume2} size={16} />
            {t(muted ? 'stages.unmute' : 'stages.mute')}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
