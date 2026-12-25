import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { attachPlaybackRecovery } from '@/lib/browser-playback-recovery';
import type { PlaybackPhase } from '@/lib/playback-recovery';

export function usePlaybackRecovery(ref: RefObject<HTMLVideoElement | null>, source: string | undefined, active: boolean, options: {
  allowed: () => boolean; postId: string; component: string; muteForAutoplay?: () => boolean;
}) {
  const latest = useRef(options);
  latest.current = options;
  const [phase, setPhase] = useState<PlaybackPhase>('idle');
  const shown = useRef<PlaybackPhase>('idle');
  // Setting the phase it already has still draws the whole card again.
  const change = useCallback((next: PlaybackPhase) => {
    if (shown.current === next) return;
    shown.current = next;
    setPhase(next);
  }, []);
  // Handoff refs can change without changing source. Inspect after every commit,
  // but retain the controller while the same owner holds the same element.
  const held = useRef<{ video: HTMLVideoElement; source?: string; detach: () => void }>();
  useLayoutEffect(() => {
    const video = active ? ref.current : null;
    if (!held.current && !video) return;
    if (held.current?.video === video && held.current?.source === source) return;
    held.current?.detach();
    held.current = undefined;
    change('idle');
    if (video && source) held.current = { video, source, detach: attachPlaybackRecovery(video, {
      ...latest.current, changed: change,
      allowed: () => ref.current === video && latest.current.allowed(),
      muteForAutoplay: () => latest.current.muteForAutoplay?.() ?? false,
    }) };
  });
  useLayoutEffect(() => () => { held.current?.detach(); held.current = undefined; }, []);
  return phase;
}
