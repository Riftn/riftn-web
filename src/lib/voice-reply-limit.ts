/**
 * How long a recorded comment or reply may be. It climbs with the badge, from
 * 30 seconds with none to 5 minutes for Megalodon. The API is the authority
 * (`voiceReplySeconds` on the post-quota status) and checks it on upload; an
 * older API sends nothing, which means the short limit every voice note had.
 */
import type { PostQuotaStatus } from '@/lib/api/dehub';
import { VOICE_RECORDING_SECONDS } from '@/lib/voice-recording';

/** A second under the older API's 60, so rounding never gets a note refused. */
export const DM_VOICE_SECONDS = 59;

export function voiceReplySeconds(quota: Pick<PostQuotaStatus, 'voiceReplySeconds'> | null | undefined): number {
  const n = quota?.voiceReplySeconds;
  return typeof n === 'number' && n > VOICE_RECORDING_SECONDS ? n : VOICE_RECORDING_SECONDS;
}

/** Longest voice note in a private message; an older API sends nothing and stops at one minute. */
export function dmVoiceSeconds(quota: Pick<PostQuotaStatus, 'dmVoiceSeconds'> | null | undefined): number {
  return Math.max(DM_VOICE_SECONDS, quota?.dmVoiceSeconds ?? 0);
}

/** Largest voice upload the API takes for a given length: 2 MB per 30 seconds. */
export function voiceReplyMaxBytes(seconds: number): number {
  return Math.round((Math.max(30, seconds) / 30) * 2 * 1024 * 1024);
}

/** 75 → "1:15". */
export function formatVoiceClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
