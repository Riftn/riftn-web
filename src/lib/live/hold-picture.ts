/**
 * Keep the last picture up while the element changes source
 * =========================================================
 * WebRTC's frame goes with its stream, and so does hls.js's when it is closed,
 * which left the player black (or on the stream's cover) until the next source
 * had a frame. The poster cannot cover it: it is decoded after the picture is
 * already gone. A canvas over the element is drawn before anything changes,
 * and leaves once the new source shows its first frame.
 */

const GIVE_UP_MS = 10_000;
const FADE_MS = 140;
/** Wide enough for a full-screen phone, small enough to draw in a frame. */
const MAX_WIDTH = 1080;

const held = new WeakSet<HTMLVideoElement>();

export function holdPicture(video: HTMLVideoElement): void {
  // Already holding one: the newer source has shown nothing, so it stays.
  if (held.has(video) || !video.videoWidth || !video.videoHeight || !video.parentElement) return;
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
  } catch {
    return;
  }
  const look = getComputedStyle(video);
  Object.assign(canvas.style, {
    position: 'absolute',
    left: `${video.offsetLeft}px`,
    top: `${video.offsetTop}px`,
    width: `${video.offsetWidth}px`,
    height: `${video.offsetHeight}px`,
    objectFit: look.objectFit,
    objectPosition: look.objectPosition,
    borderRadius: look.borderRadius,
    transform: look.transform,
    zIndex: look.zIndex,
    pointerEvents: 'none',
    transition: `opacity ${FADE_MS}ms linear`,
  });
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.heldPicture = '';
  video.after(canvas);

  const leave = () => {
    clearTimeout(timer);
    held.delete(video);
    video.removeEventListener('loadeddata', onData);
    canvas.style.opacity = '0';
    setTimeout(() => canvas.remove(), FADE_MS + 40);
  };
  // The new source's own first frame, painted: a frame of the old one can
  // still arrive after this is called, so its data is waited for first.
  const onData = () => {
    if (video.requestVideoFrameCallback) {
      video.requestVideoFrameCallback(leave);
      // A paused element may have painted the frame already.
      setTimeout(leave, 250);
    } else requestAnimationFrame(leave);
  };
  const timer = setTimeout(leave, GIVE_UP_MS);
  video.addEventListener('loadeddata', onData, { once: true });
  held.add(video);
}
