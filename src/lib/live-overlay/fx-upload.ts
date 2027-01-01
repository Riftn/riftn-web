/**
 * Puts a creator's picture, clip or sound where overlays may load it from.
 *
 * The bytes are read and judged first (fx/media.ts), then a clip or a sound is
 * opened once to see how long it runs. Files go under the creator's own wallet
 * folder in the storage the app already uploads to, and are named by us.
 */
import { walletScopedClient } from '@/lib/supabase-wallet-client';
import { makeSheet } from '@/lib/api/dehub/overlay-packs';
import { isCreatorMedia } from './fx/config';
import { MEDIA_LIMITS, inspectMedia, isSound, type MediaFacts, type MediaProblem } from './fx/media';

export type UploadProblem = MediaProblem | 'length' | 'kind' | 'failed';
export class OverlayUploadError extends Error {
  constructor(readonly problem: UploadProblem) {
    super(problem);
  }
}

export const PICTURE_TYPES = 'image/png,image/webp,image/gif,video/webm';
export const SOUND_TYPES = 'audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a';

/** How long a clip or sound runs, and a clip's size. Rejects one this browser cannot open. */
function open(file: File, sound: boolean): Promise<{ seconds: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const el = document.createElement(sound ? 'audio' : 'video') as HTMLVideoElement;
    const url = URL.createObjectURL(file);
    const done = (fn: () => void) => {
      clearTimeout(timer);
      el.onloadedmetadata = el.ondurationchange = el.onerror = null;
      el.removeAttribute('src');
      URL.revokeObjectURL(url);
      fn();
    };
    const timer = setTimeout(() => done(() => reject(new OverlayUploadError('damaged'))), 10_000);
    const read = () => {
      if (Number.isFinite(el.duration)) done(((s, w, h) => () => resolve({ seconds: s, width: w, height: h }))(el.duration, el.videoWidth, el.videoHeight));
      // A clip recorded in a browser has no length written in it until it has been read to the end.
      else el.currentTime = 1e7;
    };
    el.preload = 'metadata';
    el.onloadedmetadata = read;
    el.ondurationchange = () => Number.isFinite(el.duration) && read();
    el.onerror = () => done(() => reject(new OverlayUploadError('damaged')));
    el.src = url;
  });
}

export async function checkOverlayMedia(file: File, want: 'picture' | 'sound'): Promise<MediaFacts> {
  // Refused by size before a huge file is read into memory.
  if (file.size > MEDIA_LIMITS.image) throw new OverlayUploadError('size');
  const facts = inspectMedia(new Uint8Array(await file.arrayBuffer()));
  if (typeof facts === 'string') throw new OverlayUploadError(facts);
  if (isSound(facts.kind) !== (want === 'sound')) throw new OverlayUploadError('kind');
  if (facts.kind === 'webm' || isSound(facts.kind)) {
    const { seconds, width, height } = await open(file, isSound(facts.kind));
    if (!(seconds > 0) || seconds > (isSound(facts.kind) ? MEDIA_LIMITS.soundSeconds : MEDIA_LIMITS.clipSeconds) + 0.25) throw new OverlayUploadError('length');
    if (facts.kind === 'webm') {
      if (!width || !height) throw new OverlayUploadError('damaged');
      if (Math.max(width, height) > MEDIA_LIMITS.side) throw new OverlayUploadError('dimensions');
      return { ...facts, width, height };
    }
  }
  return facts;
}

export interface Uploaded {
  url: string;
  /** Its frames side by side, for screens that cannot play the original. */
  sheet?: string;
}

const MOVES = new Set(['gif', 'webp', 'webm']);

export async function uploadOverlayMedia(file: File, wallet: string, want: 'picture' | 'sound'): Promise<Uploaded> {
  const facts = await checkOverlayMedia(file, want);
  const bucket = want === 'sound' ? 'soundboard-sounds' : facts.kind === 'webm' ? 'feature-media' : 'community-media';
  const path = `${wallet.toLowerCase()}/overlay/${crypto.randomUUID()}.${facts.kind}`;
  const storage = walletScopedClient(wallet).storage.from(bucket);
  // The type is the one the bytes have, not the one the file claimed.
  const body = new Blob([file], { type: facts.mime });
  const [{ error }, sheet] = await Promise.all([
    storage.upload(path, body, { contentType: facts.mime, cacheControl: '31536000', upsert: false }),
    // A still picture has no frames to lay out, and one that cannot be laid out still plays where it always did.
    MOVES.has(facts.kind) ? makeSheet(new File([body], `overlay.${facts.kind}`, { type: facts.mime })).catch(() => undefined) : undefined,
  ]);
  if (error) throw new OverlayUploadError('failed');
  const url = storage.getPublicUrl(path).data.publicUrl;
  if (!isCreatorMedia(url)) throw new OverlayUploadError('failed');
  return { url, ...(sheet && { sheet }) };
}
