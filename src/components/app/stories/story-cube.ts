/**
 * Going from one person's Stories to the next turns a cube: the page you leave
 * is one face, the page that opens is the next, and both turn together, under
 * the finger when there is one.
 */
const TURN_MS = 340;

/** A still copy of the page as it looks now, with the frame each video is on. */
export function cubeFace(page: HTMLElement | null): HTMLElement | null {
  if (!page?.animate) return null;
  const face = page.cloneNode(true) as HTMLElement;
  const live = page.querySelectorAll('video');
  face.querySelectorAll('video').forEach((copy, i) => {
    const video = live[i];
    let still: HTMLCanvasElement | HTMLImageElement | undefined;
    if (video?.videoWidth && video.videoHeight && video.readyState >= 2) {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      try {
        const context = canvas.getContext('2d');
        if (context) {
          context.drawImage(video, 0, 0);
          still = canvas;
        }
      } catch { /* Fall back to the poster or the existing background. */ }
    }
    if (!still && video?.poster) {
      still = document.createElement('img');
      still.alt = '';
      still.src = video.poster;
    }
    if (!still) {
      copy.remove();
      return;
    }
    for (const attr of Array.from(copy.attributes)) {
      if (attr.name.startsWith('data-') || attr.name === 'class' || attr.name === 'style') still.setAttribute(attr.name, attr.value);
    }
    still.style.objectFit = video ? getComputedStyle(video).objectFit : 'cover';
    copy.replaceWith(still);
  });
  face.querySelectorAll('iframe, audio').forEach((el) => el.remove());
  face.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  face.removeAttribute('id');
  face.setAttribute('aria-hidden', 'true');
  face.inert = true;
  face.style.pointerEvents = 'none';
  return face;
}

export interface Cube {
  /** Puts the cube `p` of the way round (0 to 1), under a finger. */
  pose(p: number): void;
  /** Lets it go from there: on to the new page, or back to the one being left. */
  land(over: boolean, done?: () => void): void;
  cancel(): void;
}

/** Sets `page` up as the face that comes in and `leaving` as the one that turns away. */
export function holdCube(page: HTMLElement, leaving: HTMLElement | null, direction: 1 | -1): Cube {
  const parent = page.parentElement;
  const { width, height } = page.getBoundingClientRect();
  // The desktop page is centred with its own transform, which moves the edge
  // the cube hinges on.
  const own = getComputedStyle(page).transform;
  const shift = own && own !== 'none' && typeof DOMMatrix !== 'undefined' ? new DOMMatrix(own) : { m41: 0, m42: 0 };
  const hinge = (left: boolean) => `${(left ? 0 : width) + shift.m41}px ${height / 2 + shift.m42}px`;
  const previous = parent?.style.perspective ?? '';
  if (parent) parent.style.perspective = `${Math.max(900, Math.round(width * 2.5))}px`;
  if (leaving) parent?.insertBefore(leaving, page);

  const arriving = (p: number) => ({ translate: `${direction * width * (1 - p)}px 0`, rotate: `y ${direction * 90 * (1 - p)}deg`, transformOrigin: hinge(direction === 1) });
  const going = (p: number) => ({ translate: `${-direction * width * p}px 0`, rotate: `y ${-direction * 90 * p}deg`, transformOrigin: hinge(direction !== 1) });
  let at = 0;
  let arrival: Animation | null = null;
  let done = false;
  const tidy = () => {
    if (done) return;
    done = true;
    leaving?.remove();
    Object.assign(page.style, { translate: '', rotate: '', transformOrigin: '' });
    if (parent) parent.style.perspective = previous;
  };
  return {
    pose(p) {
      at = p;
      Object.assign(page.style, arriving(p));
      if (leaving) Object.assign(leaving.style, going(p));
    },
    land(over, landed) {
      const to = over ? 1 : 0;
      const timing: KeyframeAnimationOptions = { duration: Math.max(180, TURN_MS * Math.abs(to - at)), easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'both' };
      arrival = page.animate([arriving(at), arriving(to)], timing);
      leaving?.animate?.([going(at), going(to)], timing);
      arrival.onfinish = () => {
        // Back where it started, the still copy stays up until its page is drawn again.
        if (over) tidy();
        arrival?.cancel();
        landed?.();
      };
    },
    cancel() {
      arrival?.cancel();
      tidy();
    },
  };
}

/** Turns `page` in while `leaving` turns away. Returns what stops it and tidies up. */
export function turnCube(page: HTMLElement, leaving: HTMLElement | null, direction: 1 | -1): () => void {
  const cube = holdCube(page, leaving, direction);
  cube.land(true);
  return cube.cancel;
}
