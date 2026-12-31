import { videoPlaybackManager } from '@/lib/video-playback-manager';

/**
 * One song at a time. Songs in cards play through their own detached players,
 * so nothing on the page stops one when another starts: each says so here.
 */
let current: { id: string; stop: () => void } | null = null;

/** `id` starts: the song that was playing stops, and a clip with sound goes quiet. */
export function songStarted(id: string, stop: () => void): void {
  const before = current;
  current = { id, stop };
  if (before && before.id !== id) before.stop();
  videoPlaybackManager.claimAudio('song');
}

export function songEnded(id: string): void {
  if (current?.id === id) current = null;
}

export const isSongOn = () => current !== null;

/** Something else with sound takes over. */
export function stopSong(): void {
  const before = current;
  current = null;
  before?.stop();
}
