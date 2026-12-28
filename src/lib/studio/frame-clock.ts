/**
 * A frame clock that keeps ticking in a background tab. A creator streaming
 * music or a game is looking at another tab or window, not this one, and the
 * browser throttles rAF to a stop and page timers to about once a second
 * there (once a minute after five minutes), so a canvas fed only by those
 * freezes for viewers. A dedicated worker's timers are not throttled that
 * way, so it posts the beat and the page draws on it. The page interval
 * underneath is a floor for engines that refuse a blob worker.
 */
export function startFrameClock(fps: number, onTick: () => void): () => void {
  const interval = Math.max(8, Math.round(1000 / fps));
  let worker: Worker | null = null;
  let url = '';
  try {
    url = URL.createObjectURL(
      new Blob([`setInterval(function(){postMessage(0)},${interval});`], { type: 'text/javascript' }),
    );
    worker = new Worker(url);
    worker.onmessage = () => onTick();
  } catch {
    worker = null;
  }
  const floor = window.setInterval(onTick, worker ? 250 : interval);
  return () => {
    window.clearInterval(floor);
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
  };
}

/**
 * Wraps a draw so the clock only fills gaps: while the page's own pump
 * (rVFC / rAF) is drawing on time, the clock's beats are skipped.
 */
export function gapFiller(fps: number, draw: () => void): { draw: () => void; fill: () => void } {
  const late = 1.5 * (1000 / fps);
  let lastDrawAt = 0;
  return {
    draw: () => { lastDrawAt = performance.now(); draw(); },
    fill: () => { if (performance.now() - lastDrawAt > late) { lastDrawAt = performance.now(); draw(); } },
  };
}
