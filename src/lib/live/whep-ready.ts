/**
 * WebRTC, opened off screen until it has a picture
 * ================================================
 * For a viewer already watching over HLS who is better off on WebRTC (they
 * looked back and returned to live). Negotiating on the player itself left it
 * black for the connection and then for the wait until the next keyframe.
 */

import type { WhepSubscription } from '@/lib/livepeer/whep';
import { whepEndpointFor } from '@/lib/live-ingest';
import { hasRealPicture } from './whep-memory';

const PICTURE_TIMEOUT_MS = 8000;

/** A running session with its first frame decoded, or null when it could not be had in time. */
export async function openReadyWhep(
  { playbackId, provider, signal }: { playbackId: string; provider: Parameters<typeof whepEndpointFor>[0]['provider']; signal: AbortSignal },
): Promise<WhepSubscription | null> {
  const { subscribeToWhep } = await import('@/lib/livepeer/whep');
  if (signal.aborted) return null;
  const session = await subscribeToWhep({ playbackId, endpoint: whepEndpointFor({ provider, playbackId }), signal });
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = session.stream;
  void video.play().catch(() => undefined);
  const ready = await new Promise<boolean>((resolve) => {
    const done = (value: boolean) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      resolve(value);
    };
    const stop = () => done(false);
    const look = () => { if (hasRealPicture(video)) done(true); };
    const timer = setTimeout(stop, PICTURE_TIMEOUT_MS);
    signal.addEventListener('abort', stop);
    video.addEventListener('loadeddata', look);
    video.addEventListener('resize', look);
    look();
  });
  video.srcObject = null;
  if (ready && !signal.aborted) return session;
  await session.stop();
  return null;
}
