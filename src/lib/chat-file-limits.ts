import i18n from 'i18next';

import { MAX_ATTACHMENT_SIZE } from './attachments';

/** Per-kind DM caps, matching the backend's DM limits (riftn-backend config/constants.ts). */
export const DM_MEDIA_LIMITS = { image: 10 * 1024 * 1024, video: 50 * 1024 * 1024, audio: 20 * 1024 * 1024 } as const;

/** The DM cap for this file: its media kind's, or the document cap. */
export function dmLimitFor(file: Pick<File, 'type'>): number {
  const top = (file.type || '').split('/')[0];
  return top === 'image' || top === 'video' || top === 'audio' ? DM_MEDIA_LIMITS[top] : MAX_ATTACHMENT_SIZE;
}

/** "That file is over 10 MB. Pick a smaller one." */
export function fileTooBigMessage(limitBytes: number): string {
  return i18n.t('chat.fileTooBig', { size: Math.round(limitBytes / (1024 * 1024)) });
}
