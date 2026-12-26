import { commentTime } from './video-comment-time';

/**
 * A creator's switch for the chapters Riftn works out from speech. Public
 * `customs`, same key on web and the app; absent = shown. Times the creator
 * wrote in the caption always show.
 */
export const AUTO_CHAPTERS_KEY = 'autoChapters';

export function autoChaptersShown(customs: unknown): boolean {
  return (customs as Record<string, unknown> | null | undefined)?.[AUTO_CHAPTERS_KEY] !== 'hidden';
}

type Chapter = { start: number; title: string };

export function watchChapters(description: string, chapters: readonly Chapter[], duration: number): Chapter[] {
  // Prefer an author's own chapter list. One time in a caption may just be
  // a callout. The overview is read only when it already exists.
  const written = description.split('\n').flatMap(line => {
    const trimmed = line.trim();
    const time = commentTime(trimmed);
    if (!time) return [];
    return [{ start: time.seconds, title: trimmed.slice(time.label.length).replace(/^[\s:–—-]+/, '') }];
  });
  const clean = (rows: readonly Chapter[]) => rows
    .filter(c => c && typeof c.title === 'string' && c.title.trim() && Number.isFinite(c.start) && c.start >= 0 && c.start < duration)
    .sort((a, b) => a.start - b.start)
    .filter((c, i, all) => !i || c.start !== all[i - 1].start);
  const own = clean(written);
  return own.length > 1 ? own : clean(chapters);
}
