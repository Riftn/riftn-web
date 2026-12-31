/**
 * The post a post link asked for while the app was still loading.
 *
 * index.html starts `GET /api/nft_info/<id>` during head parse on any post
 * address, so by the time the page code has arrived the answer usually has
 * too. The page takes it once, through `takePrefetchedPost`; anything that
 * does not line up (another post, another sign-in state, older than 20 s, a
 * failed request) falls through to the normal request.
 */
import type { DeHubNFT, LiveStream } from '@/lib/api/dehub';
import { getAuthToken } from '@/lib/api/dehub/core';
import { noteImageSizes } from '@/lib/image-size-hints';
import { noteCoAuthors } from '@/lib/co-author-store';
import { showTestVersions } from '@/lib/post-test';

interface PostPrefetch {
  id: string;
  at: number;
  signedIn: boolean;
  p: Promise<unknown>;
}

const MAX_AGE_MS = 20_000;
/** A request still out after this long is given up on: the page asks again with its own timeout and relay fallback. */
const WAIT_MS = 6_000;

export function initialPostSlug(slug?: string) {
  if (!slug || typeof window === 'undefined') return undefined;
  const hint = (window as Window & { __initialPostSlug?: { slug: string; id: string; at: number } }).__initialPostSlug;
  if (!hint || hint.slug !== slug.toLowerCase() || Date.now() - hint.at > MAX_AGE_MS ||
      !/^[1-9]\d{0,14}$/.test(hint.id)) return undefined;
  return { tokenId: Number(hint.id), articleSlug: hint.slug };
}

async function take(name: '__postPrefetch' | '__livePrefetch', id: string): Promise<object | null> {
  const w = window as Window & { __postPrefetch?: PostPrefetch; __livePrefetch?: PostPrefetch };
  const pre = w[name];
  if (!pre || pre.id !== id) return null;
  w[name] = undefined;
  if (Date.now() - pre.at > MAX_AGE_MS) return null;
  // Signed in or out since the request went: its viewer fields are wrong.
  if (pre.signedIn !== !!getAuthToken()) return null;
  const waitLeft = Math.max(0, WAIT_MS - (Date.now() - pre.at));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const data = await Promise.race([
    pre.p.catch(() => null),
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), waitLeft); }),
  ]);
  clearTimeout(timer);
  return data && typeof data === 'object' ? data : null;
}

export async function takePrefetchedPost(tokenId: string): Promise<DeHubNFT | null> {
  const data = await take('__postPrefetch', tokenId);
  if (!data) return null;
  noteImageSizes(data);
  noteCoAuthors(data);
  showTestVersions(data);
  const nft = ('result' in (data as object) ? (data as { result: unknown }).result : data) as DeHubNFT | null;
  return nft && typeof nft === 'object' && String((nft as DeHubNFT).tokenId) === tokenId ? nft : null;
}

/** The same for a live opened by its stream id: what the stream itself says. Its post is then `takePrefetchedPost`'s. */
export async function takePrefetchedLive(streamId: string): Promise<LiveStream | null> {
  const live = await take('__livePrefetch', streamId.toLowerCase()) as (LiveStream & { _id?: string }) | null;
  return live?._id ? live : null;
}
