import { useContext, useSyncExternalStore } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useCardHold } from '@/hooks/use-card-hold';

export function createVisualActivity() {
  let foreground = true;
  let focused = true;
  let callBusy = false;
  let publishers = 0;
  let callCovered = false;
  let settled = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(listener => listener());
  const settle = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    settled = false;
    notify();
    if (foreground && focused) {
      timer = setTimeout(() => { timer = null; settled = true; notify(); }, 250);
    }
  };
  return {
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    isVisualActive: () => foreground && focused && settled && !callCovered,
    isForeground: () => foreground && focused,
    isCallBusy: () => callBusy,
    isPublishingLive: () => publishers > 0,
    // A publisher may stay mounted under a game or overlap its replacement.
    holdLivePublisher: () => {
      if (++publishers === 1) notify();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (--publishers === 0) notify();
      };
    },
    // A focus change may interrupt autoplay, but never starts or resumes a player.
    isFeedPlaybackAllowed: (video?: HTMLVideoElement | null) => !callBusy && !publishers && (
      (foreground && focused && settled) ||
      (video?.dataset.userStarted === 'true' && !video.paused && !video.ended && video.dataset.userPaused !== 'true') ||
      // Another window or tab has the focus and this one is still on screen, or
      // is the tab being shared on a live: what can be heard plays on.
      (foreground && !focused && !!video && !video.paused && !video.ended && !video.muted && video.volume > 0)
    ),
    /**
     * A live someone is watching keeps playing with the tab in the background
     * or the window unfocused: a live has nothing to come back to, so pausing
     * it is the same as dropping the viewer out of the room. A call or a local
     * broadcast takes precedence.
     */
    isLivePlaybackAllowed: () => !callBusy && !publishers,
    setForeground: (next: boolean) => { if (foreground !== next) { foreground = next; settle(); } },
    setFocused: (next: boolean) => { if (focused !== next) { focused = next; settle(); } },
    setCall: (busy: boolean, covered: boolean) => {
      if (callBusy === busy && callCovered === covered) return;
      callBusy = busy;
      callCovered = covered;
      settle();
    },
    dispose: () => { if (timer) clearTimeout(timer); timer = null; listeners.clear(); },
  };
}

export const visualActivity = createVisualActivity();
export const useFeedPlaybackAllowed = (player?: { current: HTMLVideoElement | null }) => {
  const surfaceActive = useContext(CachedPageActiveContext);
  const appActive = useSyncExternalStore(visualActivity.subscribe, () => visualActivity.isFeedPlaybackAllowed(player?.current), () => true);
  return surfaceActive && appActive;
};
/** {@link useFeedPlaybackAllowed} for a live the viewer is watching: hidden tabs and blur don't stop it. */
export const useLivePlaybackAllowed = () => {
  const surfaceActive = useContext(CachedPageActiveContext);
  useCardHold(surfaceActive);
  const appActive = useSyncExternalStore(visualActivity.subscribe, visualActivity.isLivePlaybackAllowed, () => true);
  return surfaceActive && appActive;
};

export function trackVisualActivity(): () => void {
  const visibility = () => visualActivity.setForeground(document.visibilityState !== 'hidden');
  const blur = () => visualActivity.setFocused(false);
  const focus = () => visualActivity.setFocused(true);
  visibility();
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('blur', blur);
  window.addEventListener('focus', focus);
  return () => {
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('blur', blur);
    window.removeEventListener('focus', focus);
  };
}

