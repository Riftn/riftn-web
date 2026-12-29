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
import { LINK_SIGN, WIDE_FROM, firstLive, firstPostCard, firstPostCards, FEED_IMAGE_SIZES, type FeedRow, type FirstLinks, type FirstLive, type FirstPostCard } from './first-post-card';
import { homePostVisible } from '@/lib/home-post-visibility';
import { compactPreview, getLinkPreviewFavicon, type LinkCard } from '@/lib/link-card';
import { cdnImageSource } from '@/lib/media-url';
import { outsideImage } from '@/lib/outside-image';
import { plainAddress } from '@/lib/plain-address';
import { squeezeBlankLines } from '@/lib/post-caption';
import { hasFreshRows, readFirstPosts } from './first-posts-record';
import { HOME_START_ID } from './home-start';
import { askProfileDetails, firstProfileSeed, startProfile, warmProfile, type FirstProfile } from './first-profile';

/** The request index.html makes for Home's first posts. */
const FEED_PATH = 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=all';
/** How long older posts wait for the new ones, so a quick answer is drawn once. */
const FRESH_WAIT_MS = 600;
/** How long a new post's photo may keep the posts from the phone's own memory on top. */
const START_LIMIT_MS = 2000;
/** The clock of a live runs this long: by then the app has its own. */
const LIVE_CLOCK_MS = 30_000;
/** Phones show at most this many cards on the first screen. */
const CARDS = 2;

export interface BootBoost {
  /** Answer of /api/superpowers/slots. */
  slots: { tokenId: string | number; endsAt: string }[];
  /** Answer of /api/nft_info for the boost on top, when there is one. */
  post: FeedRow | null;
}

/** Code files that may load at a time while the page waits for the posts' answer. */
const CODE_AT_ONCE = 6;
const CODE_AT_ONCE_SLOW = 3;
/** Below this many megabits a second, the first photo has the line to itself. */
const SLOW_LINE = 2;
/** The first posts never hold the rest of the code back longer than this. */
const QUEUE_LIMIT_MS = 5000;
/** The first cards never hold the full styles back longer than this. */
const STYLES_LIMIT_MS = 1500;

interface BootWindow extends Window {
  __DEHUB_FEED__?: Promise<{ result?: FeedRow[]; signInRequired?: boolean } | null> | null;
  __DEHUB_FEED_VIEWER__?: string | null;
  /** What the edge sent along with the page, as everybody gets it (firstAnswers in CLOUDFLARE_WORKER_SEO.js). Members only get it with `drawing`. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  __firstAnswer?: (path: string, drawing?: boolean) => Promise<any> | null;
  /** How long the edge itself waited for that, in ms. */
  __firstAnswerWait?: number;
  /** What it sent some hours ago at most: for Home when it holds nothing newer, for the rest when the server gave no answer. Only to draw from. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  __lastAnswers?: Record<string, any> & { links?: FirstLinks };
  /** The running boosts, asked for together with the feed (index.html). */
  __DEHUB_SLOTS__?: Promise<{ result: BootBoost['slots'] }>;
  __DEHUB_BOOST__?: Promise<BootBoost | null> | null;
  /** The names of the code files are here: nothing may be asked for before that (src/boot/code-names.ts). */
  __codeReady?: Promise<boolean>;
  /** Where the page hands in the code files it wants early (index.html, vite.config.ts), while the first posts load. */
  __queueCode?: (files: DocumentFragment) => void;
  /** While the first photo loads: resolves once it is there. The app starts after it (vite.config.ts). */
  __firstPhoto?: Promise<void>;
  /** Resolves once the first cards are on the screen, or won't come. The full styles go after it (vite.config.ts). */
  __firstCards?: Promise<void>;
  /** What the first posts' links are about, sent along like the answers above. */
  __firstLinks?: FirstLinks;
  /** The post a post link is about (index.html, src/lib/post-prefetch.ts). */
  __postPrefetch?: { p: Promise<unknown> };
  /** The same post as the edge sent it along, for a member as well. */
  __postSent?: Promise<unknown> | null;
  /** Starts the app, when the first paint came before the page itself. */
  __pageHere?: () => void;
  /** Someone touched or scrolled Home as it came from the phone's own memory. */
  __startTouched__?: boolean;
  /** The post someone tapped before the app was there to open it. */
  __firstPostTap__?: { id: string; at: number };
  /** The drawn cards, which the app keeps up until the real ones are ready (FirstPostBones). */
  __firstPosts__?: Element[];
  __drawPosts?: PostsDrawer;
  /** The live of a link, which the app keeps up until its room is ready (src/lib/live-room-route.ts). */
  __firstLive__?: Element;
}

