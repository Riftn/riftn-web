/**
 * A profile link, before the app is there. The person's cover, photo and name
 * go into the grey profile that index.html shows on phones (`.bprof`), and the
 * app draws the same ones next (ProfileSkeleton) from the same answer.
 */
import { buildAvatarUrl, buildCoverUrl, cdnImageSrcSet, deviceWidth } from '@/lib/media-url';
import { defaultBannerNumber } from '@/lib/default-banner';
import { holdPagePosts } from '@/lib/page-posts';
import type { FeedRow } from './first-post-card';
import { readFirstPosts } from './first-posts-record';

export interface FirstProfile {
  name?: string;
  /** With its @. */
  handle?: string;
  avatarUrl?: string;
  coverUrl?: string;
  walletAddress?: string;
  /** What stands there for people without a cover, once it is drawn. */
  defaultCover?: string;
  bio?: string;
  customs?: Record<string, unknown>;
  /** They arranged their posts themselves. */
  hasCustomOrder?: boolean;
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
  /** The profile as everybody gets it, to draw a member's first screen from. */
  sent?: Promise<unknown> | null;
  seed?: FirstProfile;
}

export type ProfileWindow = Window & {
  __firstProfile__?: FirstProfileState;
  /** What the edge sent along with the page, as everybody gets it. Members only get it with `drawing`. */
  __firstAnswer?: (path: string, drawing?: boolean) => Promise<unknown> | null;
  /** What it sent some hours ago at most, once the server gave no answer. Only to draw from. */
  __lastAnswers?: Record<string, unknown>;
};

const MAX_AGE = 20_000;
/** The answer that there is no such profile. */
const GONE = {};
/** The file names of the default covers, with spaces between them: the build knows them last (first-posts-plugin.ts). */
const DEFAULT_COVERS = '%DEFAULT_COVERS%';
/** The address and public key of the database, with a space between them: filled in by the build as well. */
const DATABASE = '%PUBLIC_DATABASE%';
export const COVER_WIDTHS = [480, 736, 1100, 1500];
export const COVER_SIZES = '(min-width: 1024px) 700px, 100vw';

/** Said when an older copy comes late, or goes again: the app's own grey profile looks at the seed once more. */
export const LATE_PROFILE = 'riftn:late-profile';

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
  const answer = await first.answer;
  return answer === GONE ? null : answer;
}

/** Same request as getAccountByUsername. When the sign-in has to be renewed first, the app asks. */
export function askProfile(w: ProfileWindow, viewer: string | null): FirstProfileState | null {
  const raw = decodeURIComponent(location.pathname.split('/')[1]);
  const token = localStorage.getItem('dehub_token');
  const renew = !!token && !(parseInt(localStorage.getItem('dehub_token_expires_at') || '', 10) > Date.now() + 5000);
  const name = raw.replace('@', '').trim();
  const open = 'account_info/' + encodeURIComponent(name);
  const path = open + (viewer ? '?address=' + viewer : '');
  const everybodys = token ? w.__firstAnswer?.(open, true) : null;
  if (renew && !everybodys) return null;
  const ask = () => fetch('https://api.dehub.io/api/' + path, {
    headers: { Accept: 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
  }).then(r => (r.ok ? r.json() : r.status === 404 ? GONE : null));
  // The edge sends it along with the page when it can (firstAnswers in CLOUDFLARE_WORKER_SEO.js).
  const sent = w.__firstAnswer?.(path);
  const first: FirstProfileState = {
    path: location.pathname, name, viewer, signedIn: !!token, at: renew ? 0 : Date.now(), sent: everybodys,
    answer: renew ? Promise.resolve(null) : (sent ? sent.then(answer => answer || ask()) : ask()).catch(() => null),
  };
  // Seen before: the app keeps every opened profile (use-dehub-profile.ts).
  const kept = JSON.parse(localStorage.getItem('dehub-profile-cache:' + raw) || 'null');
  if (kept?.data?.name) first.seed = kept.data;
  return (w.__firstProfile__ = first);
}

function seedFrom(answer: unknown, hidden: string[]): FirstProfile | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const user = (answer as any)?.result || answer;
  const address = user?.address || user?.wallet_address;
  if (!address || !user.username || user.youBlocked || user.blockedYou || user.isBanned || hidden.includes(String(address).toLowerCase())) return;
  return {
    name: user.displayName || user.display_name || user.username,
    handle: '@' + user.username.replace('@', ''),
    avatarUrl: buildAvatarUrl(address, user.avatarImageUrl || user.avatarUrl, deviceWidth(112)),
    coverUrl: buildCoverUrl(address, user.coverImageUrl || user.coverUrl),
    walletAddress: address,
    bio: user.bio || user.aboutMe,
    customs: user.customs,
    hasCustomOrder: !!user.profileOrderAt,
  };
}

/**
 * What a profile's page waits for before it shows (`holdForReveal` in
 * ProfilePage), asked for while the app is still loading. Each address is
 * spelled exactly as the page asks: only then does it find this answer.
 * A member's requests carry their token, so theirs are left to the app.
 * Returns the posts on the profile's first tab.
 */
