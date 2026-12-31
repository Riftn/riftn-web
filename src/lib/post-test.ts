/**
 * A post whose creator is trying several covers or titles
 * ======================================================
 * The API sends such a post with the other versions beside its own:
 * `postTest: { covers?, titles? }`. Each viewer gets one of them, always the
 * same one, put in place of the post's own cover and title right where a
 * response comes in, so every card, page and player shows it without knowing.
 * Version 0 is the post's own. The creator always sees their own.
 *
 * What was shown travels with the reach and watch time reports (view-source,
 * watch-time), which is all the server counts from.
 *
 * Also part of the inline script that draws the first posts: keep it small.
 */
import { getAnonViewerId } from '@/lib/anon-view-id';

interface Shown { c?: number; n?: number }
export interface PostTestVersions { covers?: string[]; titles?: string[]; /** Noted on the row once a version is on it. */ shown?: Shown }

const shown = new Map<string, Shown>();

const wallet = () => {
  try { return localStorage.getItem('dehub_wallet')?.toLowerCase() || ''; } catch { return ''; }
};

/** The same person gets the same version on every device: signed in, the account decides. */
export function versionFor(viewer: string, tokenId: string | number, part: 'cover' | 'title', versions: number): number {
  let h = 2166136261;
  for (const char of `${part}:${tokenId}:${viewer}`) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) % versions;
}

/** Puts this viewer's version on one post. */
export function showTestVersion(row: Record<string, unknown>): void {
  const test = row.postTest as PostTestVersions | undefined;
  if (!test || typeof row.minter !== 'string') return;
  const id = row.tokenId as string | number;
  if (test.shown) {
    // Drawn before the app was there, or kept from an earlier visit.
    shown.set(String(id), test.shown);
    return;
  }
  const me = wallet();
  if (row.minter.toLowerCase() === me) return;
  const viewer = me || getAnonViewerId();
  const versions: Shown = {};
  if (test.covers?.length) {
    versions.c = versionFor(viewer, id, 'cover', test.covers.length + 1);
    if (versions.c) row.imageUrl = test.covers[versions.c - 1];
  }
  if (test.titles?.length) {
    versions.n = versionFor(viewer, id, 'title', test.titles.length + 1);
    if (versions.n) row.name = test.titles[versions.n - 1];
  }
  shown.set(String(id), versions);
  row.postTest = { ...test, shown: versions };
}

function eachRow(value: unknown, depth: number): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const entry of value) eachRow(entry, depth);
    return;
  }
  const row = value as Record<string, unknown>;
  if (row.postTest) showTestVersion(row);
  if (depth <= 0) return;
  for (const child of Object.values(row)) if (child && typeof child === 'object') eachRow(child, depth - 1);
}

/** Puts this viewer's version on every post of an API response. */
export function showTestVersions(response: unknown): void {
  try { eachRow(response, 3); } catch { /* The post's own cover and title do as well. */ }
}

/** Which versions of a post were shown here, for the reports. Empty for any other post. */
export function shownTestVersion(tokenId: string | number): Shown {
  return shown.get(String(tokenId)) ?? {};
}
