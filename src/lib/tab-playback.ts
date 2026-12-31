/** Only a transition to audible playback takes sound from another Riftn tab. */
const focusKey = 'riftn:playback-focus';
const audible = new WeakSet<HTMLMediaElement>();
const detached = new Map<HTMLMediaElement, () => void>();

function hasSound(el: HTMLMediaElement) {
  // Leave calls and capture previews alone.
  return !el.srcObject && !el.paused && !el.ended && !el.muted && el.volume > 0;
}

function update(event: Event) {
  const el = event.target;
  if (!(el instanceof HTMLMediaElement)) return;
  if (event.type === 'pause' || event.type === 'emptied' || !hasSound(el)) {
    audible.delete(el);
    return;
  }
  if (audible.has(el)) return;
  if (event.type === 'volumechange' && el.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
  audible.add(el);
  // Storage events only reach other documents. No track or account data leaves the tab.
  try { localStorage.setItem(focusKey, String(Math.random())); } catch { /* Storage unavailable. */ }
}

function observe(target: EventTarget) {
  const events = ['playing', 'volumechange', 'pause', 'emptied'];
  for (const type of events) target.addEventListener(type, update, true);
  return () => {
    for (const type of events) target.removeEventListener(type, update, true);
  };
}

/** Detached players don't send events through document, even while audible. */
export function observeDetachedPlayback(el: HTMLMediaElement, pause = () => el.pause()) {
  detached.set(el, pause);
  const remove = observe(el);
  return () => {
    remove();
    detached.delete(el);
  };
}

if (typeof window !== 'undefined') {
  observe(document);
  window.addEventListener('storage', event => {
    if (event.key !== focusKey || !event.newValue) return;
    // A newer start here or in a third tab supersedes a queued notification.
    try { if (localStorage.getItem(focusKey) !== event.newValue) return; } catch { return; }
    for (const [el, pause] of detached) {
      if (!hasSound(el)) continue;
      try { pause(); } catch { /* Continue with the remaining players. */ }
    }
    document.querySelectorAll<HTMLMediaElement>('audio, video').forEach(el => {
      if (hasSound(el)) el.pause();
    });
  });
}
