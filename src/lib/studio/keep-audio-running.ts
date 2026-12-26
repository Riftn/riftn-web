/**
 * Keeps a broadcast's AudioContext running for as long as it is open.
 *
 * Everything a browser broadcast sends leaves through a MediaStreamDestination
 * on one of these contexts. A suspended or interrupted context produces no
 * samples, so the published track stays connected and carries silence:
 * nothing errors and nothing reconnects, viewers just stop hearing. Chromium
 * suspends it when the page loses audio focus or the creator leaves the tab or
 * window, and it does not come back on its own. Resuming while hidden is
 * refused by some browsers, so visibility and focus are triggers of their own.
 * The listeners remove themselves once the context is closed.
 */
export function keepAudioRunning(ctx: AudioContext): () => void {
  const resume = () => {
    if (ctx.state === 'closed') {
      detach();
      return;
    }
    if (ctx.state === 'running') return;
    void ctx.resume().catch(() => {
      /* refused (page hidden, or no user gesture yet): the next trigger retries */
    });
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') resume();
  };
  function detach() {
    ctx.removeEventListener('statechange', resume);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onVisible);
    window.removeEventListener('blur', resume);
  }
  ctx.addEventListener('statechange', resume);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);
  // Leaving the window (to the shared app, or to read chat elsewhere) is when
  // a context gets interrupted; try again straight away.
  window.addEventListener('blur', resume);
  return detach;
}
