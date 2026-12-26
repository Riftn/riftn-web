import { useEffect } from 'react';

/**
 * Hold the screen on while `active`. A phone that locks itself mid-recording
 * cuts the take short. A no-op where the browser has no wake lock.
 */
export function useScreenAwake(active: boolean): void {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let released = false;
    let lock: WakeLockSentinel | null = null;
    const acquire = () => {
      if (released || document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((next) => {
        if (released) void next.release().catch(() => {});
        else lock = next;
      }).catch(() => {});
    };
    acquire();
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', acquire);
    return () => {
      released = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
