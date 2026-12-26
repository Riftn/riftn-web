import { claimHandoffVideo, handoffVideoFor, releaseHandoffVideo, subscribeHandoffVideo } from './video-handoff';
import { videoPlaybackManager } from './video-playback-manager';
import { isVideoInPictureInPicture } from './picture-in-picture';

interface Watch {
  id: string;
  path: string;
  account?: string | null;
}

let slot: HTMLElement | null = null;
let current: (Watch & { video: HTMLVideoElement; token: object; unsubscribe: () => void }) | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => fn());

export const getDock = () => current;
// Read before claiming the slot. The claim synchronously dismisses the dock.
export function dockVideoForRestore(id: string, slot: HTMLElement) {
  if (!slot.hasAttribute('data-watch-page') || current?.id !== id) return null;
  const { video } = current;
  // A manual dock can start paused without ever receiving a dock Pause click.
  if (video.paused) video.dataset.userPaused = 'true';
  else delete video.dataset.userPaused;
  return video;
}

// Only silent previews pick up the opened-post preference. A docked video
// already has an explicit level and mute choice, including when paused.
export function adoptWatchAudio(video: HTMLVideoElement, restored: HTMLVideoElement | null, openWithSound: boolean) {
  if (video === restored) return { muted: video.muted, level: video.volume };
  if (openWithSound) video.muted = false;
  return { muted: video.muted, level: null };
}

export function subscribeDock(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setDockSlot(node: HTMLElement | null) {
  slot = node;
  if (!node) closeDock();
}

export function closeDock(stop = true) {
  const prior = current;
  if (!prior) return;
  current = null;
  prior.unsubscribe();
  if (stop) {
    prior.video.dataset.userPaused = 'true';
    prior.video.pause();
  }
  releaseHandoffVideo(prior.id, prior.token);
  notify();
}

// Claim synchronously before the outgoing card releases the pooled element.
// A ref detach on the same route (gate, loading, StrictMode) is not navigation.
export function dockWatch(watch: Watch, video: HTMLVideoElement | null, manual = false) {
  if (!slot || !video || video !== handoffVideoFor(watch.id) || video.ended || video.error ||
      isVideoInPictureInPicture(video) || document.pictureInPictureElement ||
      (!manual && (video.paused || window.location.pathname === watch.path))) return false;
  if (current?.video === video) return true;
  closeDock();
  const { token } = claimHandoffVideo(watch.id, slot);
  const owner = 'watch-dock:' + watch.id;
  const syncAudio = () => {
    if (video.paused) videoPlaybackManager.stop(owner);
    else if (video.muted || !video.volume) videoPlaybackManager.playMuted(owner);
    else {
      videoPlaybackManager.play(owner);
      videoPlaybackManager.claimAudio(owner);
    }
  };
  videoPlaybackManager.register(owner, () => video.pause(), muted => { video.muted = muted; },
    () => !video.paused && !video.muted, () => video, true);
  const events = ['play', 'pause', 'volumechange'];
  events.forEach(name => video.addEventListener(name, syncAudio));
  syncAudio();
  const off = subscribeHandoffVideo(watch.id, () => {
    // The restored post or an explicit takeover now owns the same video.
    if (video.parentNode !== slot) closeDock(false);
  });
  const unsubscribe = () => {
    off();
    events.forEach(name => video.removeEventListener(name, syncAudio));
    videoPlaybackManager.unregister(owner);
  };
  current = { ...watch, video, token, unsubscribe };
  notify();
  return true;
}