function text(className: string, value: string, tag = 'div'): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.dir = 'auto';
  el.textContent = value;
  return el;
}

/** Words with the app's sign in the place of each link. */
function wordsOf(className: string, value: string, tag?: string): HTMLElement {
  const el = text(className, '', tag);
  value.split(LINK_SIGN).forEach((part, i) => {
    if (i) el.append(text('bfirst-sign', '', 'i'));
    el.append(part);
  });
  return el;
}

/** The next post is mostly below the screen: its photo comes after the first one, not beside it. */
let afterFirst: (() => void)[] = [];

function picture(src: string, high: boolean, srcset?: string, waits = false): HTMLImageElement {
  const img = document.createElement('img');
  img.alt = '';
  if (high) img.setAttribute('fetchpriority', 'high');
  // A post minutes old may not have its smaller copies yet.
  img.onerror = () => {
    // Not there at all: a live throws its older frames away.
    img.onerror = () => img.remove();
    img.removeAttribute('srcset');
    img.src = cdnImageSource(src);
  };
  const load = () => {
    img.style.visibility = '';
    if (srcset) {
      img.sizes = FEED_IMAGE_SIZES;
      img.srcset = srcset;
    }
    img.src = src;
  };
  // A picture without an address is an empty frame until then.
  if (waits) {
    img.style.visibility = 'hidden';
    afterFirst.push(load);
  } else load();
  return img;
}

/** The top card of a comic, as ComicDeck frames it. The fan behind it comes with the app. */
function comicCard(comic: NonNullable<FirstPostCard['comic']>, photo: HTMLImageElement, wide: boolean): HTMLElement {
  const top = text('bcomic-top', '');
  top.append(text('', comic.name, 'em'), text('', '01 / ' + String(comic.pages).padStart(2, '0'), 'span'));
  const face = document.createElement('div');
  face.className = 'bcomic-face';
  face.style.background = comic.face;
  face.append(top, photo, text('bcomic-cap', comic.caption));
  const card = document.createElement('div');
  card.className = 'bcomic' + (wide ? ' bcomic-wide' : '');
  card.style.background = comic.foil;
  card.append(face);
  return card;
}

/** The card of a post's link, as LinkPreviewContent lays it out. */
function linkBox(link: LinkCard, first: boolean): HTMLElement {
  const box = text('bfirst-link', '');
  const domain = compactPreview(link.url).siteName;
  const about = text('', '');
  if (link.image) {
    const media = text('bfirst-link-media bskel-media', '');
    media.append(picture(outsideImage(link.image), first, undefined, !first));
    box.append(media);
  }
  about.append(text('bfirst-link-site', link.image ? link.siteName || domain : domain));
  if (link.title && link.title !== domain) about.append(text('bfirst-link-title', link.title));
  else about.classList.add('bfirst-link-bare');
  if (link.description) about.append(text('bfirst-link-about', link.description));
  const foot = text('bfirst-link-text', '');
  if (!link.image) {
    const tile = text('bfirst-link-tile', '');
    tile.append(picture(getLinkPreviewFavicon(link.url)!, false));
    foot.append(tile);
  }
  foot.append(about);
  box.append(foot);
  return box;
}

