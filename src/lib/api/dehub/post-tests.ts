/** Trying other covers and titles on a video or short of your own. */
import { apiCall, authedUpload } from './core';

export async function startPostTest(tokenId: number | string, test: { covers: Blob[]; titles: string[]; hours: number }): Promise<void> {
  const form = new FormData();
  test.covers.forEach((cover, i) => form.append('covers', cover, `cover-${i + 1}.jpg`));
  form.append('titles', JSON.stringify(test.titles));
  form.append('hours', String(test.hours));
  await authedUpload(`/api/post-tests/${tokenId}`, form);
}

export interface TestVersion {
  version: number;
  imageUrl?: string;
  text?: string;
  people: number;
  watched: number;
  followers: number;
  tokens: number;
  plays: number;
  /** Of those plays, how many got as far as each of `marks`. */
  still: number[];
}

/** `few`: too few people to compare. `close`: no clear winner. `best`: sure of it. */
interface Verdict { state: 'few' | 'close' | 'best'; best: number | null; surePct: number | null }

export interface TestPart extends Verdict {
  versions: TestVersion[];
  settled: { version: number; by: 'numbers' | 'creator' | 'kept' | 'edited'; at: string } | null;
}

export interface PostTestResults {
  tokenId: number;
  hours: number;
  /** Null until people can see the post. */
  startsAt: string | null;
  endsAt: string | null;
  done: boolean;
  people: number;
  watchedSeconds: number;
  /** Seconds into the video. */
  marks: number[];
  covers: TestPart | null;
  titles: TestPart | null;
  /** By when they saw it: 0 night, 1 morning, 2 afternoon, 3 evening. */
  day: Verdict & { parts: Array<{ part: number; people: number; watched: number }> };
}

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function getPostTest(tokenId: number | string): Promise<PostTestResults> {
  const res = await apiCall<{ result: PostTestResults }>(`/api/post-tests/${tokenId}`, { requiresAuth: true, params: { tz: tz() } });
  return res.result;
}

/** One version for everyone from now on. */
export async function pickPostTest(tokenId: number | string, part: 'cover' | 'title', version: number): Promise<PostTestResults> {
  const res = await apiCall<{ result: PostTestResults }>(`/api/post-tests/${tokenId}/pick`, { method: 'POST', requiresAuth: true, params: { tz: tz() }, body: { part, version } });
  return res.result;
}
