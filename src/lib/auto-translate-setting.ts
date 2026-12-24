/**
 * Auto-translate preference
 * =========================
 * Whether the app may translate text without being asked.
 *
 * Split out of TranslatableText so callers that sit on the boot path can read it.
 * NewVersionToast is mounted eagerly at the App root, so importing the setting
 * from that component would have pulled it — and framer-motion, lucide, and the
 * tooltip primitives with it — onto the entry chunk for the sake of two
 * localStorage lines.
 *
 * @module lib/auto-translate-setting
 */

// Auto-translate is on unless the reader has turned it off. Stored rather than
// defaulted per session so the choice survives a reload, and read at call time
// rather than cached in a module constant so a change applies without a refresh.
const AUTO_TRANSLATE_KEY = 'dehub-auto-translate';
const listeners = new Set<() => void>();

export function subscribeAutoTranslate(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function autoTranslateEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_TRANSLATE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setAutoTranslateEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_TRANSLATE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Storage disabled; the setting just will not persist.
  }
  listeners.forEach((listener) => listener());
}

// "See original" twice in a row on text that was translated without being
// asked: the reader probably doesn't want auto-translate. Offer the switch
// right there (components/ui/auto-translate-off-toast), at most once a day.
const NUDGE_SHOWN_KEY = 'riftn.autoTranslate.offNudgeAt';
const NUDGE_EVERY_MS = 24 * 60 * 60 * 1000;
// A post's title and body revert together from one tap.
const SAME_TAP_MS = 600;
// Two taps far apart aren't "in a row".
const STREAK_WINDOW_MS = 10 * 60 * 1000;
let originalStreak = 0;
let lastOriginalTap = 0;

/** Counts a "See original" tap on auto-translated text. True when the off switch should be offered. */
export function noteAutoOriginalTap(now = Date.now()): boolean {
  if (!autoTranslateEnabled()) return false;
  if (now - lastOriginalTap < SAME_TAP_MS) return false;
  if (now - lastOriginalTap > STREAK_WINDOW_MS) originalStreak = 0;
  lastOriginalTap = now;
  originalStreak += 1;
  if (originalStreak < 2) return false;
  originalStreak = 0;
  try {
    const last = Number(localStorage.getItem(NUDGE_SHOWN_KEY) || 0);
    if (last && now - last < NUDGE_EVERY_MS) return false;
    localStorage.setItem(NUDGE_SHOWN_KEY, String(now));
  } catch {
    // Storage disabled; offer it anyway.
  }
  return true;
}

/** The reader asked for a translation, so the streak is broken. */
export function resetAutoOriginalStreak(): void {
  originalStreak = 0;
  lastOriginalTap = 0;
}
