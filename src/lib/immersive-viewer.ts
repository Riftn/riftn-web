import { useLayoutEffect, useSyncExternalStore } from 'react';

// Portals outlive the opener during exit animations. Releasing an outgoing
// viewer must not bring the cached header back over an incoming viewer.
const viewers = new Set<symbol>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const visible = () => viewers.size > 0;
export function useImmersiveViewerOpen() {
  return useSyncExternalStore(subscribe, visible, () => false);
}

export function useImmersiveViewer(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    const owner = Symbol();
    viewers.add(owner);
    listeners.forEach(notify => notify());
    return () => {
      viewers.delete(owner);
      listeners.forEach(notify => notify());
    };
  }, [active]);
}

// A Shorts surface stays vertical even for wide uploads. For mixed playlists
// reserve the watch layout only for an identified landscape video.
export function isReel(theme: string, dedicated: boolean, aspect?: number) {
  return theme === 'immersive' && (dedicated || !(aspect && aspect > 1));
}

// The phone player has only positioned children. Size it on the resize commit,
// before Motion gets a frame, and let percentages follow the layout's safe area.
export function reelPlayerStyle(phone: boolean, comments: boolean, fullscreen: boolean, minimized: boolean) {
  if (!phone) return undefined;
  if (fullscreen || minimized) return { height: '100%' };
  return { height: comments ? '25%' : '100%', transition: 'height 350ms ease' };
}
