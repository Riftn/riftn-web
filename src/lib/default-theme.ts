/**
 * Only dehub.theme represents a pick. Ignore the old dehub.defaultTheme
 * marker, which could say Winter even when nobody chose it. Keep the
 * first paint in index.html in sync with startingTheme.
 */
export const THEME_KEY = 'dehub.theme';

export function defaultTheme(): 'system' {
  return 'system';
}

export function startingTheme(): string {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'christmas' ? 'winter' : saved || defaultTheme();
  } catch {
    return defaultTheme();
  }
}

/** A local pick and a synced account choice share the same first-paint key. */
export function saveTheme(value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, value);
  } catch {
    // Storage blocked or full: the look lasts for this page only.
  }
}
