/**
 * Going from one person's Stories to the next turns a cube: the page you leave
 * is one face, the page that opens is the next, and both turn together.
 */
const TURN_MS = 420;

/** A still copy of the page as it looks now, with the frame each video is on. */
export function cubeFace(page: HTMLElement | null): HTMLElement | null {
  if (!page?.animate) return null;
  const face = page.cloneNode(true) as HTMLElement;
  const live = page.querySelectorAll('video');
  face.querySelectorAll('video').forEach((copy, i) => {
    const video = live[i];
    const still = document.createElement('canvas');
    for (const attr of Array.from(copy.attributes)) {
      if (attr.name.startsWith('data-') || attr.name === 'class' || attr.name === 'style') still.setAttribute(attr.name, attr.value);
    }
    still.width = video?.videoWidth || 0;
    still.height = video?.videoHeight || 0;
    try { if (still.width) still.getContext('2d')?.drawImage(video, 0, 0); } catch { /* the face stays dark */ }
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

/** Turns `page` in while `leaving` turns away. Returns what stops it and tidies up. */
export function turnCube(page: HTMLElement, leaving: HTMLElement | null, direction: 1 | -1): () => void {
  const parent = page.parentElement;
  const { width, height } = page.getBoundingClientRect();
  // The desktop page is centred with its own transform, which moves the edge
  // the cube hinges on.
  const own = getComputedStyle(page).transform;
  const shift = own && own !== 'none' && typeof DOMMatrix !== 'undefined' ? new DOMMatrix(own) : { m41: 0, m42: 0 };
  const hinge = (left: boolean) => `${(left ? 0 : width) + shift.m41}px ${height / 2 + shift.m42}px`;
  const previous = parent?.style.perspective ?? '';
  if (parent) parent.style.perspective = `${Math.max(900, Math.round(width * 2.5))}px`;
  const timing: KeyframeAnimationOptions = { duration: TURN_MS, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'backwards' };

  const arrival = page.animate([
    { translate: `${direction * width}px 0`, rotate: `y ${direction * 90}deg`, transformOrigin: hinge(direction === 1) },
    { translate: '0px 0', rotate: 'y 0deg', transformOrigin: hinge(direction === 1) },
  ], timing);
  if (leaving?.animate && parent) {
    parent.insertBefore(leaving, page);
    leaving.animate([
      { translate: '0px 0', rotate: 'y 0deg', transformOrigin: hinge(direction !== 1) },
      { translate: `${-direction * width}px 0`, rotate: `y ${-direction * 90}deg`, transformOrigin: hinge(direction !== 1) },
    ], { ...timing, fill: 'both' });
  }
  let done = false;
  const tidy = () => {
    if (done) return;
    done = true;
    leaving?.remove();
    if (parent) parent.style.perspective = previous;
  };
  arrival.onfinish = tidy;
  return () => {
    arrival.cancel();
    tidy();
  };
}
