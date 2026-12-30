import FastForward from '@/components/ui/cut-icons/fast-forward';

/** Speed while a finger (or mouse button) is held on a playing video. */
export const HOLD_SPEED_RATE = 2;

/**
 * The small "2x" pill at the top of a video while a press-and-hold runs.
 * Stays mounted so it fades in and out instead of popping.
 */
export function HoldSpeedPill({ visible, rate = HOLD_SPEED_RATE }: { visible: boolean; rate?: number }) {
  return (
    <div
      data-on-media
      data-hold-speed-pill
      aria-live="polite"
      aria-hidden={!visible}
      className={`pointer-events-none absolute left-1/2 top-3 z-30 flex h-[26px] -translate-x-1/2 items-center gap-1 rounded-lg bg-black/55 px-2.5 text-[13px] font-bold tabular-nums text-white transition-[opacity,transform] duration-150 motion-reduce:transition-none ${visible ? 'translate-y-0 opacity-100 ease-out' : '-translate-y-1.5 opacity-0 ease-in'}`}
      style={{ fontFamily: 'Manrope, sans-serif' }}
    >
      <span>{rate}x</span>
      <FastForward className="h-3 w-3" aria-hidden />
    </div>
  );
}