/** Puts a card where `slot` is. A new element, so the browser doesn't count a grey card as moved. */
function fill(slot: Element, card: FirstPostCard, first: boolean, more = ''): Element {
  const el = document.createElement('div');
  // Immersive has the picture above the author, and lays the author of the top post out by its shape.
  const top = slot.hasAttribute('data-skeleton-first');
  const kind = card.comic ? 'comic' : card.song ? 'song' : card.live ? 'live' : card.kind === 'video' && top && (card.media?.ratio ?? 1) >= 1 ? 'wide' : card.kind;
  el.className = 'bskel-feed-card bfirst bfirst-of-' + kind + more;
  el.dataset.firstPost = card.id;
  if (top) el.dataset.skeletonFirst = '';
  if (card.reposted) el.classList.add('bfirst-reposted');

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
    // On a computer whole films, and photos that aren't wide, run to the card's edges.
    const edge = card.kind === 'video' ? !card.media || card.media.glow : card.media && !card.media.several && !card.comic && (card.media.photo ?? 1) < WIDE_FROM;
    if (edge) media.classList.add('bfirst-edge');
    if (card.song) {
      media.className = 'bskel-media bfirst-song';
      const name = document.createElement('div');
      name.className = 'bfirst-song-name';
      if (card.song.cover) name.append(picture(card.song.cover, false));
      const lines = document.createElement('div');
      lines.append(wordsOf('', card.title || '\u00a0'), text('', card.song.by));
      name.append(lines);
      media.append(name, text('bfirst-stage', ''));
    } else if (card.media) {
      const { src, srcset, ratio, photo: shape, glow } = card.media;
      media.style.setProperty('--ratio', String(ratio));
      media.style.setProperty('--photo', String(shape));
      if (glow) media.append(picture(glow, false, undefined, !first));
      const photo = picture(src, first, srcset, !first);
      media.append(card.comic ? comicCard(card.comic, photo, ratio > 1) : photo);
      if (card.comic) media.classList.replace('bfirst-image', 'bfirst-comic');
      if (card.comic && card.comic.pages > 1) media.classList.add('bfirst-pages');
    }
    el.append(media);
  }

  if (card.article) {
    const media = document.createElement('div');
    media.className = 'bskel-media bfirst-cover';
    media.append(picture(card.article.cover, first), text('', card.article.title, 'b'));
    el.append(media);
  }

  const words = document.createElement('div');
  words.className = 'bfirst-words bfirst-words-' + card.kind;
  if (card.title) words.append(wordsOf('bfirst-title', card.title));
  if (card.body) words.append(wordsOf('bfirst-body', card.body, 'p'));
  if (card.body === null) words.append(text('bskel-wash bfirst-line', ''));
  el.append(words, text('bskel-wash bfirst-meta', ''));

  const actions = document.createElement('div');
  actions.className = 'bskel-actions';
  for (let i = 0; i < 4; i++) actions.append(text('bskel-wash', ''));
  el.append(actions);
  if (card.link) words.append(linkBox(card.link, first));
  slot.replaceWith(el);
  return el;
}

/**
 * Words that run on have "Show more" under them, and a caption shows its lines
 * without the blank ones between them, like FeedCaptionExpander does. For all
 * cards together once they stand there: measured one by one, the phone laid
 * the page out again for each of them before it showed any.
 */
function measure(cards: [Element, FirstPostCard][]): void {
  const long = cards.flatMap(([el, card]) => {
    const body = card.body && el.querySelector<HTMLElement>('.bfirst-body');
    return body ? [{ card, body, runsOn: () => body.scrollHeight > body.clientHeight + 1 }] : [];
  }).filter(({ runsOn }) => runsOn());
  for (const { card, body, runsOn } of long) {
    const say = (value: string) => body.replaceChildren(...wordsOf('', value).childNodes);
    if (card.kind !== 'text') say(squeezeBlankLines(card.body!));
    if (runsOn()) body.after(text('bfirst-more', ''));
    else {
      say(card.body!);
      body.style.display = 'block';
    }
  }
}

/** A drawn card's photo, when any of it is on the screen. */
function leadPhoto(card: Element): HTMLImageElement | undefined {
  const photo = Array.from(card.querySelectorAll<HTMLImageElement>('.bskel-media img')).pop();
  return photo && photo.getBoundingClientRect().top < innerHeight ? photo : undefined;
}

interface Home { rows: FeedRow[]; boosted: FeedRow | null }

const runningBoost = (slots: BootBoost['slots']) => slots.find(boost => !(Date.parse(boost.endsAt) <= Date.now()));

