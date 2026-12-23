/**
 * "Vibration on taps": the short buzz some phone browsers give on a tap,
 * a long press or a drag. On unless turned off. Same key as the app's
 * Settings switch (libs/haptics), so the choice reads the same on both.
 */
const KEY = 'dehub-tap-vibration';
const listeners = new Set<() => void>();

export function tapVibrationEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setTapVibrationEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage blocked; the choice lasts for this page only.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeTapVibration(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Buzz for `ms`, unless the switch is off or the browser has no motor. */
export function tapVibrate(ms: number): void {
  if (!tapVibrationEnabled()) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    // not every browser has it
  }
}
