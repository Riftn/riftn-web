/**
 * An abbreviation in a post (ICYMI, DYOR...) with its meaning: hover on a
 * mouse, tap on a touchscreen. The tap never opens the post underneath.
 */
import { useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function AcronymHint({ acronym, meaning }: { acronym: string; meaning: string }) {
  const [open, setOpen] = useState(false);
  const hoverTimer = useRef<number | null>(null);
  const clearTimer = () => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <span
          role="button"
          tabIndex={0}
          aria-label={`${acronym}: ${meaning}`}
          data-no-navigate="true"
          className="cursor-help underline decoration-dotted decoration-current/50 underline-offset-[3px]"
          onClick={(e) => { e.stopPropagation(); e.preventDefault(); clearTimer(); setOpen((v) => !v); }}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerEnter={(e) => {
            if (e.pointerType !== 'mouse') return;
            clearTimer();
            hoverTimer.current = window.setTimeout(() => setOpen(true), 250);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'mouse') return;
            clearTimer();
            hoverTimer.current = window.setTimeout(() => setOpen(false), 150);
          }}
        >
          {acronym}
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        className="w-auto max-w-[260px] px-3 py-2 text-sm"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
        onPointerEnter={clearTimer}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false); }}
      >
        <span className="font-semibold">{acronym}</span>
        <span className="text-white/70"> · {meaning}</span>
      </PopoverContent>
    </Popover>
  );
}
