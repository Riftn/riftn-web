/**
 * A profile link, before the app is there. The person's cover, photo and name
 * go into the grey profile that index.html shows on phones (`.bprof`), and the
 * app draws the same ones next (ProfileSkeleton) from the same answer.
 */
import { buildAvatarUrl, buildCoverUrl, cdnImageSrcSet, deviceWidth } from '@/lib/media-url';

export interface FirstProfile {
  name?: string;
  /** With its @. */
  handle?: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio?: string;
}

interface FirstProfileState {
  path: string;
  /** The name in the address, as the profile request spells it. */
  name: string;
  /** Wallet the request was made for, or null when signed out. */
  viewer: string | null;
  signedIn: boolean;
  at: number;
  answer: Promise<unknown>;
  seed?: FirstProfile;
}

export type ProfileWindow = Window & {
  __firstProfile__?: FirstProfileState;
  /** What the edge sent along with the page, for a signed-out visitor. */
  __firstAnswer?: (path: string) => Promise<unknown> | null;
};

const MAX_AGE = 20_000;
export const COVER_WIDTHS = [480, 736, 1100, 1500];
export const COVER_SIZES = '(min-width: 1024px) 700px, 100vw';

/** The profile this visit opened on, for as long as its page is still loading. */
export function firstProfileSeed(w: ProfileWindow = window): FirstProfile | undefined {
  const first = w.__firstProfile__;
  return first?.path === location.pathname ? first.seed : undefined;
}

/** The early answer, once, when it is the very request the app is about to make. */
export async function takeFirstProfile(name: string, viewer: string | undefined, signedIn: boolean, w: ProfileWindow = window): Promise<unknown> {
  const first = w.__firstProfile__;
  if (!first || first.name !== name || first.viewer !== (viewer?.toLowerCase() || null) || first.signedIn !== signedIn
    || Date.now() - first.at > MAX_AGE) return null;
  first.at = 0;
  return first.answer;
}

/** Same request as getAccountByUsername. Null when the sign-in has to be renewed first. */
export function askProfile(w: ProfileWindow, viewer: string | null): FirstProfileState | null {
  const raw = decodeURIComponent(location.pathname.split('/')[1]);
  const token = localStorage.getItem('dehub_token');
  if (token && !(parseInt(localStorage.getItem('dehub_token_expires_at') || '', 10) > Date.now() + 5000)) return null;
  const name = raw.replace('@', '').trim();
  const path = 'account_info/' + encodeURIComponent(name) + (viewer ? '?address=' + viewer : '');
  const ask = () => fetch('https://api.dehub.io/api/' + path, {
    headers: { Accept: 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
  }).then(r => (r.ok ? r.json() : null));
  // The edge sends it along with the page when it can (firstAnswers in CLOUDFLARE_WORKER_SEO.js).
  const sent = w.__firstAnswer?.(path);
  const first: FirstProfileState = {
    path: location.pathname, name, viewer, signedIn: !!token, at: Date.now(),
    answer: (sent ? sent.then(answer => answer || ask()) : ask()).catch(() => null),
  };
  // Seen before: the app keeps every opened profile (use-dehub-profile.ts).
  const kept = JSON.parse(localStorage.getItem('dehub-profile-cache:' + raw) || 'null');
  if (kept?.data?.name) first.seed = kept.data;
  return (w.__firstProfile__ = first);
}

function seedFrom(answer: unknown): FirstProfile | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const user = (answer as any)?.result || answer;
  const address = user?.address || user?.wallet_address;
  if (!address || !user.username || user.youBlocked || user.blockedYou || user.isBanned) return;
  return {
    name: user.displayName || user.display_name || user.username,
    handle: '@' + user.username.replace('@', ''),
    avatarUrl: buildAvatarUrl(address, user.avatarImageUrl || user.avatarUrl, deviceWidth(112)),
    coverUrl: buildCoverUrl(address, user.coverImageUrl || user.coverUrl),
    bio: user.bio || user.aboutMe,
  };
}

function image(className: string, src: string, srcset?: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  if (srcset) {
    img.setAttribute('fetchpriority', 'high');
    img.sizes = COVER_SIZES;
    img.srcset = srcset;
  }
  img.src = src;
  return img;
}

/** Fills the grey profile. Answers with its largest picture. */
function draw(card: Element, seed: FirstProfile): HTMLImageElement | undefined {
  const put = (part: string, el: Element) => card.querySelector('.bprof-' + part)?.replaceWith(el);
  const words = (part: string, value = '') => {
    const el = document.createElement('div');
    el.className = 'bprof-' + part + ' bprof-words';
    el.dir = 'auto';
    el.textContent = value;
    put(part, el);
  };
  const cover = seed.coverUrl ? image('bprof-cover', seed.coverUrl, cdnImageSrcSet(seed.coverUrl, COVER_WIDTHS)) : undefined;
  const face = seed.avatarUrl ? image('bprof-avatar', seed.avatarUrl) : undefined;
  if (cover) put('cover', cover);
  if (face) put('avatar', face);
  words('name', seed.name);
  words('handle', seed.handle);
  if (seed.bio?.trim()) {
    words('line', seed.bio.trim());
    card.querySelector('i.bprof-line')?.remove();
  }
  return cover || face;
}

export function startProfile(w: ProfileWindow, viewer: string | null, drawn: (photo?: HTMLImageElement) => void): void {
  const first = askProfile(w, viewer);
  const card = document.querySelector('#root .bprof-card');
  if (!first || !card) return drawn();
  if (first.seed) drawn(draw(card, first.seed));
  first.answer.then(answer => {
    if (first.seed) return;
    first.seed = seedFrom(answer);
    drawn(first.seed && card.isConnected ? draw(card, first.seed) : undefined);
  }).catch(() => drawn());
}
