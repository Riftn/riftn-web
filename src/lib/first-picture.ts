/** How long after opening the page its first pictures count as the ones already on screen. */
const FIRST_SCREEN_MS = 10_000;

/** The cards index.html drew before the app was there (src/boot/first-posts.ts). */
export function drawnCards(): Element[] {
  return (window as unknown as { __firstPosts__?: Element[] }).__firstPosts__ ?? [];
}

/** The top of a guide index.html drew before the app was there (src/boot/first-article.ts), while its page is the open one. */
export function drawnArticle(): Element | undefined {
  const first = (window as unknown as { __firstArticle__?: { path: string; top: Element } }).__firstArticle__;
  return first?.path === window.location.pathname ? first.top : undefined;
}

/**
 * The app's own copy of a picture that is on screen already has to be there in
 * its very first frame: decoded a frame later, the picture blinks. Everything
 * after that decodes on the side, so scrolling never waits for a photo.
 */
export function firstPictureDecoding(): 'sync' | 'async' {
  return typeof window !== 'undefined' && (drawnCards().length > 0 || drawnArticle()) && performance.now() < FIRST_SCREEN_MS ? 'sync' : 'async';
}

/** The drawn card's own photo, decoded and ready, once that card has left the page. */
export function takeDrawnPicture(src: string | undefined): HTMLImageElement | undefined {
  if (!src || typeof window === 'undefined') return undefined;
  for (const card of drawnCards()) {
    for (const image of card.querySelectorAll<HTMLImageElement>('.bskel-media img')) {
      if (!image.isConnected && image.getAttribute('src') === src) {
        image.remove();
        return image;
      }
    }
  }
  return undefined;
}
