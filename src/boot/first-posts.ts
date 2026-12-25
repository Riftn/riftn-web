/**
 * The first posts of Home, the post of a post link and the top of a profile,
 * drawn by the page itself on phones.
 *
 * The app needs a few hundred files before it can draw anything, and on a
 * phone that is seconds of grey boxes. The feed's first answer is there long
 * before (index.html asks for it at the start), and so are the posts from the
 * last visit. This puts their photo, name and words into the waiting cards of
 * the boot skeleton. The app replaces the whole skeleton with the real cards
 * in one go, in the same places.
 *
 * Built into index.html by src/build/first-posts-plugin.ts. Nothing here may
 * stop the page from starting: any surprise leaves the grey boxes as they are.
 */
import { firstPostCard, firstPostCards, FEED_IMAGE_SIZES, type FeedRow, type FirstPostCard } from './first-post-card';
import { homePostVisible } from '@/lib/home-post-visibility';
import { cdnImageSource } from '@/lib/media-url';
import { squeezeBlankLines } from '@/lib/post-caption';
import { readFirstPosts } from './first-posts-record';
import { askProfile, startProfile } from './first-profile';

/** How long the last visit's posts wait for the new ones, so a quick answer is drawn once. */
const FRESH_WAIT_MS = 600;
/** Phones show at most this many cards on the first screen. */
const CARDS = 2;

export interface BootBoost {
  /** Answer of /api/superpowers/slots. */
  slots: { tokenId: string | number; endsAt: string }[];
  /** Answer of /api/nft_info for the boost on top, when there is one. */
  post: FeedRow | null;
}

/** Code files that may load beside the first posts, so those are not last in a queue of 250. */
const CODE_AT_ONCE = 6;
/** The first posts never hold the rest of the code back longer than this. */
const QUEUE_LIMIT_MS = 5000;

interface BootWindow extends Window {
  __DEHUB_FEED__?: Promise<{ result?: FeedRow[]; signInRequired?: boolean } | null> | null;
  __DEHUB_FEED_VIEWER__?: string | null;
  __DEHUB_BOOST__?: Promise<BootBoost | null> | null;
  /** Where the page hands in the code files it wants early (index.html, vite.config.ts), while the first posts load. */
  __queueCode?: (files: DocumentFragment) => void;
  /** The post a post link is about (index.html, src/lib/post-prefetch.ts). */
  __postPrefetch?: { p: Promise<unknown> };
  /** The post someone tapped before the app was there to open it. */
  __firstPostTap__?: { id: string; at: number };
  /** The drawn cards, which the app keeps up until the real ones are ready (FirstPostBones). */
  __firstPosts__?: Element[];
}

function text(className: string, value: string, tag = 'div'): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.dir = 'auto';
  el.textContent = value;
  return el;
}

function picture(src: string, high: boolean, srcset?: string): HTMLImageElement {
  const img = document.createElement('img');
  img.alt = '';
  if (high) img.setAttribute('fetchpriority', 'high');
  if (srcset) {
    img.sizes = FEED_IMAGE_SIZES;
    img.srcset = srcset;
  }
  img.src = src;
  // A post minutes old may not have its smaller copies yet.
  img.onerror = () => {
    img.onerror = null;
    img.removeAttribute('srcset');
    img.src = cdnImageSource(src);
  };
  return img;
}

