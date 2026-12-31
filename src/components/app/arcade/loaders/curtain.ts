/**
 * The Riftn Games loading screen, over everything from the tap until the
 * game is there. It hangs on the body and not in a page, so the page change
 * underneath, with whatever that draws on its way, is never seen.
 */
/** Shorter than this and a loading screen is only a flicker. */
const LEAST_MS = 900;
const FADE_MS = 320;
/** However it goes wrong, nobody stays behind a loading screen. */
const MOST_MS = 180_000;

interface Curtain { slug: string; box: HTMLElement; since: number; end: number; shown: boolean }
let up: Curtain | null = null;
let leaving: HTMLElement | null = null;

const pictures = () => import('./picture');
/** Fetches the screen, so it can be there in the same frame as a tap. */
let drawn: Awaited<ReturnType<typeof pictures>> | undefined;
export const prepareCurtain = () => void pictures().then((module) => { drawn = module; }, () => {});

/** The game an address opens, if it opens one. */
export function gameAt(pathname: string, search = ''): string | null {
  const [, first, slug] = /^\/(?:app\/)?(arcade\/(?!street\/?$)([^/]+)|playcoins|build)(?:\/|$)/i.exec(pathname) ?? [];
  if (!first) return null;
  if (slug) return slug.toLowerCase();
  if (first === 'playcoins') return first;
  return new URLSearchParams(search).has('hq') ? 'hq' : null;
}

/** Hangs the loading screen of a game. The same one again changes nothing. */
export function raiseCurtain(slug: string, title?: string): HTMLElement {
  if (up?.slug === slug) return up.box;
  dismissCurtain();
  const box = document.createElement('div');
  box.dataset.gameCurtain = slug;
  box.dataset.keepDark = '';
  box.style.cssText = `position:fixed;inset:0;z-index:140;background:#05070c;color:#fff;transition:opacity ${FADE_MS}ms ease-out`;
  const inside = box.attachShadow({ mode: 'open' });
  const mine: Curtain = up = { slug, box, since: performance.now(), end: window.setTimeout(dismissCurtain, MOST_MS), shown: false };
  const draw = (module: NonNullable<typeof drawn>, late: boolean) => {
    if (up !== mine) return;
    const { html, drawn: whole } = module.picture(slug, title);
    inside.innerHTML = `${html}<slot></slot>`;
    if (late) inside.querySelector('.gl')?.animate?.([{ opacity: 0 }, { opacity: 1 }], 200);
    mine.shown = whole;
  };
  if (drawn) draw(drawn, false);
  else void pictures().then((module) => { drawn = module; draw(module, true); }, () => {});
  document.body.append(box);
  return box;
}

/** From the Arcade: the loading screen of the game behind this address. The square has its own way in. */
export const openCurtain = (place: { title: string }, href: string) => {
  const { pathname, search } = new URL(href, location.origin), slug = gameAt(pathname, search);
  if (slug) raiseCurtain(slug, place.title);
};

/** For a game with a loading screen of its own: this one goes behind the game's page, which then paints over it. */
export const lowerCurtain = () => { if (up) up.box.style.zIndex = '99'; };

/** The game is there: lets its loading screen go. Its lobby may be there first, which says nothing about the game. */
export function dropCurtain(lobby = false) {
  const mine = up;
  if (!mine) return;
  const took = performance.now() - mine.since;
  if (mine.shown && !lobby) drawn?.remember(mine.slug, took);
  up = null;
  clearTimeout(mine.end);
  // A backdrop was never in the way.
  const wait = mine.shown ? Math.max(0, LEAST_MS - took) : 0;
  leaving = mine.box;
  window.setTimeout(() => {
    const { box } = mine, screen = box.shadowRoot?.querySelector<HTMLElement>('.gl');
    box.style.pointerEvents = 'none';
    // The screen parts over the game. A mere backdrop fades.
    if (screen) {
      box.style.background = 'none';
      screen.dataset.open = '';
    } else box.style.opacity = '0';
    window.setTimeout(() => { box.remove(); if (leaving === box) leaving = null; }, screen ? drawn?.OPEN_MS ?? FADE_MS : FADE_MS);
  }, wait);
}

/** Takes it away at once: somebody went elsewhere. */
export function dismissCurtain() {
  leaving?.remove();
  leaving = null;
  if (!up) return;
  clearTimeout(up.end);
  up.box.remove();
  up = null;
}

/** Anywhere but at the game it is for, it has no business. */
export const keepCurtainFor = (slug: string | null) => { if (up && up.slug !== slug) dismissCurtain(); };
