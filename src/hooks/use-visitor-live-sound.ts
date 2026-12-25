import { useEffect, useRef, useState } from 'react';

/** Someone who muted by hand stays muted for the rest of the visit. */
let choseSilence = false;

export function rememberVisitorMute(muted: boolean) {
  choseSilence = muted;
}

/** Whether this browser lets a page make sound before anyone touches it. */
export async function soundAllowed(): Promise<boolean> {
  const Context = window.AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return false;
  let probe: AudioContext | null = null;
  try {
    probe = new Context();
    if (probe.state !== 'running') {
      await Promise.race([probe.resume().catch(() => undefined), new Promise(done => setTimeout(done, 250))]);
    }
    return (probe.state as string) === 'running';
  } catch {
    return false;
  } finally {
    void probe?.close().catch(() => undefined);
  }
}

/**
 * A shared live opened by someone with no account plays with sound. Browsers
 * that hold sound back until the first touch get it on that touch, wherever it
 * lands. The speaker button is left to do its own job.
 *
 * Returns true while a touch is still needed, for the "Tap for sound" note.
 */
export function useVisitorLiveSound(enabled: boolean, isMuted: boolean, turnOn: () => void): boolean {
  const [needsTouch, setNeedsTouch] = useState(false);
  const turnOnRef = useRef(turnOn);
  turnOnRef.current = turnOn;
  const mutedRef = useRef(isMuted);
  mutedRef.current = isMuted;

  useEffect(() => {
    if (!enabled || !mutedRef.current || choseSilence) return;
    let over = false;
    const finish = () => {
      over = true;
      setNeedsTouch(false);
      window.removeEventListener('click', touched, true);
    };
    const touched = (event: Event) => {
      const target = event.target as Element | null;
      finish();
      if (target?.closest?.('[data-live-sound], [data-live-volume]')) return;
      if (mutedRef.current) turnOnRef.current();
      // On the picture, this touch asked for sound: it should not also pause
      // the live or clear the controls.
      if (target?.closest?.('[data-media-full]') && !target.closest('button, a, input, textarea, [role="button"]')) {
        event.stopPropagation();
      }
    };
    void soundAllowed().then(allowed => {
      if (over) return;
      if (allowed) {
        if (mutedRef.current) turnOnRef.current();
        return;
      }
      setNeedsTouch(true);
      window.addEventListener('click', touched, true);
    });
    return finish;
  }, [enabled]);

  return needsTouch && isMuted;
}