/** Puts a card where `slot` is. A new element, so the browser doesn't count a grey card as moved. */
function fill(slot: Element, card: FirstPostCard, first: boolean, more = ''): Element {
  const el = document.createElement('div');
  el.className = 'bskel-feed-card bfirst' + more;
  el.dataset.firstPost = card.id;

  const head = document.createElement('div');
  head.className = 'bskel-header';
  const face = document.createElement('div');
  face.className = 'bskel-avatar' + (card.avatar ? ' bfirst-face' : ' bskel-wash');
  if (card.avatar) face.append(picture(card.avatar, false));
  const who = document.createElement('div');
  who.className = 'bfirst-who';
  who.append(text('bfirst-name', card.name));
  if (card.handle) who.append(text('bfirst-handle', '@' + card.handle.replace(/^@/, '')));
  head.append(face, who);
  el.append(head);

  if (card.kind !== 'text') {
    const media = document.createElement('div');
    media.className = 'bskel-media bfirst-' + card.kind + (card.media ? '' : ' bskel-wash') + (card.media?.several ? ' bfirst-several' : '');
    if (card.media) {
      const { src, srcset, ratio, photo, glow } = card.media;
      media.style.setProperty('--ratio', String(ratio));
      media.style.setProperty('--photo', String(photo));
      if (glow) media.append(picture(glow, false));
      media.append(picture(src, first, srcset));
    }
    el.append(media);
  }

  const words = document.createElement('div');
  words.className = 'bfirst-words bfirst-words-' + card.kind;
  if (card.title) words.append(text('bfirst-title', card.title));
  if (card.body) words.append(text('bfirst-body', card.body, 'p'));
  if (card.body === null) words.append(text('bskel-wash bfirst-line', ''));
  el.append(words, text('bskel-wash bfirst-meta', ''));

  const actions = document.createElement('div');
  actions.className = 'bskel-actions';
  for (let i = 0; i < 4; i++) actions.append(text('bskel-wash', ''));
  el.append(actions);
  slot.replaceWith(el);

  // A caption that runs on shows its lines without the blank ones between
  // them, like FeedCaptionExpander does.
  const body = words.querySelector<HTMLElement>('.bfirst-body');
  if (body && card.body && body.scrollHeight > body.clientHeight + 1) body.textContent = squeezeBlankLines(card.body);
  return el;
}

