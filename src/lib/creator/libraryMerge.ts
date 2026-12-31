import type { GenerationJob } from '@/store/generationStore';

/** A signed link this close to running out is swapped for the new one. */
const LINK_SPARE_MS = 60 * 60_000;

/** When a signed storage link stops working, or null for a link that carries no date. */
function linkEnds(url: URL): number | null {
  try {
    const body = url.searchParams.get('token')?.split('.')[1];
    if (!body) return null;
    const { exp } = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * The server signs a new link for every file each time the library is read. To
 * the browser that is another picture, so every one was downloaded again and
 * blinked on each refresh. The link on screen stays while it still works.
 */
export function steadyLink(shown: string | undefined, fresh: string | undefined, now = Date.now()): string | undefined {
  if (!shown || !fresh || shown === fresh) return fresh;
  try {
    const before = new URL(shown);
    const after = new URL(fresh);
    if (before.origin !== after.origin || before.pathname !== after.pathname) return fresh;
    const ends = linkEnds(before);
    return ends !== null && ends > now + LINK_SPARE_MS ? shown : fresh;
  } catch {
    return fresh;
  }
}

/** The library as saved here, on the account and on screen, newest first. */
export function mergeLibrary(cached: GenerationJob[], cloud: GenerationJob[], shown: GenerationJob[], now = Date.now()): GenerationJob[] {
  const merged = new Map<string, GenerationJob>();
  for (const job of [...cached, ...cloud]) merged.set(job.id, job);
  for (const job of shown) {
    const saved = merged.get(job.id);
    merged.set(job.id, saved?.cloudSaved && job.status === 'done'
      ? { ...saved, url: steadyLink(job.url, saved.url, now), posterUrl: steadyLink(job.posterUrl, saved.posterUrl, now) }
      : job);
  }
  return [...merged.values()].sort((a, b) => b.createdAt - a.createdAt);
}