/**
 * Home as everybody gets it, which the edge sent along with the page. A
 * member's own answer takes a trip of its own, and after a day away their
 * sign-in has to be renewed before the app can even ask. The newest posts are
 * the same for all.
 */
async function sentHome(w: BootWindow): Promise<Home | null> {
  const [feed, boosts] = await Promise.all([w.__firstAnswer?.(FEED_PATH, true), w.__firstAnswer?.('superpowers/slots', true)]);
  if (!feed?.result?.length || !Array.isArray(boosts?.result)) return null;
  const top = runningBoost(boosts.result);
  const answer = top && await w.__firstAnswer?.('nft_info/' + top.tokenId, true);
  return top && !answer ? null : { rows: feed.result, boosted: answer ? answer.result || answer : null };
}

/** Home as somebody else got it a while ago, for when our server is slow or does not answer at all. */
function lastHome({ __lastAnswers: last }: BootWindow): Home | null {
  const rows: FeedRow[] | undefined = last?.[FEED_PATH]?.result;
  if (!rows?.length) return null;
  const top = runningBoost(last?.['superpowers/slots']?.result || []);
  const boosted = top && last?.['nft_info/' + top.tokenId];
  return { rows, boosted: boosted ? boosted.result || boosted : null };
}

/** The boosted post goes on top of the feed, so its answer belongs to the first posts too. */
function askBoost(w: BootWindow, viewer: string | null): Promise<BootBoost | null> {
  const token = viewer && localStorage.getItem('dehub_token');
  const get = (path: string) => fetch('https://api.dehub.io/api/' + path, {
    headers: { Accept: 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
  }).then(r => (r.ok ? r.json() : Promise.reject(r.status)));
  return (w.__DEHUB_SLOTS__ ?? get('superpowers/slots')).then(async ({ result: slots }: { result: BootBoost['slots'] }) => {
    const top = runningBoost(slots);
    if (!top) return { slots, post: null };
    const path = 'nft_info/' + top.tokenId;
    const answer = (await w.__firstAnswer?.(path)) || await get(path);
    return { slots, post: answer.result || answer };
  }).catch(() => null);
}

/**
 * Lets the app's code files in a few at a time until the first photo is there,
 * and none beside it on a slow line. On slow 4G those files otherwise share the
 * line with the posts' answer and the photo, and the photo arrives only when
 * all of the code has. The app needs every one of them before it can start, so
 * going after the photo costs it next to nothing there. A quick line has room
 * for both, and waiting would only start the app later.
 */
function slowLine(): boolean {
  const { downlink = Infinity } = (navigator as Navigator & { connection?: { downlink?: number } }).connection ?? {};
  const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  // What this page itself took. Nothing to go by when it came from the cache.
  const took = page?.transferSize > 20_000 && page.responseEnd - page.responseStart;
  // Its end can have stood open for the posts' answer, which says nothing about the line.
  const answerWait = (window as BootWindow).__firstAnswerWait;
  return downlink < SLOW_LINE || (!!took && took > (answerWait ? answerWait + 100 : 0) && (page.transferSize * 8) / took / 1000 < SLOW_LINE);
}
interface CodeQueue {
  /** The photo is on its way: on a slow line, only what is loading already goes on. */
  hold: () => void;
  /** Everything else at once. */
  release: () => void;
}
const NO_QUEUE: CodeQueue = { hold: () => {}, release: () => {} };
function queueCode(w: BootWindow): CodeQueue {
  const waiting: ChildNode[] = [];
  let loading = 0;
  let open = false;
  let held = false;
  let named = !w.__codeReady;
  /** The app's first file, last of those it starts with (index.html's boot-preloads). */
  let entry: 'waiting' | 'asked' | 'here' = 'waiting';
  let photoShown = () => {};
  const next = () => {
    const most = held ? 0 : slowLine() ? CODE_AT_ONCE_SLOW : CODE_AT_ONCE;
    // With the photo there, what the app starts with goes at once, and the rest
    // after it: side by side they made its start half a second later.
    while (named && waiting.length && (open ? entry !== 'asked' : loading < most)) {
      const link = waiting.shift()!;
      const first = (link as HTMLElement).dataset?.entry !== undefined;
      if (first) entry = 'asked';
      const done = () => {
        loading--;
        if (first) entryHere();
        else next();
      };
      loading++;
      link.addEventListener('load', done);
      link.addEventListener('error', done);
      document.head.append(link);
    }
  };
  const queue = (files: DocumentFragment) => { waiting.push(...files.childNodes); next(); };
  const closeQueue = () => { if (w.__queueCode === queue) w.__queueCode = undefined; };
  const entryHere = () => {
    entry = 'here';
    if (open) closeQueue();
    next();
  };
  w.__queueCode = queue;
  void w.__codeReady?.then(mapped => {
    named = true;
    // An older browser runs the files from other addresses than these.
    if (!mapped) waiting.length = 0;
    next();
  });
  const release = () => {
    if (open) return;
    open = true;
    if (entry === 'here') closeQueue();
    photoShown();
    next();
  };
  setTimeout(() => { release(); entryHere(); }, QUEUE_LIMIT_MS);
  const hold = () => {
    if (open || !slowLine()) return;
    held = true;
    w.__firstPhoto ??= new Promise(done => { photoShown = done; });
  };
  return { hold, release };
}

/**
 * A phone needs a third of a second to take in the app's full styles, and
 * nothing else can be drawn in that time. The cards only need what is in
 * index.html, so they go first. Call the answer once they stand there, or when
 * they won't come.
 */
function holdStyles(w: BootWindow): () => void {
  let go = () => {};
  w.__firstCards = new Promise<void>(done => { go = done; });
  setTimeout(go, STYLES_LIMIT_MS);
  // After the frame that shows them.
  return () => { requestAnimationFrame(() => setTimeout(go)); };
}

function whenShown(photo: HTMLImageElement | null | undefined, then: () => void): void {
  if (photo && !photo.complete) photo.decode().then(then, then);
  else then();
}

/** Tells the rest of the page that `cards` stand there, and lets the code through once the first photo does. */
function drawn(w: BootWindow, cards: Element[], queue: CodeQueue): void {
  document.documentElement.dataset.firstPosts = '';
  w.__firstPosts__ = cards;
  queue.hold();
  const next = afterFirst;
  afterFirst = [];
  whenShown(cards.map(leadPhoto).find(Boolean), () => {
    queue.release();
    next.forEach(load => load());
  });
  w.dispatchEvent(new Event('riftn:first-posts'));
}

const postAnswers = (w: BootWindow) => [w.__postSent, w.__postPrefetch?.p].filter(Boolean) as Promise<unknown>[];

/** The post in an answer, if this person sees it. */
function postOf(viewer: string | null, answer: unknown): FeedRow | null {
  const row = ((answer as { result?: FeedRow } | null)?.result || answer) as FeedRow | null;
  const hidden = readFirstPosts(viewer)?.hidden || [];
  return row && row.status !== 'pending' && homePostVisible(row, false) && !hidden.includes(String(row.minter).toLowerCase()) ? row : null;
}

function postCard(w: BootWindow, viewer: string | null, answer: unknown): FirstPostCard | null {
  const row = postOf(viewer, answer);
  return row && row.postType !== 'live' ? firstPostCard(row, true, w.__firstLinks) : null;
}

const two = (n: number) => String(n).padStart(2, '0');

/** The top of a live's room, over its picture. */
function liveRoom(live: FirstLive): HTMLElement {
  const room = text('blive' + (live.fills ? ' blive-fills' : ''), '');
  const head = text('blive-head', '');
  const face = text('blive-face', '');
  if (live.avatar) face.append(picture(live.avatar, false));
  head.append(face, text('', live.name, 'b'));
  room.append(picture(live.picture, true), head);
  if (live.startedAt) {
    const tag = text('blive-tag', 'LIVE', 'span');
    const clock = text('', '', 'span');
    const tick = () => {
      const s = Math.max(0, Math.floor((Date.now() - live.startedAt!) / 1000));
      const m = Math.floor(s / 60) % 60;
      clock.textContent = (s < 3600 ? m : Math.floor(s / 3600) + ':' + two(m)) + ':' + two(s % 60);
    };
    tick();
    const timer = setInterval(tick, 1000);
    setTimeout(() => clearInterval(timer), LIVE_CLOCK_MS);
    const line = text('blive-line', '');
    // The app has this word in the visitor's language.
    if (!/^en\b/i.test(new URLSearchParams(location.search).get('hl') || localStorage.getItem('user-preferred-language') || navigator.language)) tag.textContent = '';
    line.append(tag, clock);
    room.append(line);
  }
  return room;
}

/** A live has a phone's or tablet's whole screen, in every look. */
function startLive(w: BootWindow, viewer: string | null, answer: unknown, queue = NO_QUEUE): boolean {
  const row = postOf(viewer, answer);
  const live = !w.__firstLive__ && row && matchMedia('(max-width: 1023px)').matches && firstLive(row);
  if (!live) return !!w.__firstLive__;
  const room = w.__firstLive__ = liveRoom(live);
  document.querySelector('#root > .bskel')?.append(room);
  queue.hold();
  whenShown(room.querySelector('img'), queue.release);
  w.dispatchEvent(new Event('riftn:first-posts'));
  return true;
}

/** Where no post is drawn early (computers): its photo is on its way before the app. */
function warmPost(w: BootWindow, viewer: string | null): void {
  void Promise.race(postAnswers(w)).then(answer => {
    if (startLive(w, viewer, answer)) return;
    const card = postCard(w, viewer, answer);
    if (card?.article) picture(card.article.cover, true);
    else if (card?.media) picture(card.media.src, true, card.media.srcset);
  });
}

/** A post link: the post itself, with all of its words, where the page will show it. */
function startPost(w: BootWindow, viewer: string | null): void {
  const slot = document.querySelector('#root .bskel-post-loader');
  const answers = postAnswers(w);
  if (!slot || !answers.length) return;
  const queue = queueCode(w);
  const stylesNext = holdStyles(w);
  /** The card as it was a while ago, while the server gives no answer. */
  let older: Element | undefined;
  let gone = false;
  const draw = (answer: unknown, late = false) => {
    // An older copy can't say that a live is still on.
    if (!late && startLive(w, viewer, answer, queue)) return void stylesNext();
    const card = postCard(w, viewer, answer);
    const place = older || slot;
    // By then the app's own loading page can be up: it takes the card in (useDrawnPost).
    if (card && (late || place.isConnected)) {
      const el = fill(place, card, true, ' bfirst-post');
      measure([[el, card]]);
      older = undefined;
      drawn(w, [el], queue);
      stylesNext();
      return el;
    }
    // An answer without a card: taken down, or not for everybody to see any more.
    if (!card && answer) {
      gone = true;
      if (older) w.__firstPosts__ = [];
      older?.replaceWith(slot);
      older = undefined;
    }
  };
  // The edge had 2.5 seconds, or an error.
  void w.__postSent?.then(answer => {
    const last = Object.entries(w.__lastAnswers || {}).find(([path]) => path.startsWith('nft_info/'));
    if (!answer && !gone && last) older = draw(last[1], true);
  });
  // Whichever comes first. The rest waits for a card no longer than for both.
  Promise.allSettled(answers.map(answer => answer.then(value => { draw(value); }))).then(() => {
    if (slot.isConnected) queue.release();
    stylesNext();
  });
}

/** Home from the phone's own memory (home-start.ts) covers the page until the posts stand in there too. */
function takeOver(w: BootWindow): void {
  if (!document.getElementById(HOME_START_ID) || !document.getElementById('root')) return;
  // The app may start now (startEntryAfterFirstPaintPlugin in vite.config.ts).
  setTimeout(() => w.__pageHere?.());
  const leave = () => document.querySelectorAll('[data-home-start]').forEach(el => el.remove());
  void (w.__firstCards ?? Promise.resolve()).then(() => {
    whenShown(w.__firstPosts__?.map(leadPhoto).find(Boolean), leave);
    setTimeout(leave, START_LIMIT_MS);
  });
}

/** Draws the first posts of another page's feed into its grey cards (src/boot/page-row.ts). */
export type PostsDrawer = (feed: Element, rows: FeedRow[]) => void;
const drawPosts = (w: BootWindow): PostsDrawer => (feed, rows) => {
  const slots = Array.from(feed.querySelectorAll('.bskel-feed-card:not(.bskel-im)'));
  const cards: FirstPostCard[] = [];
  for (const row of rows.slice(0, CARDS)) {
    const card = row.postType === 'live' ? null : firstPostCard(row, false, w.__firstLinks);
    if (!card) break;
    // Only Home says who reposted it, above the card.
    cards.push({ ...card, reposted: false });
    if (card.openEnd) break;
  }
  const lead = cards.findIndex(card => card.media);
  const drawnHere = cards.map((card, i): [Element, FirstPostCard] => [fill(slots[i], card, i === lead), card]);
  measure(drawnHere);
  if (cards.length) drawn(w, drawnHere.map(([el]) => el), NO_QUEUE);
};

export function startFirstPosts(w: BootWindow = window as BootWindow): void {
  if (matchMedia('(max-width: 639px)').matches) w.__drawPosts = drawPosts(w);
  drawFirst(w);
  takeOver(w);
}

function drawFirst(w: BootWindow): void {
  const html = document.documentElement;
  const look = html.dataset;
  if (localStorage.getItem('dhb_kids_mode') === '1') return;
  const viewer = (localStorage.getItem('dehub_wallet') || '').toLowerCase() || null;
  const phone = matchMedia('(max-width: 639px)').matches;
  // Scroller draws another kind of Home, post page and profile. Immersive does so on a computer, and has its own post page and profile on a phone.
  const otherKind = look.theme === 'scroller' || (look.theme === 'immersive' && !(phone && 'bootHome' in look));
  // A computer's Home, unless the welcome stands above the posts, they have
  // several columns, or Settings > Media shows films in another frame.
  const wideFilms = localStorage.getItem('dehub.wideVideoMode.v2') ?? (localStorage.getItem('dehub.wideVideoMode') === 'rails' ? 'rails' : 'ambient');
  const computer = matchMedia('(min-width: 1024px)').matches && 'bootHome' in look && look.homeIntro === 'off' && look.sidebarCollapsed !== 'true' && !('feedWide' in look) && wideFilms === 'ambient';
  // The top photo of a profile's posts is on its way before the app draws them.
  const askPosts = (seed: FirstProfile | undefined) => void askProfileDetails(seed, viewer)?.then(([row]) => {
    const photo = row && firstPostCard(row)?.media;
    if (photo) picture(photo.src, false, photo.srcset);
  });
  if (otherKind || !(phone || computer)) {
    if ('bootProfile' in look) warmProfile(w, viewer, askPosts);
    if ('bootPost' in look) warmPost(w, viewer);
    return;
  }
  if ('bootProfile' in look) {
    const queue = queueCode(w);
    const stylesNext = holdStyles(w);
    return startProfile(w, viewer, photo => {
      stylesNext();
      if (photo) queue.hold();
      whenShown(photo, () => {
        queue.release();
        askPosts(firstProfileSeed(w));
      });
    });
  }
  if ('bootPost' in look) return startPost(w, viewer);
  const early = document.getElementById(HOME_START_ID);
  const root = document.getElementById('root') ?? early;
  const slots = Array.from(root?.querySelectorAll('.bskel-feed > .bskel-feed-card:not(.bskel-im)') ?? []).slice(0, CARDS);
  if (!slots.length || !('bootHome' in look) || look.phoneWelcome === 'on' || !plainAddress() || location.hash) return;
  const store = localStorage;
  const tab = store.getItem('dehub:defaultFeedTab');
  if (tab && tab !== 'home' && tab !== '"home"') return;
  if (/"home":"(?:list|grid)"/.test(store.getItem('feed-view-mode') || '')) return;

  const known = readFirstPosts(viewer);
  const saved = known && hasFreshRows(known) && !known.videosOnly ? known : null;
  const hidden: string[] = JSON.parse(store.getItem('dehub-deleted-posts') || '[]').concat(known?.hidden || []);
  // Without a record, only a signed-out visitor on the normal feed is sure to
  // see exactly these posts.
  const usual = known || (!viewer && !store.getItem('dehub:feedToggles') && !sessionStorage.getItem('feed-filter-states'));

  // Immersive gives the other kinds of post a look of their own that this page
  // can't draw: only the videos above the first of those stand here.
  const ofHome = (rows: FeedRow[], boosted: FeedRow | null) => {
    if (look.theme !== 'immersive') return rows;
    if (boosted && boosted.postType !== 'video') return [];
    const other = rows.findIndex(row => row.postType !== 'video');
    return other < 0 ? rows : rows.slice(0, other);
  };
  let shown = '';
  const grey = slots.slice();
  const draw = (cards: FirstPostCard[]) => {
    const key = cards.map(card => card.id).join();
    // The edge's older posts stand there, and may be gone by now.
    if (!key && shown && !saved && !touched && slots[0].isConnected) {
      grey.forEach((card, i) => { slots[i].replaceWith(card); slots[i] = card; });
      w.__firstPosts__ = [];
      shown = '';
    }
    // Once someone reads or scrolls, or the app is there, leave the cards alone.
    if (!key || key === shown || touched || !slots[0].isConnected) return;
    shown = key;
    // Under a post of only words, the next one's photo is the first photo.
    const lead = cards.findIndex(card => card.media || card.link?.image);
    document.documentElement.dataset.firstPosts = '';
    cards.forEach((card, i) => { slots[i] = fill(slots[i], card, i === lead); });
    measure(cards.map((card, i) => [slots[i], card]));
    drawn(w, slots, queue);
    stylesNext();
  };

  let touched = false;
  const onTouch = () => {
    if (!shown) return;
    touched = true;
    if (root === early) w.__startTouched__ = true;
  };
  addEventListener('touchstart', onTouch, { passive: true, once: true });
  addEventListener('scroll', onTouch, { passive: true, once: true, capture: true });
  // The app opens the tapped post as soon as it is there (HomeFeed).
  root?.addEventListener('click', event => {
    const card = (event.target as Element | null)?.closest?.('[data-first-post]');
    if (!card) return;
    w.__firstPostTap__ = { id: card.getAttribute('data-first-post')!, at: Date.now() };
    card.classList.add('bfirst-tapped');
  });

  // Someone who was here today has the code and these photos already: nothing to queue for.
  const queue = saved ? NO_QUEUE : queueCode(w);
  const stylesNext = holdStyles(w);
  const older: Home | null = saved ? { rows: saved.rows, boosted: null } : usual ? lastHome(w) : null;
  const showOlder = () => {
    if (!shown && older) draw(firstPostCards(ofHome(older.rows, older.boosted), hidden, older.boosted, CARDS, w.__firstLinks || w.__lastAnswers?.links));
    if (shown) return;
    queue.release();
    stylesNext();
  };
  if (!usual) return showOlder();
  // With nothing to show, the answer is worth waiting for: letting all of the
  // code in here is what kept it, and the first photo, waiting on slow lines.
  const wait = older ? setTimeout(showOlder, FRESH_WAIT_MS) : undefined;
  const show = (rows: FeedRow[], boosted: FeedRow | null) => {
    clearTimeout(wait);
    draw(firstPostCards(ofHome(rows, boosted), hidden, look.theme === 'immersive' && boosted?.postType !== 'video' ? null : boosted, CARDS, w.__firstLinks));
    // The newest post is one that can't be drawn here: the code must not wait for it.
    if (!shown) {
      queue.release();
      stylesNext();
    }
  };
  const sent = viewer ? sentHome(w).then(home => {
    if (home) show(home.rows, home.boosted);
    return !!home;
  }).catch(() => false) : false;
  const own = !!w.__DEHUB_FEED__ && (w.__DEHUB_FEED_VIEWER__ ?? null) === viewer;
  if (own) w.__DEHUB_BOOST__ = askBoost(w, viewer);
  // Someone reads the posts from the phone's own memory already: they stay.
  if (saved && w.__startTouched__) {
    showOlder();
    touched = true;
    return;
  }
  Promise.all(own ? [w.__DEHUB_FEED__, w.__DEHUB_BOOST__] : []).then(async ([feed, boost]) => {
    if (feed?.result?.length && !feed.signInRequired && boost) show(feed.result, boost.post);
    else if (!await sent) showOlder();
  }).catch(showOlder);
}
