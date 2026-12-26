/**
 * A gift's line in the sender's own voice
 * =======================================
 * A gift on a live can be read out to the room. The sender may record the line
 * instead, and the room then hears their clip in place of the device voice.
 *
 * The clip is uploaded before the gift is paid and the gift names it by the
 * storage key the upload answers with. Only a key of that exact shape is ever
 * turned into something to play, so a room event can not point a viewer's
 * player at a file anywhere else.
 */
import { authedUpload } from '@/lib/api/dehub/core';
import { voiceRecordingFilename } from '@/lib/voice-recording';

/** Longest clip, a little under the server's limit so the recorder's last packet fits. */
export const TIP_VOICE_SECONDS = 15;

const CDN_BASE = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/';
const KEY = /^tip-voice\/[0-9a-f]{24}-\d{13}-[0-9a-f]{16}\.[a-z0-9]{3,4}$/;

/** A clip as the sender holds it before it is sent. */
export interface TipVoiceClip {
  blob: Blob;
  /** For the sender's own preview only. */
  url: string;
  seconds: number;
}

/** Where a gift's clip plays from, or nothing when the value is not one of our clip keys. */
export function tipVoiceUrl(key: unknown): string | undefined {
  return typeof key === 'string' && KEY.test(key) ? `${CDN_BASE}${key}` : undefined;
}

/** The key as a room event may carry it, or nothing. */
export function tipVoiceKey(raw: unknown): string | undefined {
  return typeof raw === 'string' && KEY.test(raw) ? raw : undefined;
}

/** Store a recorded clip. Answers with the key the gift is then sent with. */
export async function uploadTipVoice(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append('file', blob, voiceRecordingFilename(blob.type));
  const res = await authedUpload<{ voice?: string; result?: { voice?: string } }>('/api/live/tip-voice', form, { timeoutMs: 30_000 });
  const key = tipVoiceKey(res?.voice ?? res?.result?.voice);
  if (!key) throw new Error('The recording was not saved');
  return key;
}
