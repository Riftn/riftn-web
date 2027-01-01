import type { ShelfEntry, StoryItem } from '@/lib/api/dehub/stories';
import { formatRelativeTime } from '@/i18n/date-locale';
import { personName } from '@/lib/person-name';

/** "now", "12m", "5h": how long ago a moment went up. */
export function ageLabel(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  return `${Math.floor(mins / 1440)}d`;
}

/** Whole days since a moment went up, once it is a day old; else null. */
export function ageDays(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  return days >= 1 ? days : null;
}

/**
 * The same age in the reader's language ("şimdi", "9 sa. önce"). English keeps
 * its short "now", "12m", "5h".
 */
export function localAge(iso: string | null | undefined, language: string | undefined): string {
  if (!iso) return '';
  if (language && !language.startsWith('en')) return formatRelativeTime(iso, language, 'narrow');
  return ageLabel(iso);
}

/** The moment to start on: the first one not watched yet, else the first. */
export function startIndex(entry: ShelfEntry): number {
  // What the tile showed leads. A live, mint or replay in front is where to start.
  if (entry.items[0]?.activity) return 0;
  const i = entry.items.findIndex((x) => !x.activity && !x.viewed);
  return i < 0 ? 0 : i;
}

/** Newest first, whichever way a list came in. */
export const newestFirst = (a: StoryItem, b: StoryItem) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

/** Someone's moments that can be watched, in playing order. */
export function playable(items: StoryItem[]): StoryItem[] {
  return items.filter(it => it.status === 'ready' && (it.mediaUrl || it.posterUrl)).sort((a, b) => newestFirst(b, a));
}

export const handleOf = (a: { username: string | null; address: string }) => personName({ username: a.username });
export const nameOf = (a: { displayName: string | null; username: string | null; address: string }) => a.displayName || handleOf(a);
