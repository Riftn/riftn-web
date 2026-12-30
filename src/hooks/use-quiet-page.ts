import { useEffect } from 'react';

/**
 * Gives one player the sound to itself while `on`: everything else audible on
 * the page is silenced, and handed its sound back after. A recording is paused
 * so the viewer does not lose their place; a live keeps running, muted.
 */
export function useQuietPage(on: boolean, own: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!on) return;
    const held = new Map<HTMLMediaElement, 'paused' | 'muted'>();
    const hush = (el: HTMLMediaElement) => {
      if (own.current?.contains(el) || el.paused || el.muted || el.volume === 0) return;
      // hls.js plays through a blob, and gives a live a length that keeps growing.
      const recording = Number.isFinite(el.duration) && !el.srcObject && !el.currentSrc.startsWith('blob:');
      if (recording) el.pause();
      else el.muted = true;
      held.set(el, recording ? 'paused' : 'muted');
    };
    document.querySelectorAll<HTMLMediaElement>('video, audio').forEach(hush);
    // A live that was still connecting, or reconnects meanwhile, starts late.
    const late = (e: Event) => { if (e.target instanceof HTMLMediaElement) hush(e.target); };
    document.addEventListener('playing', late, true);
    return () => {
      document.removeEventListener('playing', late, true);
      held.forEach((how, el) => {
        if (!el.isConnected) return;
        if (how === 'muted') el.muted = false;
        // Safari may pause an element that gets its sound back.
        if (el.paused) void el.play().catch(() => undefined);
      });
    };
  }, [on, own]);
}
