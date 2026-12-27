import '@/styles/quiet-post-loading.css';

export interface RouteLoadingShell {
  cover(): void;
  reveal(): void;
  remove(): void;
}

export const ROUTE_CONTENT_READY = 'dehub:route-content-ready';

export function notifyRouteContentReady(key: string): void {
  window.dispatchEvent(new CustomEvent(ROUTE_CONTENT_READY, { detail: key }));
}

/** The page just tapped stays up this long before the cover starts to show, so
 *  a post that is ready quickly swaps straight in. Same delay in app-route-motion.css. */
const COVER_DELAY_MS = 300;
const COVER_FADE_MS = 120;
/** The whole entrance, plus a frame or two. */
const ENTRANCE_MS = COVER_DELAY_MS + COVER_FADE_MS + 40;

/** Wallpaper themes leave the page background clear so the scene shows. */
function isSeeThrough(color: string): boolean {
  if (color === 'transparent') return true;
  const alpha = color.match(/(?:,|\/)\s*([\d.]+)(%?)\s*\)$/);
  if (!alpha || (!alpha[2] && !/^\w+a\(|\//.test(color))) return false;
  return Number(alpha[1]) / (alpha[2] ? 100 : 1) < 1;
}

/** With a clear background the cover hides nothing, so the page under it steps
 *  out as the cover comes in. The tabs above the feed stay where they are. */
function stepPageOut(main: HTMLElement): Animation | undefined {
  const visible = Array.from(main.querySelectorAll<HTMLElement>('[data-home-feed-body], [data-page-visible]'))
    .find(element => element.offsetHeight > 0);
  const page = visible?.querySelector<HTMLElement>('[data-home-feed-body]') ?? visible ?? main.firstElementChild;
  return page?.animate?.([{ opacity: 1 }, { opacity: 0 }], {
    delay: COVER_DELAY_MS, duration: COVER_FADE_MS, easing: 'ease-out', fill: 'forwards',
  });
}

/** A small, independent layer can composite while the destination renders. */
export function showRouteLoadingShell(title: string, backwards = false): RouteLoadingShell | null {
  const main = document.querySelector<HTMLElement>('[data-main-panel]');
  if (!main) return null;
  const rect = main.getBoundingClientRect();
  const node = document.createElement('section');
  node.className = 'app-route-loading-shell';
  node.dataset.direction = backwards ? 'back' : 'forward';
  node.setAttribute('aria-busy', 'true');
  const style = getComputedStyle(main);
  node.style.left = `${rect.left}px`;
  node.style.width = `${rect.width}px`;
  node.style.color = style.color;
  node.style.backgroundColor = style.backgroundColor;
  // No Back of its own: every covered page (and the nav pill above it) already
  // has one, so a second arrow only flashed in and out beside it.
  node.innerHTML = '<header><strong class="sr-only"></strong></header><div class="post-quiet-loader" aria-hidden="true"></div>';
  node.querySelector('strong')!.textContent = title;
  document.body.appendChild(node);
  const steppedOut = isSeeThrough(style.backgroundColor) ? stepPageOut(main) : undefined;
  // When the shell first reached a frame, so reveal() knows if its entrance
  // has finished without asking the browser.
  let firstFrameAt = 0;
  requestAnimationFrame((at) => { firstFrameAt = at; });
  // The shell sits over the page and takes every pointer on its own. It used
  // to also make the page underneath `inert` on computers, for the keyboard.
  // Switching `inert` makes the browser restyle every element under it, once
  // on the way in and once on the way out: on a home feed that was ~0.3 s
  // each, spent while the post was trying to draw. The cover is up for well
  // under a second, so the page is left alone.
  let removed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const remove = () => {
    if (removed) return;
    removed = true;
    clearTimeout(timer);
    steppedOut?.cancel();
    node.remove();
  };
  // A lost route or error must never leave the feed hidden behind a shell.
  timer = setTimeout(remove, 5000);
  return {
    cover() {},
    reveal() {
      if (removed) return;
      clearTimeout(timer);
      const shownFor = firstFrameAt > 0 ? performance.now() - firstFrameAt : 0;
      // Not on screen yet: the post simply takes the page's place.
      if (shownFor < COVER_DELAY_MS) {
        remove();
        return;
      }
      if (document.documentElement.classList.contains('reduce-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        remove();
        return;
      }
      // Leave from where the entrance got to. Once the entrance is over that
      // is simply "fully shown"; reading it back from the browser would lay
      // out the page that just landed underneath one more time.
      const entered = shownFor > ENTRANCE_MS;
      if (!entered) node.style.opacity = getComputedStyle(node).opacity;
      steppedOut?.cancel();
      node.dataset.leaving = '';
      timer = setTimeout(remove, 120);
    },
    remove,
  };
}
