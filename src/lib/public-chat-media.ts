import { translateCopy as _translateCopy } from '@/i18n/copy';

import { ATTACHMENT_ACCEPT, isAllowedAttachment } from './attachments';

const mediaTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg'];
export const PUBLIC_CHAT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const;

export const PUBLIC_CHAT_ACCEPT = [...PUBLIC_CHAT_IMAGE_TYPES, ...mediaTypes, ATTACHMENT_ACCEPT].join(',');
export const PUBLIC_CHAT_IMAGE_MAX_SIZE = 10 * 1024 * 1024;

export interface PublicChatMediaCheck {
  ok: boolean;
  /** Why it was refused, ready to show; set whenever ok is false. */
  error?: string;
}

export function validatePublicChatMedia(file: Pick<File, 'type' | 'size' | 'name'>): PublicChatMediaCheck {
  const type = (file.type || '').toLowerCase();
  if (!file.size) return { ok: false, error: _translateCopy('chat.emptyFile', { defaultValue: 'This file is empty.' }) };
  if (!type.startsWith('image/')) {
    if (!mediaTypes.includes(type) && !isAllowedAttachment(file.name)) {
      return { ok: false, error: _translateCopy('chat.invalidFile', { defaultValue: 'Unsupported chat attachment.' }) };
    }
    const size = mediaTypes.includes(type) && type.startsWith('video/') ? 25 : 10;
    return file.size <= size * 1024 * 1024 ? { ok: true } : {
      ok: false, error: _translateCopy('dm.attachTooLarge', { defaultValue: '{{name}} is over the {{size}} MB limit.', name: file.name, size }),
    };
  }
  if (!(PUBLIC_CHAT_IMAGE_TYPES as readonly string[]).includes(type)) {
    return {
      ok: false,
      error: _translateCopy('copy.4f164f8f6f98', { defaultValue: 'That image format isn’t supported in Public Chat. Use JPG, PNG, GIF or WebP.' }),
    };
  }
  if (file.size > PUBLIC_CHAT_IMAGE_MAX_SIZE) {
    return { ok: false, error: _translateCopy('copy.61247515dbaa', { defaultValue: 'Image must be less than 10MB' }) };
  }
  return { ok: true };
}