export function askProfileDetails(seed: FirstProfile | undefined, viewer: string | null, database = DATABASE): Promise<FeedRow[]> | undefined {
  const wallet = seed?.walletAddress;
  if (!wallet || viewer || localStorage.getItem('dehub_token')) return;
  const [base, key] = database.split(' ');
  const api = 'https://api.dehub.io/api/';
  for (const href of [
    `${api}profile_counts/${wallet}`,
    `${api}users/${wallet}/milestones`,
    `${api}live-overlay/creator/${wallet}/pet`,
    `${api}stories/highlights/of/${wallet.toLowerCase()}`,
    key && `${base}/rest/v1/pinned_communities?select=*%2Ccommunities%28*%29&wallet_address=eq.${wallet.toLowerCase()}&order=display_order.asc&apikey=${key}`,
  ]) {
    if (href) document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href }));
  }
  const tab = seed.customs?.defaultProfileTab;
  if ((tab && tab !== 'home') || /[?&](?:tab|playlist|id)=/.test(location.search)) return;
  const url = `${api}feed?page=1&limit=10&minter=${wallet}&sortBy=${seed.hasCustomOrder ? 'custom' : 'createdAt'}&sortOrder=desc&status=all`;
  const answer = fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout?.(8000) })
    .then((response) => (response.ok ? response.json() : null)).catch(() => null);
  holdPagePosts(url, answer);
  return answer.then((posts) => posts?.result ?? []);
}

/** Where no profile is drawn early (computers): its cover is on its way before the app, and so is the rest. */
export function warmProfile(w: ProfileWindow, viewer: string | null, known: (seed: FirstProfile | undefined) => void): void {
  const first = askProfile(w, viewer);
  const warm = (seed: FirstProfile | undefined) => {
    if (seed?.coverUrl) image('bprof-cover', seed.coverUrl, cdnImageSrcSet(seed.coverUrl, COVER_WIDTHS));
    known(seed);
  };
  if (first?.seed) warm(first.seed);
  else void first?.answer.then((answer) => warm(seedFrom(answer, readFirstPosts(viewer)?.hidden || [])));
}

function image(className: string, src: string, srcset?: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  if (className === 'bprof-cover') img.setAttribute('fetchpriority', 'high');
  if (srcset) {
    img.sizes = COVER_SIZES;
    img.srcset = srcset;
  }
  img.src = src;
  return img;
}

export function defaultCover(wallet: string | undefined, files = DEFAULT_COVERS): string | undefined {
  const file = wallet && files.split(' ')[defaultBannerNumber(wallet) - 1];
  return file ? '/' + file : undefined;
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
  if (!seed.coverUrl) seed.defaultCover = defaultCover(seed.walletAddress);
  const cover = seed.coverUrl ? image('bprof-cover', seed.coverUrl, cdnImageSrcSet(seed.coverUrl, COVER_WIDTHS))
    : seed.defaultCover ? image('bprof-cover', seed.defaultCover) : undefined;
  const face = seed.avatarUrl ? image('bprof-avatar', seed.avatarUrl) : undefined;
  if (cover) put('cover', cover);
  if (face) put('avatar', face);
  words('name', seed.name);
  words('handle', seed.handle);
  if (seed.bio?.trim()) {
    words('line', seed.bio.trim());
    card.querySelector('i.bprof-line')?.remove();
  }
  if (seed.customs?.publicTimeZone) {
    const time = document.createElement('i');
    time.className = 'bskel-wash bprof-time';
    card.querySelector('.bprof-stats')?.before(time);
  }
  return cover || face;
}

export function startProfile(w: ProfileWindow, viewer: string | null, drawn: (photo?: HTMLImageElement) => void): void {
  const first = askProfile(w, viewer);
  const card = document.querySelector('#root .bprof-card');
  if (!first || !card) return drawn();
  if (first.seed) drawn(draw(card, first.seed));
  const hidden = readFirstPosts(viewer)?.hidden || [];
  let refused = false;
  const show = (answer: unknown) => {
    if (first.seed || refused) return;
    first.seed = seedFrom(answer, hidden);
    if (first.seed) drawn(card.isConnected ? draw(card, first.seed) : undefined);
    else refused = !!answer;
  };
  const open = 'account_info/' + encodeURIComponent(first.name);
  const grey = card.innerHTML;
  // The edge had 2.5 seconds, or an error: the profile as it was a while ago.
  void w.__firstAnswer?.(open, true)?.then((sent) => {
    const last = w.__lastAnswers?.[open];
    if (sent || !last || first.seed) return;
    show(last);
    const older = first.seed;
    if (!older) return;
    window.dispatchEvent(new Event(LATE_PROFILE));
    void first.answer.then((answer) => {
      if (!answer || first.seed !== older) return;
      first.seed = seedFrom(answer, hidden);
      window.dispatchEvent(new Event(LATE_PROFILE));
      if (!card.isConnected) return;
      card.innerHTML = grey;
      if (first.seed) draw(card, first.seed);
    });
  });
  // Whichever comes first.
  Promise.allSettled([first.sent?.then(show), first.answer.then(show)]).then(() => { if (!first.seed) drawn(undefined); });
}
