/** Whether the menu was left folded or open; null until someone picks. */
export const COMPACT_KEY = 'immersive.desktop.compact';
export function readCompact(): boolean | null {
  try {
    const saved = localStorage.getItem(COMPACT_KEY);
    return saved === null ? null : saved === 'true';
  } catch { return null; }
}

export function compactGuide(saved: boolean | null, narrow: boolean, path: string, search: string) {
  return saved ?? (narrow || (path === '/messages' && new URLSearchParams(search).has('chat')));
}