/** The boosted post goes on top of the feed, so its answer belongs to the first posts too. */
function askBoost(viewer: string | null): Promise<BootBoost | null> {
  const token = viewer && localStorage.getItem('dehub_token');
  const get = (path: string) => fetch('https://api.dehub.io/api/' + path, {
    headers: { Accept: 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
  }).then(r => (r.ok ? r.json() : Promise.reject(r.status)));
  return get('superpowers/slots').then(async ({ result: slots }: { result: BootBoost['slots'] }) => {
    const top = slots.find(boost => !(Date.parse(boost.endsAt) <= Date.now()));
    return { slots, post: top ? await get('nft_info/' + top.tokenId).then(d => d.result || d) : null };
  }).catch(() => null);
}

/**
 * Lets the app's code files in a few at a time until the first posts are there.
 * On slow 4G those files otherwise share the line with the feed's 5 KB answer
 * and the first photo, and both arrive only when all of the code has.
 */
function queueCode(w: BootWindow): () => void {
  const waiting: ChildNode[] = [];
  let loading = 0;
  let open = false;
  const next = () => {
    while (waiting.length && (open || loading < CODE_AT_ONCE)) {
      const link = waiting.shift()!;
      loading++;
      link.addEventListener('load', done);
      link.addEventListener('error', done);
      document.head.append(link);
    }
  };
  const done = () => { loading--; next(); };
  w.__queueCode = files => { waiting.push(...files.childNodes); next(); };
  const release = () => {
    if (open) return;
    open = true;
    w.__queueCode = undefined;
    next();
  };
  setTimeout(release, QUEUE_LIMIT_MS);
  return release;
}

function whenShown(photo: HTMLImageElement | null | undefined, then: () => void): void {
  if (photo && !photo.complete) photo.decode().then(then, then);
  else then();
}

/** Tells the rest of the page that `cards` stand there, and lets the code through once the first photo does. */
function drawn(w: BootWindow, cards: Element[], release: () => void): void {
  document.documentElement.dataset.firstPosts = '';
  w.__firstPosts__ = cards;
  whenShown(cards[0].querySelector<HTMLImageElement>('.bskel-media img:last-child'), release);
  w.dispatchEvent(new Event('riftn:first-posts'));
}

/** A post link: the post itself, with all of its words, where the page will show it. */
function startPost(w: BootWindow, viewer: string | null): void {
  const slot = document.querySelector('#root .bskel-post-loader');
  if (!slot || !w.__postPrefetch) return;
  const release = queueCode(w);
  w.__postPrefetch.p.then(answer => {
    const row = ((answer as { result?: FeedRow } | null)?.result || answer) as FeedRow | null;
    const hidden = readFirstPosts(viewer)?.hidden || [];
    const card = row && row.postType !== 'live' && row.status !== 'pending' && homePostVisible(row, false)
      && !hidden.includes(String(row.minter).toLowerCase()) ? firstPostCard(row, true) : null;
    if (!card || !slot.isConnected) return release();
    drawn(w, [fill(slot, card, true, ' bfirst-post')], release);
  }).catch(release);
}

export function startFirstPosts(w: BootWindow = window as BootWindow): void {
  const html = document.documentElement;
  const look = html.dataset;
  if (localStorage.getItem('dhb_kids_mode') === '1') return;
  const viewer = (localStorage.getItem('dehub_wallet') || '').toLowerCase() || null;
  // Scroller and Immersive draw another kind of Home, post page and profile.
  if (look.theme === 'immersive' || look.theme === 'scroller' || !matchMedia('(max-width: 639px)').matches) {
    if ('bootProfile' in look) askProfile(w, viewer);
    return;
  }
  if ('bootProfile' in look) {
    const release = queueCode(w);
    return startProfile(w, viewer, photo => whenShown(photo, release));
  }
  if ('bootPost' in look) return 'bootLive' in look ? undefined : startPost(w, viewer);
  const slots = Array.from(document.querySelectorAll('#root .bskel-feed > .bskel-feed-card:not(.bskel-im)')).slice(0, CARDS);
  if (!slots.length || !('bootHome' in look) || look.phoneWelcome === 'on' || location.search || location.hash) return;
  const store = localStorage;
  const tab = store.getItem('dehub:defaultFeedTab');
  if (tab && tab !== 'home' && tab !== '"home"') return;
  if (/"home":"(?:list|grid)"/.test(store.getItem('feed-view-mode') || '')) return;

  const saved = readFirstPosts(viewer);
  const hidden: string[] = JSON.parse(store.getItem('dehub-deleted-posts') || '[]').concat(saved?.hidden || []);
  // Without a saved copy, only a signed-out visitor on the normal feed is sure
  // to see exactly these posts.
  const usual = saved || (!viewer && !store.getItem('dehub:feedToggles') && !sessionStorage.getItem('feed-filter-states'));

  let shown = '';
  const draw = (cards: FirstPostCard[]) => {
    const key = cards.map(card => card.id).join();
    // Once someone reads or scrolls, or the app is there, leave the cards alone.
    if (!key || key === shown || touched || !slots[0].isConnected) return;
    shown = key;
    cards.forEach((card, i) => { slots[i] = fill(slots[i], card, i === 0); });
    drawn(w, slots, release);
  };

  let touched = false;
  const onTouch = () => { if (shown) touched = true; };
  addEventListener('touchstart', onTouch, { passive: true, once: true });
  addEventListener('scroll', onTouch, { passive: true, once: true, capture: true });
  // The app opens the tapped post as soon as it is there (HomeFeed).
  document.getElementById('root')?.addEventListener('click', event => {
    const card = (event.target as Element | null)?.closest?.('[data-first-post]');
    if (!card) return;
    w.__firstPostTap__ = { id: card.getAttribute('data-first-post')!, at: Date.now() };
    card.classList.add('bfirst-tapped');
  });

  // Someone who was here today has the code and these photos already: nothing to queue for.
  const release = saved ? () => {} : queueCode(w);
  const showSaved = () => {
    if (!shown && saved) draw(firstPostCards(saved.rows, hidden, null, CARDS));
    if (!shown) release();
  };
  if (!usual || !w.__DEHUB_FEED__ || (w.__DEHUB_FEED_VIEWER__ ?? null) !== viewer) return showSaved();
  w.__DEHUB_BOOST__ = askBoost(viewer);
  const wait = setTimeout(showSaved, FRESH_WAIT_MS);
  Promise.all([w.__DEHUB_FEED__, w.__DEHUB_BOOST__]).then(([feed, boost]) => {
    if (!feed?.result?.length || feed.signInRequired || !boost) return showSaved();
    clearTimeout(wait);
    draw(firstPostCards(feed.result, hidden, boost.post, CARDS));
  }).catch(showSaved);
}
